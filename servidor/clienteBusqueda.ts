// Autocompletar por RIF o cédula (iTop R-102267): datos de un cliente ya registrado en Sis2000 (nombre o razón social,
// teléfono, dirección y correo) para llenar el paso del tomador y del asegurado.
//   GET {base}/clientes/buscar?tipo=V&documento=12345678
// PRIVACIDAD: la fuente (GET /api/v1/client/search/{cci_rif} de nest-api, scope client:read) devuelve datos personales de
// terceros. Por eso:
//  - solo responde con una sesión VÁLIDA del SSO de Sys2000 (nexus_token verificado aquí con TENANT_TOKEN_SECRET, igual que
//    el guardado de cotizaciones). Sin token, con token inválido o en la vista cliente: nunca consulta nest-api;
//  - es una ruta propia del servidor del cotizador: el navegador no llega a nest-api ni conoce su key, y solo recibe los
//    campos necesarios (no fecha de nacimiento, sexo, estado civil ni beneficiario final);
//  - el proxy genérico /nest bloquea /api/v1/client/* (servidor/rutasNest.ts), así que dar el scope a la key no expone
//    esos datos a quien llegue a /nest;
//  - límite de consultas por usuario del SSO, sin guardar ni registrar documentos ni datos de la persona.
// Sis2000 busca solo por número (maclient.cci_rif, sin la letra): se comprueba que la letra V/E/J/G/P del documento
// coincida con la del cliente encontrado; si no, no se devuelve nada (V-123 y J-123 son personas distintas).
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Plugin } from 'vite';
import { actorDeSesion, responderSesionInvalida, sesionResuelta, type ConfigSso } from './sesionSso';
import { crearLimite } from './correoCliente';

export const RUTA_BUSCAR_CLIENTE = /^\/clientes\/buscar(\?|$)/;
const TIPOS = ['V', 'E', 'J', 'G', 'P'];
const JURIDICOS = ['J', 'G'];
const CORREO_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Lo único que sale hacia el navegador. */
export interface DatosCliente {
  encontrado: boolean;
  tipo?: string;
  /** Persona natural: nombre; jurídica: razón social. */
  nombre?: string;
  /** Solo persona natural. */
  apellido?: string;
  telefono?: string;
  direccion?: string;
  correo?: string;
}

type Fila = Record<string, unknown>;
const esFila = (v: unknown): v is Fila => !!v && typeof v === 'object' && !Array.isArray(v);
const filas = (v: unknown): Fila[] => (Array.isArray(v) ? v.filter(esFila) : []);
const texto = (v: unknown, max: number): string => (typeof v === 'string' || typeof v === 'number' ? String(v).replace(/\s+/g, ' ').trim().slice(0, max) : '');

/** Letra del documento del cliente según maclient: del cid («V-123», «J123») o, sin letra, de ipersona. */
function letraDe(fila: Fila): { letra: string | null; juridica: boolean | null } {
  const m = /^\s*([A-Za-z])/.exec(texto(fila.cid, 30));
  if (m) return { letra: m[1].toUpperCase(), juridica: JURIDICOS.includes(m[1].toUpperCase()) };
  const p = texto(fila.ipersona, 5).toUpperCase();
  if (p === 'J' || p === 'G') return { letra: null, juridica: true };
  if (p === 'N' || p === 'V' || p === 'E' || p === 'P') return { letra: null, juridica: false };
  return { letra: null, juridica: null };
}

/**
 * Datos del cliente a partir de `data` de GET /api/v1/client/search/:cci_rif. Solo si el tipo (V/E/J/G/P) coincide con el
 * del registro; cualquier duda, no se devuelve nada.
 */
export function datosDeCliente(data: unknown, tipo: string): DatosCliente {
  const d = esFila(data) ? (esFila(data.data) ? data.data : data) : {};
  const t = tipo.toUpperCase();
  const fila = filas(d.client).find((f) => {
    const { letra, juridica } = letraDe(f);
    if (letra) return letra === t;
    return juridica !== null && juridica === JURIDICOS.includes(t);
  });
  if (!fila) return { encontrado: false };
  const juridica = JURIDICOS.includes(t);
  const nombre = juridica ? texto(fila.xcliente, 180) || texto(fila.xnombre, 180) : texto(fila.xnombre, 180) || texto(fila.xcliente, 180);
  const apellido = juridica ? '' : texto(fila.xapellido, 120);
  const telefono = filas(d.clientTel).map((x) => texto(x.xtelefono, 30)).find((x) => /^\d{10,15}$/.test(x.replace(/\D/g, '')) && /^\+?[\d\s().-]+$/.test(x)) ?? '';
  const direccion = filas(d.clientDir).map((x) => texto(x.xavecalle, 150)).find(Boolean) ?? '';
  const correo = filas(d.clientCorreo).map((x) => texto(x.xcorreo, 150)).find((x) => CORREO_RE.test(x)) ?? '';
  if (!nombre && !telefono && !direccion && !correo) return { encontrado: false };
  return {
    encontrado: true, tipo: t, ...(nombre ? { nombre } : {}), ...(apellido ? { apellido } : {}),
    ...(telefono ? { telefono } : {}), ...(direccion ? { direccion } : {}), ...(correo ? { correo } : {}),
  };
}

export interface OpcionesClienteBusqueda {
  /** NEST_API_URL sin / final y NEST_API_KEY (la key necesita la ruta GET /api/v1/client/search/:param). */
  nest: string;
  nestApiKey?: string;
  sso: ConfigSso;
  habilitado: boolean;
  sinBase: (url: string) => string;
  /** Consultas permitidas por usuario del SSO y ventana (30 por minuto por defecto). */
  maxPorUsuario?: number;
  ventanaMs?: number;
  timeoutMs?: number;
  fetch?: typeof fetch;
  ahora?: () => number;
}

function responder(res: ServerResponse, status: number, cuerpo: unknown) {
  res.statusCode = status;
  res.setHeader('content-type', 'application/json; charset=utf-8');
  res.setHeader('cache-control', 'no-store');
  res.end(JSON.stringify(cuerpo));
}

/** Números de cci_rif a probar: el documento y, en empresas de 9 dígitos, también los 8 primeros (sin verificador). */
export const candidatosCciRif = (tipo: string, digitos: string): number[] => {
  const n = Number(digitos);
  const lista = [n];
  if (JURIDICOS.includes(tipo) && digitos.length === 9) lista.push(Number(digitos.slice(0, 8)));
  return lista.filter((x) => Number.isSafeInteger(x) && x > 0);
};

export function crearClienteBusqueda(o: OpcionesClienteBusqueda) {
  const pedir = o.fetch ?? fetch;
  const limite = crearLimite(o.maxPorUsuario ?? 30, o.ventanaMs ?? 60_000, o.ahora);

  async function buscar(req: IncomingMessage, res: ServerResponse, ruta: string) {
    // 1 · Sesión interna validada en el servidor. Sin token válido no se consulta nada.
    const sesion = await sesionResuelta(req, o.sso);
    if (sesion.modo === 'invalida') return responderSesionInvalida(res, sesion);
    const actor = actorDeSesion(sesion);
    if (!actor) return responder(res, 403, { success: false, message: 'Esta consulta solo está disponible con la sesión de Sys2000.' });
    // 2 · Parámetros: letra y número del documento.
    const q = new URL(ruta, 'http://local').searchParams;
    const tipo = String(q.get('tipo') ?? '').trim().toUpperCase();
    const digitos = String(q.get('documento') ?? '').replace(/\D/g, '');
    if (!TIPOS.includes(tipo) || digitos.length < 5 || digitos.length > 9 || !/[1-9]/.test(digitos)) {
      return responder(res, 400, { success: false, message: 'Documento no válido.' });
    }
    if (!o.nest || !o.nestApiKey) return responder(res, 503, { success: false, message: 'La búsqueda de clientes no está configurada.' });
    // 3 · Límite por usuario (ni el documento ni el resultado se registran).
    if (!limite(`${actor.empresaId}:${actor.cusuario ?? actor.login ?? actor.email ?? 'sso'}`)) {
      return responder(res, 429, { success: false, message: 'Demasiadas consultas. Espera un momento.' });
    }
    // 4 · nest-api con la key del servidor; solo se devuelven los campos necesarios.
    for (const cci of candidatosCciRif(tipo, digitos)) {
      let r: Response;
      try {
        r = await pedir(`${o.nest}/api/v1/client/search/${cci}`, { headers: { apikey: o.nestApiKey }, signal: AbortSignal.timeout(o.timeoutMs ?? 5000) });
      } catch {
        return responder(res, 502, { success: false, message: 'No se pudo consultar el cliente.' });
      }
      if (!r.ok) return responder(res, 502, { success: false, message: 'No se pudo consultar el cliente.' });
      const datos = datosDeCliente(await r.json().catch(() => null), tipo);
      if (datos.encontrado) return responder(res, 200, { success: true, data: datos });
    }
    return responder(res, 200, { success: true, data: { encontrado: false } });
  }

  return (req: IncomingMessage, res: ServerResponse, next: () => void) => {
    if (!o.habilitado) return next();
    const ruta = o.sinBase(req.url ?? '');
    if (!RUTA_BUSCAR_CLIENTE.test(ruta)) return next();
    if (req.method !== 'GET') return responder(res, 405, { success: false, message: 'Método no permitido.' });
    buscar(req, res, ruta).catch(() => { if (!res.headersSent) responder(res, 500, { success: false, message: 'No se pudo consultar el cliente.' }); });
  };
}

/** Plugin: va antes del proxy; en `vite` y en `vite preview`. */
export function clienteBusqueda(o: OpcionesClienteBusqueda): Plugin {
  const middleware = crearClienteBusqueda(o);
  return {
    name: 'cotizador-cliente-busqueda',
    configureServer(server) { server.middlewares.use(middleware); },
    configurePreviewServer(server) { server.middlewares.use(middleware); },
  };
}
