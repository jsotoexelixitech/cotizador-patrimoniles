// SSO de Nexus en el servidor del cotizador (`vite` y `vite preview`). Valida el nexus_token del sso-delegate como los
// demás módulos (OCR, Emisión: JWT HS256 firmado con TENANT_TOKEN_SECRET, type «tenant_access») y de su metadata saca
// quién cotiza (src/sso/actor.ts). El navegador solo guarda el token y lo reenvía en la cabecera x-nexus-token: nunca
// decide el productor. Sin token = modo web (landing pública de La Mundial).
//   GET  {base}/sso/sesion                                    → modo, productor y usuario (para mostrarlos)
//   POST {base}/nest/api/v1/riesgos-generales/emision          → productor/usuario de la sesión antes del proxy /nest
//   POST {base}/nest/api/v1/partner/starter/patrimonial/emit   → idem (cproductor)
//   GET  {base}/sso/intermediarios?q=                         → búsqueda de intermediarios, SOLO para el área Técnica
// Un usuario técnico puede pedir otro intermediario con `productor_elegido` (src/sso/actor.ts): el servidor lo valida
// contra nest-api (existe y activo) antes de emitir o guardar; de un no técnico se ignora.
// El guardado de cotizaciones (POST /nexus/api/cotizaciones-rc) usa sesionDe() desde servidor/proxyNexus.ts.
import { createHmac, timingSafeEqual } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Plugin } from 'vite';
import { actorDeMetadata, aplicarSesionAEmision, CAMPO_PRODUCTOR_ELEGIDO, productorElegidoDe, sesionDeActor, type ActorSso } from '../src/sso/actor';
import { validarElegidos, type ServicioIntermediarios } from './intermediarios';
import { configTecnica, esActorTecnico, tecnicaSinConfigurar, type ConfigTecnica } from '../src/sso/tecnica';

export const CABECERA_TOKEN = 'x-nexus-token';
const MAX_BYTES = 5 * 1024 * 1024;

export interface ConfigSso {
  /** TENANT_TOKEN_SECRET (el mismo de nexus-api). Sin él, un token no se puede validar: 503. */
  secreto?: string;
  /** COTIZADOR_SSO_SUBMODULO_ID (lista con comas): el token debe ser de ese submódulo de Nexus. Vacío = cualquiera. */
  submoduloIds: number[];
  /** Horas desde que Nexus emitió el token durante las que vale la sesión (COTIZADOR_SSO_HORAS, 8 por defecto). */
  horas: number;
  /** Productor del canal web (VITE_RCG_PLANES_CPRODUCTOR, 80080). */
  productorWeb: number;
  /** COTIZADOR_TECNICA_LOGINS / _ROLES / _USUARIOS: quién del SSO es del área Técnica (ve Parámetros). */
  tecnica: ConfigTecnica;
  /** Resuelve login/nombre por cusuario con nest-api cuando el token solo trae el número (ver crearResolverUsuarios). */
  resolverUsuario?: ResolverUsuario;
  /** Búsqueda y validación de intermediarios en nest-api (scope intermediarios:read). Sin él un técnico no puede elegir. */
  intermediarios?: ServicioIntermediarios;
  /** NEXUS_DEMO_EMPRESA_ID: empresa de demostración de Nexus; sus solicitudes salen con su logo y no el de La Mundial. */
  demoEmpresaId?: number;
  /** NEXUS_API_URL (sin barra final): de ahí se toma el logo público de la empresa de demostración. */
  nexusUrl?: string;
}

export function configSso(env: Record<string, string | undefined>, productorWeb: number, resolverUsuario?: ResolverUsuario, intermediarios?: ServicioIntermediarios): ConfigSso {
  const ids = String(env.COTIZADOR_SSO_SUBMODULO_ID ?? '').split(',').map((s) => Number(s.trim())).filter((n) => Number.isInteger(n) && n > 0);
  const horas = Number(env.COTIZADOR_SSO_HORAS);
  const demo = Number(env.NEXUS_DEMO_EMPRESA_ID);
  return {
    secreto: env.TENANT_TOKEN_SECRET || undefined, submoduloIds: ids, horas: horas > 0 ? horas : 8, productorWeb, tecnica: configTecnica(env), resolverUsuario, intermediarios,
    demoEmpresaId: Number.isInteger(demo) && demo > 0 ? demo : undefined, nexusUrl: String(env.NEXUS_API_URL ?? '').replace(/[/]+$/, '') || undefined,
  };
}

/** ¿La sesión (ya validada por el servidor) es de la empresa de demostración? Nunca sale de lo que mande el navegador. */
export const esSesionDemo = (actor: ActorSso | null, cfg: ConfigSso): boolean => !!actor && !!cfg.demoEmpresaId && actor.empresaId === cfg.demoEmpresaId;

/** Login y nombre de Sys2000 de un usuario; null si no se pudo resolver. */
export type ResolverUsuario = (cusuario: string) => Promise<{ login: string | null; nombre: string | null } | null>;

export interface OpcionesResolverUsuarios {
  /** NEST_API_URL (sin barra final) y NEST_API_KEY: la key necesita el scope sis2000:usuarios:read. */
  url?: string;
  apiKey?: string;
  ttlMs?: number;
  timeoutMs?: number;
  /** Para pruebas. */
  fetchFn?: typeof fetch;
  ahora?: () => number;
}

/**
 * Consulta GET /api/v1/sis2000/usuarios/:cusuario de nest-api con la key del servidor (nunca del navegador). Caché en
 * memoria por cusuario (1 h por defecto, también los fallos para no insistir) y timeout corto: si falla o no existe
 * devuelve null y la sesión sigue como hoy (con el número). Sin url o key devuelve undefined (no se resuelve).
 */
export function crearResolverUsuarios(o: OpcionesResolverUsuarios): ResolverUsuario | undefined {
  const base = (o.url ?? '').replace(/\/+$/, '');
  if (!base || !o.apiKey) return undefined;
  const ttl = o.ttlMs ?? 3_600_000;
  const timeout = o.timeoutMs ?? 2000;
  const f = o.fetchFn ?? fetch;
  const ahora = o.ahora ?? Date.now;
  const cache = new Map<string, { hasta: number; valor: { login: string | null; nombre: string | null } | null }>();
  return async (cusuario) => {
    if (!/^\d{1,10}$/.test(cusuario)) return null;
    const hit = cache.get(cusuario);
    if (hit && hit.hasta > ahora()) return hit.valor;
    let valor: { login: string | null; nombre: string | null } | null = null;
    try {
      const r = await f(`${base}/api/v1/sis2000/usuarios/${cusuario}`, { headers: { apikey: o.apiKey! }, signal: AbortSignal.timeout(timeout) });
      if (r.ok) {
        const j = (await r.json()) as Record<string, unknown>;
        // nest-api responde { status, data: { cusuario, xlogin, xnombre, xapellido } }.
        const d = (j && typeof j.data === "object" && j.data ? j.data : j) as Record<string, unknown>;
        const t = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, 150) : null);
        const partes = [t(d.xnombre), t(d.xapellido)].filter((x): x is string => !!x);
        // Sin repetir (p. ej. root / root).
        const nombre = partes.filter((x, i) => partes.findIndex((y) => y.toLowerCase() === x.toLowerCase()) === i).join(' ') || null;
        valor = { login: t(d.xlogin), nombre };
        if (!valor.login && !valor.nombre) valor = null;
      }
    } catch {
      valor = null;
    }
    cache.set(cusuario, { hasta: ahora() + ttl, valor });
    return valor;
  };
}

export type ResultadoToken = { ok: true; actor: ActorSso } | { ok: false; status: number; motivo: string };

const VENCIDA = 'Tu sesión de Sys2000 venció: vuelve a abrir el cotizador desde Sys2000.';
const INVALIDA = 'La sesión de Sys2000 no es válida: vuelve a abrir el cotizador desde Sys2000.';

const json64 = (parte: string): Record<string, unknown> | null => {
  try {
    const v: unknown = JSON.parse(Buffer.from(parte, 'base64url').toString('utf8'));
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
  } catch {
    return null;
  }
};

/**
 * Verifica un nexus_token: firma HS256 con TENANT_TOKEN_SECRET, type «tenant_access», empresa y submódulo, y que no
 * hayan pasado más de `horas` desde que Nexus lo emitió (iat). Como en los demás módulos no se usa el `exp` de 1 h
 * del token: el usuario cotiza durante la jornada sin volver a entrar.
 */
export function verificarTokenNexus(token: string, cfg: ConfigSso, ahoraMs = Date.now()): ResultadoToken {
  if (!cfg.secreto) return { ok: false, status: 503, motivo: 'El SSO de Sys2000 no está configurado en el servidor del cotizador (TENANT_TOKEN_SECRET).' };
  const partes = token.trim().split('.');
  if (partes.length !== 3 || partes.some((p) => !/^[A-Za-z0-9_-]+$/.test(p))) return { ok: false, status: 401, motivo: INVALIDA };
  const [h, p, firma] = partes;
  const cabecera = json64(h);
  if (!cabecera || cabecera.alg !== 'HS256') return { ok: false, status: 401, motivo: INVALIDA };
  const esperada = createHmac('sha256', cfg.secreto).update(`${h}.${p}`).digest();
  const recibida = Buffer.from(firma, 'base64url');
  if (recibida.length !== esperada.length || !timingSafeEqual(recibida, esperada)) return { ok: false, status: 401, motivo: INVALIDA };
  const payload = json64(p);
  if (!payload || payload.type !== 'tenant_access') return { ok: false, status: 401, motivo: INVALIDA };
  const empresaId = Number(payload.empresaId);
  const submoduloId = Number(payload.submoduloId);
  if (!(Number.isInteger(empresaId) && empresaId > 0 && Number.isInteger(submoduloId) && submoduloId > 0)) return { ok: false, status: 401, motivo: INVALIDA };
  if (cfg.submoduloIds.length && !cfg.submoduloIds.includes(submoduloId)) {
    return { ok: false, status: 403, motivo: 'Ese acceso de Sys2000 no es del cotizador RC: vuelve a abrirlo desde su botón en Sys2000.' };
  }
  const iat = Number(payload.iat);
  const ahora = ahoraMs / 1000;
  if (!Number.isFinite(iat) || iat > ahora + 300) return { ok: false, status: 401, motivo: INVALIDA };
  if (ahora - iat > cfg.horas * 3600) return { ok: false, status: 401, motivo: VENCIDA };
  return { ok: true, actor: actorDeMetadata(payload.metadata, empresaId, submoduloId) };
}

/** Sesión de la petición: sin cabecera = web; con cabecera, el token debe validar (si no, no se sigue como web). */
export type ResultadoSesion = { modo: 'web' } | { modo: 'intermediario'; actor: ActorSso } | { modo: 'invalida'; status: number; motivo: string };

export function sesionDe(req: Pick<IncomingMessage, 'headers'>, cfg: ConfigSso): ResultadoSesion {
  const v = req.headers[CABECERA_TOKEN];
  const token = (Array.isArray(v) ? v[0] : v)?.replace(/^Bearer\s+/i, '').trim();
  if (!token) return { modo: 'web' };
  const r = verificarTokenNexus(token, cfg);
  return r.ok ? { modo: 'intermediario', actor: r.actor } : { modo: 'invalida', status: r.status, motivo: r.motivo };
}

/**
 * ¿Esta petición debe llevar la prima recalculada por el servidor (tarifa oficial)? La vista cliente siempre; y todo
 * usuario del SSO que no sea del área Técnica (solo Técnica puede cotizar con Parámetros propios).
 */
export const exigePrimaOficial = (s: ResultadoSesion, esCliente: boolean, cfg: ConfigSso): boolean =>
  esCliente || (s.modo === 'intermediario' && !esActorTecnico(s.actor, cfg.tecnica));

/**
 * Como sesionDe, pero si el actor del token no trae login ni nombre (el SSO de SysIP solo manda cusuario) los completa
 * desde nest-api, de modo que la etiqueta y la decisión de Técnica por login usen el valor real. Solo del servidor.
 */
export async function sesionResuelta(req: Pick<IncomingMessage, 'headers'>, cfg: ConfigSso): Promise<ResultadoSesion> {
  const s = sesionDe(req, cfg);
  if (s.modo !== 'intermediario' || !cfg.resolverUsuario) return s;
  const a = s.actor;
  if (a.login || a.nombre || !a.cusuario) return s;
  try {
    const u = await cfg.resolverUsuario(a.cusuario);
    if (u) return { modo: 'intermediario', actor: { ...a, login: u.login, nombre: u.nombre } };
  } catch {
    // Sigue con el número de usuario.
  }
  return s;
}

/**
 * ¿Quién puede aprobar o rechazar una cotización en revisión técnica? Solo el área Técnica (COTIZADOR_TECNICA_*) con
 * una sesión de Sys2000 válida. Nunca la vista cliente. Sin token (vista admin local, solo desarrollo y QA) se permite
 * salvo en producción (`exigeSesion`), donde sin sesión de Técnica no se resuelve nada.
 */
export function puedeResolverRevision(s: ResultadoSesion, esCliente: boolean, cfg: ConfigSso, exigeSesion: boolean): boolean {
  if (esCliente || s.modo === 'invalida') return false;
  if (s.modo === 'intermediario') return esActorTecnico(s.actor, cfg.tecnica);
  return !exigeSesion;
}

export const actorDeSesion = (s: ResultadoSesion): ActorSso | null => (s.modo === 'intermediario' ? s.actor : null);

function responder(res: ServerResponse, status: number, cuerpo: unknown) {
  res.statusCode = status;
  res.setHeader('content-type', 'application/json; charset=utf-8');
  res.setHeader('cache-control', 'no-store');
  res.end(JSON.stringify(cuerpo));
}

/** Error de sesión: `sso: true` para que la pantalla no lo confunda con la key de nest-api o de Nexus. */
export const responderSesionInvalida = (res: ServerResponse, s: { status: number; motivo: string }) =>
  responder(res, s.status, { success: false, sso: true, message: s.motivo });

export function leerCuerpo(req: IncomingMessage): Promise<Buffer | null> {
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

/** Cuerpo ya reescrito que el proxy /nest escribe en vez del original (ver escribirCuerpoReescrito). */
export interface ConCuerpo { cuerpoCotizador?: Buffer }

/**
 * Para el `configure` del proxy /nest de vite.config.ts: si el middleware ya leyó y reescribió el cuerpo, lo escribe
 * en la petición a nest-api (el stream original ya se consumió; http-proxy cierra la petición al terminar).
 */
export function escribirCuerpoReescrito(proxyReq: { setHeader: (k: string, v: string | number) => void; write: (b: Buffer) => unknown }, req: IncomingMessage) {
  const b = (req as IncomingMessage & ConCuerpo).cuerpoCotizador;
  if (!b) return;
  proxyReq.setHeader('content-type', 'application/json');
  proxyReq.setHeader('content-length', b.length);
  proxyReq.write(b);
}

const RUTAS_EMISION: { re: RegExp; clave: 'productor' | 'cproductor' }[] = [
  { re: /^\/nest\/api\/v1\/riesgos-generales\/emision(\?|$)/, clave: 'productor' },
  { re: /^\/nest\/api\/v1\/partner\/starter\/patrimonial\/emit(\?|$)/, clave: 'cproductor' },
];

/**
 * Ruta para comparar con RUTAS_EMISION: sin query, sin barras repetidas ni final y en minúsculas. nest-api (Express) responde
 * igual a /emision/, //emision y /EMISION, así que la regex exacta dejaba pasar esas variantes sin reescribir el cuerpo.
 */
export function rutaNormalizada(ruta: string): string {
  const [path, ...q] = ruta.split('?');
  const limpia = path.toLowerCase().replace(/\/{2,}/g, '/').replace(/\/+$/, '');
  return q.length ? `${limpia}?${q.join('?')}` : limpia;
}

/**
 * Link público (plugin deshabilitado, sin sesión): nadie puede mandar el usuario emisor ni elegir intermediario. Se quitan
 * `cusuario` y `productor_elegido` del cuerpo; el resto (p. ej. el productor de Pastora) sigue igual.
 */
async function sanearEmisionPublica(req: IncomingMessage, res: ServerResponse, next: () => void) {
  const cuerpo = await leerCuerpo(req);
  if (!cuerpo) return responder(res, 413, { success: false, message: 'La emisión es demasiado grande.' });
  try {
    const json: unknown = JSON.parse(cuerpo.toString('utf8'));
    if (json && typeof json === 'object' && !Array.isArray(json)) {
      const { cusuario: _u, [CAMPO_PRODUCTOR_ELEGIDO]: _p, ...resto } = json as Record<string, unknown>;
      (req as IncomingMessage & ConCuerpo).cuerpoCotizador = Buffer.from(JSON.stringify(resto));
      return next();
    }
  } catch {
    // Sin JSON válido: nest-api lo rechaza con su propio mensaje.
  }
  (req as IncomingMessage & ConCuerpo).cuerpoCotizador = cuerpo;
  next();
}

async function reescribirEmision(cfg: ConfigSso, clave: 'productor' | 'cproductor', req: IncomingMessage, res: ServerResponse, next: () => void) {
  const sesion = await sesionResuelta(req, cfg);
  if (sesion.modo === 'invalida') return responderSesionInvalida(res, sesion);
  const cuerpo = await leerCuerpo(req);
  if (!cuerpo) return responder(res, 413, { success: false, message: 'La emisión es demasiado grande.' });
  let json: unknown = null;
  try {
    json = JSON.parse(cuerpo.toString('utf8'));
  } catch {
    // Sin JSON válido sigue igual: nest-api lo rechaza con su propio mensaje.
  }
  const actor = actorDeSesion(sesion);
  // Intermediario elegido: solo de un técnico y solo si existe y está activo; si no, 400 y no se emite.
  const pedido = productorElegidoDe(json);
  const v = await validarElegidos(pedido !== null ? [pedido] : [], actor, esActorTecnico(actor, cfg.tecnica), cfg.productorWeb, cfg.intermediarios);
  if (!v.ok) return responder(res, v.status, { success: false, message: v.message });
  const nuevo = aplicarSesionAEmision(json, actor, cfg.productorWeb, clave, pedido !== null ? v.elegidos.get(pedido) : null);
  (req as IncomingMessage & ConCuerpo).cuerpoCotizador = nuevo ? Buffer.from(JSON.stringify(nuevo)) : cuerpo;
  next();
}

/** GET {base}/sso/intermediarios?q=: solo una sesión SSO válida y técnica (403 si no); la key de nest-api no sale del servidor. */
async function buscarIntermediarios(cfg: ConfigSso, req: IncomingMessage, res: ServerResponse, ruta: string) {
  const sesion = await sesionResuelta(req, cfg);
  if (sesion.modo === 'invalida') return responderSesionInvalida(res, sesion);
  if (sesion.modo !== 'intermediario' || !esActorTecnico(sesion.actor, cfg.tecnica)) {
    return responder(res, 403, { success: false, message: 'Solo el área Técnica de La Mundial puede elegir el intermediario.' });
  }
  if (!cfg.intermediarios) return responder(res, 503, { success: false, message: 'La búsqueda de intermediarios no está configurada en el servidor del cotizador.' });
  const q = (new URL(ruta, 'http://x').searchParams.get('q') ?? '').trim().slice(0, 80);
  if (q.length < 2) return responder(res, 400, { success: false, message: 'Escribe al menos 2 caracteres para buscar.' });
  const r = await cfg.intermediarios.buscar(q, 20);
  if (!r.ok) return responder(res, r.status, { success: false, message: r.message });
  return responder(res, 200, { success: true, data: r.data });
}

/** GET {base}/sso/marca-logo: el logo (PNG o JPEG) de la empresa de demostración, solo con su sesión SSO válida; 404 para cualquier otra. */
export async function logoDemo(cfg: ConfigSso, req: IncomingMessage, res: ServerResponse, f: typeof fetch = fetch) {
  const sesion = await sesionResuelta(req, cfg);
  if (sesion.modo === 'invalida') return responderSesionInvalida(res, sesion);
  if (sesion.modo !== 'intermediario' || !esSesionDemo(sesion.actor, cfg) || !cfg.nexusUrl) return responder(res, 404, { success: false, message: 'Esta empresa no tiene marca propia.' });
  const r = await f(`${cfg.nexusUrl}/api/access/marca/${cfg.demoEmpresaId}/logo`, { signal: AbortSignal.timeout(8000) });
  const tipo = r.headers.get('content-type') ?? '';
  if (!r.ok || !/^image[/](png|jpeg)/.test(tipo)) return responder(res, 404, { success: false, message: 'La empresa no tiene logo cargado.' });
  const buf = Buffer.from(await r.arrayBuffer());
  res.statusCode = 200;
  res.setHeader('content-type', tipo.split(';')[0]);
  res.setHeader('cache-control', 'private, max-age=300');
  res.end(buf);
}

export interface OpcionesSesionSso {
  cfg: ConfigSso;
  sinBase: (url: string) => string;
  /** false = link público de Pastora: ni sesión ni reescritura. */
  habilitado: boolean;
}

/** Plugin: GET {base}/sso/sesion y productor/usuario de la sesión en la emisión directa por nest-api. */
export function sesionSso(o: OpcionesSesionSso): Plugin {
  if (o.habilitado && tecnicaSinConfigurar(o.cfg.tecnica)) {
    console.warn('[cotizador] COTIZADOR_TECNICA_LOGINS, COTIZADOR_TECNICA_ROLES y COTIZADOR_TECNICA_USUARIOS están vacías: nadie del SSO verá Parámetros y toda cotización del SSO se valida con la tarifa oficial.');
  }
  const middleware = (req: IncomingMessage, res: ServerResponse, next: () => void) => {
    const ruta = o.sinBase(req.url ?? '');
    if (!o.habilitado) {
      if (req.method !== 'POST' || !RUTAS_EMISION.some((r) => r.re.test(rutaNormalizada(ruta)))) return next();
      sanearEmisionPublica(req, res, next).catch(() => { if (!res.headersSent) responder(res, 500, { success: false, message: 'No se pudo preparar la emisión.' }); });
      return;
    }
    if (req.method === 'GET' && /^\/sso\/sesion(\?|$)/.test(ruta)) {
      sesionResuelta(req, o.cfg).then((s) => {
        if (s.modo === 'invalida') return responderSesionInvalida(res, s);
        return responder(res, 200, { success: true, data: sesionDeActor(actorDeSesion(s), o.cfg.productorWeb, esActorTecnico(actorDeSesion(s), o.cfg.tecnica), esSesionDemo(actorDeSesion(s), o.cfg)) });
      }).catch(() => { if (!res.headersSent) responder(res, 500, { success: false, message: 'No se pudo leer la sesión.' }); });
      return;
    }
    if (req.method === 'GET' && /^\/sso\/intermediarios(\?|$)/.test(ruta)) {
      buscarIntermediarios(o.cfg, req, res, ruta).catch(() => { if (!res.headersSent) responder(res, 500, { success: false, message: 'No se pudo buscar el intermediario.' }); });
      return;
    }
    if (req.method === 'GET' && /^[/]sso[/]marca-logo([?]|$)/.test(ruta)) {
      logoDemo(o.cfg, req, res).catch(() => { if (!res.headersSent) responder(res, 502, { success: false, message: 'No se pudo leer el logo de la empresa.' }); });
      return;
    }
    const emision = req.method === 'POST' ? RUTAS_EMISION.find((r) => r.re.test(rutaNormalizada(ruta))) : undefined;
    if (!emision) return next();
    reescribirEmision(o.cfg, emision.clave, req, res, next).catch((e: Error) => {
      console.error(`[cotizador] error al aplicar la sesión a la emisión: ${e.message}`);
      if (!res.headersSent) responder(res, 500, { success: false, message: 'No se pudo preparar la emisión.' });
    });
  };
  return {
    name: 'cotizador-sesion-sso',
    configureServer(server) { server.middlewares.use(middleware); },
    configurePreviewServer(server) { server.middlewares.use(middleware); },
  };
}
