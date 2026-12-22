// Intermediarios (maproduc) por nest-api, con la key del SERVIDOR del cotizador (nunca del navegador). Los usa:
//  - GET {base}/sso/intermediarios?q=  → búsqueda para el selector del usuario técnico (solo técnico, ver sesionSso.ts).
//  - la validación de `productor_elegido` al emitir y al guardar la cotización: el intermediario debe existir y estar
//    activo (GET /api/v1/intermediarios/:cproductor/resumen). La key necesita el scope `intermediarios:read`.
import { puedeElegirProductor, type ActorSso, type IntermediarioElegido } from '../src/sso/actor';

export interface IntermediarioResumen { cproductor: number; nombre: string; estatus: string; activo: boolean }

export type ResultadoBusqueda = { ok: true; data: IntermediarioResumen[] } | { ok: false; status: number; message: string };
export type ResultadoResumen = { ok: true; data: IntermediarioResumen | null } | { ok: false; status: number; message: string };

export interface ServicioIntermediarios {
  buscar: (q: string, limite?: number) => Promise<ResultadoBusqueda>;
  /** data null = no existe (404 de nest-api). */
  resumen: (cproductor: number) => Promise<ResultadoResumen>;
}

export interface OpcionesServicioIntermediarios {
  /** NEST_API_URL (sin barra final) y NEST_API_KEY (scope intermediarios:read). */
  url?: string;
  apiKey?: string;
  timeoutMs?: number;
  /** Para pruebas. */
  fetchFn?: typeof fetch;
}

const NO_DISPONIBLE = 'No se pudo consultar los intermediarios en este momento. Intenta de nuevo en unos minutos.';

function resumenDe(v: unknown): IntermediarioResumen | null {
  if (!v || typeof v !== 'object') return null;
  const d = v as Record<string, unknown>;
  const cproductor = Number(d.cproductor);
  if (!Number.isInteger(cproductor) || cproductor <= 0) return null;
  const estatus = typeof d.estatus === 'string' ? d.estatus.trim().slice(0, 5) : '';
  return {
    cproductor,
    nombre: typeof d.nombre === 'string' ? d.nombre.trim().slice(0, 150) : '',
    estatus,
    // Solo se confía en el booleano de nest-api (estatus 'V').
    activo: d.activo === true,
  };
}

/** Sin url o key devuelve undefined (el selector y la elección de intermediario quedan apagados: 503). */
export function crearServicioIntermediarios(o: OpcionesServicioIntermediarios): ServicioIntermediarios | undefined {
  const base = (o.url ?? '').replace(/\/+$/, '');
  if (!base || !o.apiKey) return undefined;
  const f = o.fetchFn ?? fetch;
  const timeout = o.timeoutMs ?? 5000;
  const llamar = async (ruta: string) => f(`${base}${ruta}`, { headers: { apikey: o.apiKey! }, signal: AbortSignal.timeout(timeout) });
  return {
    async buscar(q, limite = 20) {
      try {
        const r = await llamar(`/api/v1/intermediarios/buscar?q=${encodeURIComponent(q)}&limite=${limite}`);
        if (r.status === 400) return { ok: false, status: 400, message: 'Escribe al menos 2 caracteres para buscar.' };
        if (!r.ok) { console.error(`[cotizador] nest-api respondió ${r.status} al buscar intermediarios`); return { ok: false, status: 502, message: NO_DISPONIBLE }; }
        const j = (await r.json()) as { data?: unknown };
        const data = (Array.isArray(j?.data) ? j.data : []).map(resumenDe).filter((x): x is IntermediarioResumen => x !== null);
        return { ok: true, data };
      } catch {
        return { ok: false, status: 502, message: NO_DISPONIBLE };
      }
    },
    async resumen(cproductor) {
      try {
        const r = await llamar(`/api/v1/intermediarios/${cproductor}/resumen`);
        if (r.status === 404) return { ok: true, data: null };
        if (!r.ok) { console.error(`[cotizador] nest-api respondió ${r.status} al validar el intermediario ${cproductor}`); return { ok: false, status: 502, message: NO_DISPONIBLE }; }
        const j = (await r.json()) as { data?: unknown };
        return { ok: true, data: resumenDe(j?.data) };
      } catch {
        return { ok: false, status: 502, message: NO_DISPONIBLE };
      }
    },
  };
}

export type ResultadoElegidos = { ok: true; elegidos: Map<number, IntermediarioElegido> } | { ok: false; status: number; message: string };

/**
 * Valida en el servidor los `productor_elegido` pedidos por el navegador. Solo puede elegir un actor TÉCNICO o un usuario del
 * SSO sin productor en el token: si no (o no hay sesión), se ignoran (mapa vacío, como hoy). El código igual al productor
 * del token no necesita validarse.
 * Cada otro código debe existir y estar activo en nest-api; si no, error 400 y no se emite ni se guarda.
 */
export async function validarElegidos(ids: number[], actor: ActorSso | null, tecnico: boolean, productorWeb: number, servicio?: ServicioIntermediarios): Promise<ResultadoElegidos> {
  const elegidos = new Map<number, IntermediarioElegido>();
  if (!actor || !puedeElegirProductor(actor, tecnico)) return { ok: true, elegidos };
  const propio = actor.cproductor;
  for (const id of ids.filter((n) => n !== propio)) {
    if (!servicio) return { ok: false, status: 503, message: 'La elección de intermediario no está configurada en el servidor del cotizador (NEST_API_URL y NEST_API_KEY).' };
    const r = await servicio.resumen(id);
    if (!r.ok) return r;
    if (!r.data) return { ok: false, status: 400, message: `El intermediario ${id} no existe.` };
    if (!r.data.activo) return { ok: false, status: 400, message: `El intermediario ${id} no está activo.` };
    elegidos.set(id, { cproductor: id, nombre: r.data.nombre });
  }
  return { ok: true, elegidos };
}
