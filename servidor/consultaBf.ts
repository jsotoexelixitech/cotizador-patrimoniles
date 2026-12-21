// Consulta del beneficiario final (BF) de una empresa J antes de pagar o emitir.
//   GET {base}/bf/consulta?tipo=J&documento=123456789
// Ruta propia del servidor del cotizador (mismo patrón que servidor/clienteBusqueda.ts): el navegador no llega a nest-api
// ni conoce su key, y el proxy genérico /nest sigue bloqueando /api/v1/beneficiario-final/* (servidor/rutasNest.ts).
// Fuente: POST /api/v1/beneficiario-final/consulta de nest-api (solo lectura). La key necesita el permiso de consulta.
// PRIVACIDAD: solo sale lo mínimo.
//  - Con sesión válida de Sys2000: { activo, tieneBf, bfNombre } (nombre del BF registrado; nunca su documento).
//  - Sin sesión (vista cliente): solo { activo, tieneBf } y con límite por IP. Ni el nombre de la empresa ni el del BF.
//  - Solo se consulta el tipo J. Nada se registra ni se guarda.
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Plugin } from 'vite';
import { actorDeSesion, sesionResuelta, responderSesionInvalida, type ConfigSso } from './sesionSso';
import { crearLimite } from './correoCliente';
import type { ConsultaBf } from '../src/cotizaciones/beneficiarioFinal';

export const RUTA_CONSULTA_BF = /^\/bf\/consulta(\?|$)/;

type Obj = Record<string, unknown>;
const esObj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v);
const texto = (v: unknown, max: number): string => (typeof v === 'string' || typeof v === 'number' ? String(v).replace(/\s+/g, ' ').trim().slice(0, max) : '');

/** Respuesta de nest-api ({ status, data } o el objeto suelto) → lo mínimo. null si no tiene la forma esperada. */
export function consultaDeRespuesta(body: unknown): ConsultaBf | null {
  const raiz = esObj(body) ? body : null;
  const d = raiz && esObj(raiz.data) ? raiz.data : raiz;
  if (!d || typeof d.activo !== 'boolean') return null;
  const bf = esObj(d.beneficiario_final) ? texto(d.beneficiario_final.nombre, 120) : '';
  return { activo: d.activo, tieneBf: d.activo && d.tiene_bf === true, ...(d.activo && d.tiene_bf === true && bf ? { bfNombre: bf } : {}) };
}

export interface OpcionesNestBf {
  /** NEST_API_URL sin / final y NEST_API_KEY (con el permiso POST /api/v1/beneficiario-final/consulta). */
  nest: string;
  nestApiKey?: string;
  timeoutMs?: number;
  fetch?: typeof fetch;
}

/** Consulta a nest-api. null = no se pudo (sin key, sin permiso, caída o respuesta rara): quien llama decide qué hacer. */
export async function consultarBfEnNest(o: OpcionesNestBf, tipo: string, rif: string): Promise<ConsultaBf | null> {
  if (!o.nest || !o.nestApiKey) return null;
  try {
    const r = await (o.fetch ?? fetch)(`${o.nest}/api/v1/beneficiario-final/consulta`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', apikey: o.nestApiKey },
      body: JSON.stringify({ tipo_cedula: tipo, rif }),
      signal: AbortSignal.timeout(o.timeoutMs ?? 8000),
    });
    if (!r.ok) return null;
    return consultaDeRespuesta(await r.json().catch(() => null));
  } catch {
    return null;
  }
}

export interface OpcionesConsultaBf extends OpcionesNestBf {
  sso: ConfigSso;
  habilitado: boolean;
  sinBase: (url: string) => string;
  maxPorUsuario?: number;
  ventanaMs?: number;
  ahora?: () => number;
}

function responder(res: ServerResponse, status: number, cuerpo: unknown) {
  res.statusCode = status;
  res.setHeader('content-type', 'application/json; charset=utf-8');
  res.setHeader('cache-control', 'no-store');
  res.end(JSON.stringify(cuerpo));
}

const ipDe = (req: IncomingMessage): string => {
  const f = String(req.headers['x-forwarded-for'] ?? '').split(',')[0].trim();
  return f || req.socket?.remoteAddress || 'sin-ip';
};

export function crearConsultaBf(o: OpcionesConsultaBf) {
  const limiteSesion = crearLimite(o.maxPorUsuario ?? 30, o.ventanaMs ?? 60_000, o.ahora);
  const limiteIp = crearLimite(Math.max(1, Math.floor((o.maxPorUsuario ?? 30) / 3)), o.ventanaMs ?? 60_000, o.ahora);

  async function consultar(req: IncomingMessage, res: ServerResponse, ruta: string) {
    // Con token inválido o vencido: 401. Sin token: vista cliente (solo booleanos).
    const sesion = await sesionResuelta(req, o.sso);
    if (sesion.modo === 'invalida') return responderSesionInvalida(res, sesion);
    const actor = actorDeSesion(sesion);
    const conSesion = !!actor;
    const q = new URL(ruta, 'http://local').searchParams;
    const tipo = String(q.get('tipo') ?? '').trim().toUpperCase();
    const digitos = String(q.get('documento') ?? '').replace(/\D/g, '');
    if (tipo !== 'J' || digitos.length < 5 || digitos.length > 11 || !/[1-9]/.test(digitos)) {
      return responder(res, 400, { success: false, message: 'Documento no válido.' });
    }
    if (!o.nest || !o.nestApiKey) return responder(res, 503, { success: false, message: 'La consulta del beneficiario final no está configurada.' });
    const clave = conSesion ? `s:${actor?.empresaId ?? ''}:${actor?.cusuario ?? actor?.login ?? 'sso'}` : `ip:${ipDe(req)}`;
    if (!(conSesion ? limiteSesion : limiteIp)(clave)) return responder(res, 429, { success: false, message: 'Demasiadas consultas. Espera un momento.' });
    const c = await consultarBfEnNest(o, tipo, digitos);
    if (!c) return responder(res, 502, { success: false, message: 'No se pudo consultar el beneficiario final.' });
    const { bfNombre, ...minimo } = c;
    return responder(res, 200, { success: true, data: conSesion && bfNombre ? { ...minimo, bfNombre } : minimo });
  }

  return (req: IncomingMessage, res: ServerResponse, next: () => void) => {
    if (!o.habilitado) return next();
    const ruta = o.sinBase(req.url ?? '');
    if (!RUTA_CONSULTA_BF.test(ruta)) return next();
    if (req.method !== 'GET') return responder(res, 405, { success: false, message: 'Método no permitido.' });
    consultar(req, res, ruta).catch(() => { if (!res.headersSent) responder(res, 500, { success: false, message: 'No se pudo consultar el beneficiario final.' }); });
  };
}

/** Plugin: va antes del proxy; en `vite` y en `vite preview`. */
export function consultaBf(o: OpcionesConsultaBf): Plugin {
  const middleware = crearConsultaBf(o);
  return {
    name: 'cotizador-consulta-bf',
    configureServer(server) { server.middlewares.use(middleware); },
    configurePreviewServer(server) { server.middlewares.use(middleware); },
  };
}
