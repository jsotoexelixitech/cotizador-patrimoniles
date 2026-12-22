// Revisión técnica por suma asegurada (RCG ramo 28, RCP 27, RCE 37). Módulo puro: sin React, window ni import.meta.env.
//
//   suma <= desde (1.000.000)          → flujo normal: cotizada → pagar / emitir.
//   desde < suma <= máxima (4.000.000) → Nexus la guarda en_revision: no se paga ni se emite hasta que Técnica la apruebe.
//   suma > máxima                      → no cotiza.
//
// «Suma» de una cotización = `limite` de la opción elegida (datos.opcionElegida) o, si no hay elegida, la mayor:
//   · RCG: la suma asegurada de la opción (límite de la cobertura básica).
//   · RCP / RCE: el mayor límite anual por evento / año póliza entre los productos de la opción (con «Ambas» no se
//     suman las dos pólizas: cada una es independiente).
// En USD y EUR se compara el número tal cual; en Bs. se convierte a dólares con la tasa BCV que usó Nexus.
// La decisión es de Nexus (COTIZACIONES_RC_REVISION_DESDE / _SUMA_MAXIMA); este módulo solo la repite para avisar
// antes (tope) y para mostrar qué opciones se pueden pagar.

export const REVISION_DESDE_DEFECTO = 1_000_000;
export const SUMA_MAXIMA_DEFECTO = 4_000_000;

export interface UmbralesRevision { desde: number; maxima: number }

const positivo = (v: unknown): number | null => {
  const n = Number(String(v ?? '').trim());
  return Number.isFinite(n) && n > 0 ? n : null;
};

/** COTIZADOR_REVISION_DESDE y COTIZADOR_SUMA_MAXIMA (servidor del cotizador); inválidos o incoherentes = valores por defecto. */
export function umbralesRevision(env: Record<string, string | undefined> = {}): UmbralesRevision {
  const desde = positivo(env.COTIZADOR_REVISION_DESDE) ?? REVISION_DESDE_DEFECTO;
  const maxima = positivo(env.COTIZADOR_SUMA_MAXIMA) ?? SUMA_MAXIMA_DEFECTO;
  return desde < maxima ? { desde, maxima } : { desde: REVISION_DESDE_DEFECTO, maxima: SUMA_MAXIMA_DEFECTO };
}

export const MENSAJE_EN_REVISION = 'Tu solicitud pasó a revisión técnica de La Mundial; te contactaremos.';

type Obj = Record<string, unknown>;
const esObj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v);

export const esMonedaBs = (m: unknown): boolean => {
  const t = String(m ?? '').trim().toUpperCase();
  return t.startsWith('BS') || t === 'VES';
};

/** Suma de la cotización según la regla de arriba (en su moneda). */
export function sumaDeCotizacion(datos: unknown): number {
  const alts = esObj(datos) && Array.isArray(datos.alternativas) ? datos.alternativas : [];
  const limites = alts.filter(esObj).map((a) => ({ opcion: a.opcion, limite: Number(a.limite) || 0 }));
  if (!limites.length) return 0;
  const e = limites.find((l) => l.opcion === (esObj(datos) ? datos.opcionElegida : null));
  return e ? e.limite : Math.max(...limites.map((l) => l.limite));
}

/**
 * Aviso previo del servidor del cotizador: la suma supera el tope y no se cotiza. En Bs. no se juzga aquí (necesita la
 * tasa BCV del día): lo decide Nexus.
 */
export function errorSumaMaxima(datos: unknown, u: UmbralesRevision = umbralesRevision()): string | null {
  if (esObj(datos) && esMonedaBs(datos.moneda)) return null;
  const suma = sumaDeCotizacion(datos);
  return suma > u.maxima
    ? `La suma asegurada (${suma.toLocaleString('es-VE')}) supera el máximo que se cotiza (${u.maxima.toLocaleString('es-VE')}).`
    : null;
}

/** Lo que Nexus devuelve de la revisión (sin quién la resolvió más que el nombre). */
export interface RevisionPublica {
  requerida: boolean;
  /** Por qué se pidió la revisión: suma sobre el umbral o actividad restringida (mesa técnica). Sin dato = suma. */
  motivo?: 'suma' | 'actividad' | null;
  suma: number;
  sumaUsd?: number | null;
  desde: number;
  maxima: number;
  solicitadaEn: string;
  resolucion: { estado: 'aprobada' | 'rechazada'; por: string | null; en: string; motivo: string | null } | null;
}

/**
 * Por qué una opción no se puede pagar o emitir (null = se puede). Sin revisión guardada (cotización anterior a la
 * regla) no se bloquea. Usa los umbrales que Nexus guardó con la cotización.
 */
export function motivoOpcionBloqueada(
  revision: RevisionPublica | null | undefined, moneda: unknown, limite: number, mesaTecnica = false,
): string | null {
  // Actividad restringida (también las guardadas antes de la regla): no se paga hasta que Técnica apruebe.
  if ((mesaTecnica || revision?.motivo === 'actividad') && revision?.resolucion?.estado !== 'aprobada') {
    return 'La actividad es restringida: necesita la aprobación de la mesa técnica de La Mundial.';
  }
  if (!revision) return null;
  let ref: number | null = limite;
  if (esMonedaBs(moneda)) ref = revision.sumaUsd != null && revision.suma > 0 ? limite * (revision.sumaUsd / revision.suma) : null;
  if (ref !== null && ref > revision.maxima) return `La opción supera la suma máxima que se cotiza (${revision.maxima.toLocaleString('es-VE')}).`;
  if ((ref === null || ref > revision.desde) && revision.resolucion?.estado !== 'aprobada') {
    return `La opción supera ${revision.desde.toLocaleString('es-VE')}: necesita la aprobación del área Técnica de La Mundial.`;
  }
  return null;
}
