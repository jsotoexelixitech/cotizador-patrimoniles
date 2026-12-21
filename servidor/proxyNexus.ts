// Guardado de cotizaciones en Nexus (POST /api/cotizaciones-rc) desde el servidor de Vite (dev y `vite preview`).
// Va antes del proxy /nexus de vite.config.ts y reenvía él mismo la petición para:
//  1. Vista cliente y usuarios del SSO que no son del área Técnica (COTIZADOR_TECNICA_*): recalcular la prima con la tarifa oficial (src/cotizaciones/verificarPrima.ts) y responder 400 si
//     la prima, las sumas o el body de emisión no coinciden. Solo el área Técnica (o la vista admin local sin token) no se recalcula: usa Parámetros propios.
//  2. SSO de Nexus (servidor/sesionSso.ts): con un nexus_token válido en x-nexus-token, `creador` y el productor y el
//     usuario de cada body de emisión salen del token (modo intermediario); sin token, productor La Mundial directo
//     (modo web). Lo que traiga el navegador en esos campos se descarta siempre. Token inválido o vencido: 401.
//  3. Firmar el body: cabecera `x-cotizador-firma` = HMAC-SHA256 (hex) del body ya con la sesión aplicada, con
//     COTIZACIONES_RC_SECRET. Se firman exactamente los bytes que se reenvían, así que se firma lo que Nexus recibe.
// Las demás rutas de /nexus siguen por el proxy normal. Fuera de src/ a propósito: usa Node (crypto, http).
import { createHmac } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Plugin } from 'vite';
import { verificarCotizacionCliente, type ConfigVerificacion } from '../src/cotizaciones/verificarPrima';
import { aplicarSesionACotizacion, productorDe, productoresElegidosEnCotizacion } from '../src/sso/actor';
import { validarElegidos } from './intermediarios';
import { esActorTecnico } from '../src/sso/tecnica';
import { errorSumaMaxima, umbralesRevision, type UmbralesRevision } from '../src/cotizaciones/revision';
import type { Parametros } from '../src/tarifas/parametrosCompartidos';
import { contactoDeDatos, faltantesContacto } from '../src/cotizaciones/contacto';
import { actorDeSesion, exigePrimaOficial, falloProductor, puedeResolverRevision, responderSesionInvalida, sesionResuelta, type ConfigSso } from './sesionSso';
import { errorBfAntesDePagar, bfDeDatos } from '../src/cotizaciones/beneficiarioFinal';
import { consultarBfEnNest } from './consultaBf';

export const CABECERA_FIRMA = 'x-cotizador-firma';
const MAX_BYTES = 5 * 1024 * 1024;

/** HMAC-SHA256 en hex del body. Nexus debe calcular lo mismo sobre los bytes que recibe. */
export const firmarCuerpo = (secreto: string, cuerpo: Buffer | string): string =>
  createHmac('sha256', secreto).update(cuerpo).digest('hex');

/**
 * Rutas del canal en Nexus (listado, detalle ?admin=1, PATCH estado, emitir-pendiente): la marca x-cotizador-origen no
 * basta. Contrato (cotizaciones-rc.domain.ts de nexus-api): x-cotizador-ts = epoch ms y x-cotizador-firma = HMAC-SHA256
 * hex de "admin\nMÉTODO\nRUTA\nTS" con COTIZACIONES_RC_SECRET; RUTA va desde /api/cotizaciones-rc, sin query ni / final.
 */
export const CABECERA_TS = 'x-cotizador-ts';

export function rutaFirmada(url: string): string {
  const sinQuery = String(url ?? '').split('?')[0];
  const i = sinQuery.indexOf('/api/cotizaciones-rc');
  return (i >= 0 ? sinQuery.slice(i) : sinQuery).replace(/\/+$/, '');
}

/** Cabeceras de firma de una petición del canal; sin secreto (dev sin configurar) no firma y Nexus responderá 403. */
export function cabecerasFirmaRuta(secreto: string | undefined, metodo: string, url: string, ahora = Date.now()): Record<string, string> {
  if (!secreto) return {};
  const ts = String(ahora);
  return { [CABECERA_TS]: ts, [CABECERA_FIRMA]: firmarCuerpo(secreto, `admin\n${String(metodo).toUpperCase()}\n${rutaFirmada(url)}\n${ts}`) };
}

export interface OpcionesProxyNexus {
  /** URL base de Nexus (NEXUS_API_URL, sin / final). */
  nexus: string;
  apiKey?: string;
  /** COTIZACIONES_RC_SECRET. */
  secreto?: string;
  /** Sin secreto responde 503 en vez de reenviar sin firma (producción). */
  exigirFirma: boolean;
  /** false = el proxy /nexus está apagado (link público de Pastora): se deja seguir y responde 404. */
  habilitado: boolean;
  sinBase: (url: string) => string;
  esCliente: (req: IncomingMessage) => boolean;
  verificacion: ConfigVerificacion;
  /** SSO de Nexus: quién cotiza y con qué productor (incluye el productor del canal web). */
  sso: ConfigSso;
  /** Tarifa vigente guardada por Técnica (servidor/parametros.ts). Sin ella, la oficial del código. Lanza si no se puede leer. */
  parametros?: () => Parametros;
  /** Producción: aprobar o rechazar una revisión técnica exige sesión de Sys2000 del área Técnica (sin token no se permite). */
  exigirSesionTecnica?: boolean;
  /** nest-api (NEST_API_URL / NEST_API_KEY) para consultar el beneficiario final de la empresa J antes de pagar. Sin ellos, una cotización J sin BF completo no se paga. */
  nest?: string;
  nestApiKey?: string;
  fetchNest?: typeof fetch;
  /** Tope de suma asegurada que se cotiza (COTIZADOR_SUMA_MAXIMA, 4.000.000). Nexus lo vuelve a comprobar. */
  umbrales?: UmbralesRevision;
}

function leerCuerpo(req: IncomingMessage): Promise<Buffer | null> {
  return new Promise((resolve, reject) => {
    const partes: Buffer[] = [];
    let total = 0;
    let excedido = false;
    req.on('data', (c: Buffer) => {
      total += c.length;
      if (total > MAX_BYTES) excedido = true;
      else partes.push(c);
    });
    req.on('end', () => resolve(excedido ? null : Buffer.concat(partes)));
    req.on('error', reject);
  });
}

function responder(res: ServerResponse, status: number, message: string) {
  res.statusCode = status;
  res.setHeader('content-type', 'application/json; charset=utf-8');
  res.end(JSON.stringify({ success: false, message }));
}

async function crearCotizacion(o: OpcionesProxyNexus, req: IncomingMessage, res: ServerResponse, ruta: string) {
  const sesion = await sesionResuelta(req, o.sso);
  if (sesion.modo === 'invalida') return responderSesionInvalida(res, sesion);
  const actor = actorDeSesion(sesion);
  const recibido = await leerCuerpo(req);
  if (!recibido) return responder(res, 413, 'La cotización es demasiado grande.');
  let json: unknown;
  try {
    json = JSON.parse(recibido.toString('utf8'));
  } catch {
    return responder(res, 400, 'La cotización no es un JSON válido.');
  }
  // Productor y usuario: solo de la sesión validada en este servidor, nunca del navegador.
  // Intermediario elegido (solo técnico, validado aquí contra nest-api): sin válido, 400 y no se guarda.
  const v = await validarElegidos(productoresElegidosEnCotizacion(json), actor, esActorTecnico(actor, o.sso.tecnica), o.sso.productorWeb, o.sso.intermediarios);
  if (!v.ok) return responder(res, v.status, v.message);
  // Usuario del SSO sin productor en el token y sin elegir uno: no se guarda con el de La Mundial directo (80080).
  const falta = falloProductor(actor, v.elegidos.size > 0);
  if (falta) return responder(res, 400, falta);
  json = aplicarSesionACotizacion(json, actor, o.sso.productorWeb, v.elegidos);
  const cuerpo = Buffer.from(JSON.stringify(json));
  const cliente = o.esCliente(req);
  // Vista cliente y todo usuario del SSO que no es del área Técnica: prima recalculada con la tarifa vigente.
  if (exigePrimaOficial(sesion, cliente, o.sso)) {
    let parametros: Parametros | undefined;
    try {
      parametros = o.parametros?.();
    } catch (e) {
      console.error(`[cotizador] no se pudieron leer los parámetros guardados: ${(e as Error).message}`);
      return responder(res, 503, 'No se pudo leer la tarifa vigente. Intenta de nuevo en unos minutos.');
    }
    const j = (json && typeof json === 'object' ? json : {}) as { producto?: unknown; datos?: { producto?: unknown } };
    const error = j.producto !== j.datos?.producto
      ? 'El producto no coincide con la cotización.'
      : verificarCotizacionCliente(j.datos, { ...o.verificacion, parametros, tasaEnRango: !cliente, cproductor: productorDe(actor, o.sso.productorWeb) });
    if (error) {
      console.warn(`[cotizador] cotización del cliente rechazada (prima recalculada en el servidor): ${error}`);
      return responder(res, 400, error);
    }
  }
  // Más del tope no se cotiza (en Bs. lo decide Nexus con la tasa BCV). Nexus lo vuelve a comprobar.
  const sobreTope = errorSumaMaxima((json as { datos?: unknown })?.datos, o.umbrales ?? umbralesRevision());
  if (sobreTope) return responder(res, 400, sobreTope);
  if (o.exigirFirma && !o.secreto) return responder(res, 503, 'Guardado de cotizaciones sin firma configurada en el servidor.');
  const headers: Record<string, string> = {
    'content-type': 'application/json',
    // Nexus registra quién creó la cotización; lo decide el servidor, no el navegador.
    'x-cotizador-origen': cliente ? 'cliente' : 'admin',
  };
  if (o.apiKey) headers['x-api-key'] = o.apiKey;
  if (o.secreto) headers[CABECERA_FIRMA] = firmarCuerpo(o.secreto, cuerpo);
  let r: Response;
  try {
    r = await fetch(`${o.nexus}${ruta.replace(/^\/nexus/, '')}`, { method: 'POST', headers, body: cuerpo, signal: AbortSignal.timeout(60_000) });
  } catch (e) {
    console.error(`[cotizador] Nexus no respondió al guardar la cotización: ${(e as Error).message}`);
    return responder(res, 502, 'Sin conexión con Exélixi Nexus.');
  }
  res.statusCode = r.status;
  res.setHeader('content-type', r.headers.get('content-type') ?? 'application/json');
  res.end(Buffer.from(await r.arrayBuffer()));
}

const RUTA_PAGO = /^\/nexus\/api\/cotizaciones-rc\/([A-Za-z0-9-]+)\/(checkout|emitir-pendiente)$/;

/**
 * Pagar o emitir una cotización abierta exige el teléfono y la dirección del tomador (y del asegurado distinto), por
 * legitimación de capitales. Se comprueba aquí contra lo guardado en Nexus, no solo en la pantalla: sin ellos 400 y el
 * checkout no se crea. No toca las ya pagadas (las emite Nexus con el body guardado, con el respaldo de la ubicación
 * del riesgo) ni los reintentos: así un pago hecho nunca queda sin póliza.
 */
async function exigirContacto(o: OpcionesProxyNexus, res: ServerResponse, codigo: string, next: () => void) {
  let r: Response;
  try {
    r = await fetch(`${o.nexus}/api/cotizaciones-rc/${encodeURIComponent(codigo)}`, {
      headers: { 'x-cotizador-origen': 'cliente', ...(o.apiKey ? { 'x-api-key': o.apiKey } : {}) }, signal: AbortSignal.timeout(15_000),
    });
  } catch {
    return responder(res, 502, 'Sin conexión con Exélixi Nexus.');
  }
  // No existe o venció: que responda Nexus como siempre.
  if (r.status === 404 || r.status === 410) return next();
  if (!r.ok) return responder(res, 502, 'No se pudo consultar la cotización guardada.');
  const cot = ((await r.json().catch(() => null)) as { data?: { estado?: unknown; datos?: unknown } } | null)?.data;
  if (!cot || (cot.estado !== 'cotizada' && cot.estado !== 'pendiente_pago')) return next();
  const d = esObjeto(cot.datos) ? cot.datos : null;
  const tomador = d && esObjeto(d.tomador) ? d.tomador : {};
  const faltan = faltantesContacto(contactoDeDatos({ tomador, ...(d && esObjeto(d.asegurado) ? { asegurado: d.asegurado } : {}) }));
  if (faltan.length) return responder(res, 400, `Antes de pagar o emitir, completa los datos de contacto. ${faltan.join(' ')}`);
  const errorBf = await errorBeneficiarioFinal(o, d);
  if (errorBf) return responder(res, 400, errorBf);
  next();
}
/**
 * Empresa J: el beneficiario final (BF) se comprueba aquí contra Sis2000 (consulta de nest-api con la key del servidor), no
 * solo en la pantalla: sin BF completo, o con uno distinto del registrado sin confirmar el cambio, 400 y el checkout no se
 * crea (nadie paga para quedarse sin póliza). Con la exigencia apagada en nest-api (activo: false) no se pide nada.
 */
async function errorBeneficiarioFinal(o: OpcionesProxyNexus, d: Record<string, unknown> | null): Promise<string | null> {
  const tomador = d && esObjeto(d.tomador) ? d.tomador : {};
  const tipoDoc = String(tomador.tipoDoc ?? '');
  if (!/^\s*J/i.test(tipoDoc)) return null;
  const documento = String(tomador.documento ?? '').replace(/\D/g, '');
  const emisiones = d && esObjeto(d.emisiones) ? Object.values(d.emisiones).flatMap((v) => (Array.isArray(v) ? v : [v])) : [];
  if (!emisiones.length) return null;
  const consulta = await consultarBfEnNest({ nest: o.nest ?? '', nestApiKey: o.nestApiKey, fetch: o.fetchNest }, 'J', documento);
  return errorBfAntesDePagar({ tipoDoc, documento, bodies: emisiones, bfDatos: bfDeDatos(d), consulta });
}
const esObjeto = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

const RUTA_REVISION = /^\/nexus\/api\/cotizaciones-rc\/([A-Za-z0-9-]+)\/revision\/(aprobar|rechazar)$/;
const MAX_MOTIVO = 500;

/**
 * Aprobar / rechazar una cotización en revisión técnica. Solo el área Técnica (decidido aquí con la sesión de Sys2000
 * y COTIZADOR_TECNICA_*, nunca por el navegador): el 403 sale de este servidor. A Nexus va un cuerpo propio { motivo,
 * actor } firmado con x-cotizador-firma, con el actor sacado de la sesión validada.
 */
async function resolverRevision(o: OpcionesProxyNexus, req: IncomingMessage, res: ServerResponse, ruta: string, accion: string) {
  const sesion = await sesionResuelta(req, o.sso);
  if (sesion.modo === 'invalida') return responderSesionInvalida(res, sesion);
  if (!puedeResolverRevision(sesion, o.esCliente(req), o.sso, !!o.exigirSesionTecnica)) {
    return responder(res, 403, 'Solo el área Técnica de La Mundial puede aprobar o rechazar una cotización en revisión.');
  }
  const recibido = await leerCuerpo(req);
  if (!recibido) return responder(res, 413, 'La solicitud es demasiado grande.');
  let json: { motivo?: unknown } = {};
  try {
    const v: unknown = recibido.length ? JSON.parse(recibido.toString('utf8')) : {};
    json = v && typeof v === 'object' ? (v as { motivo?: unknown }) : {};
  } catch {
    return responder(res, 400, 'La solicitud no es un JSON válido.');
  }
  const motivo = String(json.motivo ?? '').trim().slice(0, MAX_MOTIVO);
  if (accion === 'rechazar' && !motivo) return responder(res, 400, 'El motivo del rechazo es obligatorio.');
  const a = actorDeSesion(sesion);
  const actor = a
    ? { cusuario: a.cusuario, login: a.login, nombre: a.nombre, crol: a.crol }
    : { cusuario: null, login: 'admin-local', nombre: 'Administrador (vista local)', crol: null };
  if (o.exigirFirma && !o.secreto) return responder(res, 503, 'Revisión técnica sin firma configurada en el servidor.');
  const cuerpo = Buffer.from(JSON.stringify({ ...(accion === 'rechazar' ? { motivo } : {}), actor }));
  const headers: Record<string, string> = { 'content-type': 'application/json', 'x-cotizador-origen': 'admin' };
  if (o.apiKey) headers['x-api-key'] = o.apiKey;
  if (o.secreto) headers[CABECERA_FIRMA] = firmarCuerpo(o.secreto, cuerpo);
  let r: Response;
  try {
    r = await fetch(`${o.nexus}${ruta.replace(/^\/nexus/, '')}`, { method: 'POST', headers, body: cuerpo, signal: AbortSignal.timeout(30_000) });
  } catch (e) {
    console.error(`[cotizador] Nexus no respondió al resolver la revisión técnica: ${(e as Error).message}`);
    return responder(res, 502, 'Sin conexión con Exélixi Nexus.');
  }
  res.statusCode = r.status;
  res.setHeader('content-type', r.headers.get('content-type') ?? 'application/json');
  res.end(Buffer.from(await r.arrayBuffer()));
}

/** Plugin: middleware de POST {base}/nexus/api/cotizaciones-rc en `vite` y en `vite preview`. */
export function proxyNexusFirmado(o: OpcionesProxyNexus): Plugin {
  if (o.exigirFirma && !o.secreto) console.warn('[cotizador] Falta COTIZACIONES_RC_SECRET: el guardado de cotizaciones responderá 503.');
  const middleware = (req: IncomingMessage, res: ServerResponse, next: () => void) => {
    if (!o.habilitado || req.method !== 'POST') return next();
    const ruta = o.sinBase(req.url ?? '');
    const revision = RUTA_REVISION.exec(ruta);
    if (revision) {
      resolverRevision(o, req, res, ruta, revision[2]).catch((e: Error) => {
        console.error(`[cotizador] error al resolver la revisión técnica: ${e.message}`);
        if (!res.headersSent) responder(res, 500, 'No se pudo resolver la revisión técnica.');
      });
      return;
    }
    const pago = RUTA_PAGO.exec(ruta);
    if (pago) {
      exigirContacto(o, res, pago[1], next).catch((e: Error) => {
        console.error(`[cotizador] error al validar el contacto antes de pagar: ${e.message}`);
        if (!res.headersSent) responder(res, 500, 'No se pudo validar la cotización.');
      });
      return;
    }
    // Cliente: solo la ruta exacta (sin parámetros); admin: también con parámetros. Lo demás sigue al proxy.
    const exacta = /^\/nexus\/api\/cotizaciones-rc$/.test(ruta);
    if (!exacta && !(/^\/nexus\/api\/cotizaciones-rc\?/.test(ruta) && !o.esCliente(req))) return next();
    crearCotizacion(o, req, res, ruta).catch((e: Error) => {
      console.error(`[cotizador] error al guardar la cotización: ${e.message}`);
      if (!res.headersSent) responder(res, 500, 'No se pudo guardar la cotización.');
    });
  };
  return {
    name: 'cotizador-proxy-nexus-firmado',
    configureServer(server) { server.middlewares.use(middleware); },
    configurePreviewServer(server) { server.middlewares.use(middleware); },
  };
}
