// Frecuencia de pago de la cotización. La póliza es anual; con Semestral, Trimestral o Mensual se emite fraccionada: al
// pagar se cobra la 1.ª cuota y las demás quedan como recibos pendientes de la póliza en Sis2000. Mismos códigos que
// nest-api (GET v1/riesgos-generales/frecuencias) y misma regla de cuota que el SP de emisión y que Nexus
// (cotizaciones-rc.domain.ts, primeraCuota): cada cobertura paga su prima / n.º de cuotas a dos decimales, así que la
// cuota no es la prima total dividida. Bimensual no existe en Sis2000 ni en nest-api: no se ofrece.
// Módulo puro: sin React, zustand, window ni import.meta.env (lo usa servidor/proxyNexus.ts por verificarPrima).
import { redondear } from '../tarifas/comun';

export type FrecuenciaPago = 'A' | 'S' | 'T' | 'M';

export interface DatosFrecuencia {
  valor: FrecuenciaPago;
  nombre: string;
  /** Cuotas del año de póliza (1 = un solo pago). */
  cuotas: number;
  /** Meses que cubre cada cuota. */
  meses: number;
}

export const FRECUENCIAS_PAGO: DatosFrecuencia[] = [
  { valor: 'A', nombre: 'Anual', cuotas: 1, meses: 12 },
  { valor: 'S', nombre: 'Semestral', cuotas: 2, meses: 6 },
  { valor: 'T', nombre: 'Trimestral', cuotas: 4, meses: 3 },
  { valor: 'M', nombre: 'Mensual', cuotas: 12, meses: 1 },
];

export const esFrecuencia = (v: unknown): v is FrecuenciaPago => FRECUENCIAS_PAGO.some((f) => f.valor === v);

/** Frecuencia válida; sin dato (cotizaciones anteriores a la frecuencia) o con uno desconocido, anual. */
export const frecuenciaDe = (v: unknown): FrecuenciaPago => (esFrecuencia(v) ? v : 'A');

export const datosFrecuencia = (v: unknown): DatosFrecuencia => {
  const f = frecuenciaDe(v);
  return FRECUENCIAS_PAGO.find((x) => x.valor === f) ?? FRECUENCIAS_PAGO[0];
};

/** La regla que ve el usuario cuando la vigencia de la cotización no es de 12 meses. */
export const AVISO_VIGENCIA_UN_PAGO = 'Con vigencia distinta de 12 meses el pago es en una sola cuota.';

/**
 * Frecuencia con la que se emite según la vigencia. Sis2000 fracciona siempre sobre 12 meses (un recibo cada 12 / cuotas
 * meses): con una vigencia menor las cuotas pasarían del fin de la póliza, así que solo queda el pago único (A).
 * `meses`: vigencia menor a un año fijada en la cotización; undefined = 12 meses, todas las frecuencias.
 */
export const frecuenciaConVigencia = (v: unknown, meses?: number): FrecuenciaPago => (meses ? 'A' : frecuenciaDe(v));

/**
 * «23/12/2026 – 23/06/2027»: desde y hasta de la póliza si se emite hoy, como los arma nest-api (desde = día UTC de la
 * emisión; hasta = desde + meses respetando el fin de mes, o un año después sin `meses`).
 */
export function fechasVigencia(meses?: number, hoy: Date = new Date()): string {
  const dos = (n: number) => String(n).padStart(2, '0');
  const dma = (f: Date) => `${dos(f.getUTCDate())}/${dos(f.getUTCMonth() + 1)}/${f.getUTCFullYear()}`;
  const y = hoy.getUTCFullYear();
  const m = hoy.getUTCMonth();
  const d = hoy.getUTCDate();
  let hasta = `${dos(d)}/${dos(m + 1)}/${y + 1}`;
  if (meses && meses > 0) {
    const ultimoDia = new Date(Date.UTC(y, m + meses + 1, 0)).getUTCDate();
    hasta = dma(new Date(Date.UTC(y, m + meses, Math.min(d, ultimoDia))));
  }
  return `${dma(hoy)} – ${hasta}`;
}

export const cuotasDe = (v: unknown): number => datosFrecuencia(v).cuotas;
export const nombreFrecuencia = (v: unknown): string => datosFrecuencia(v).nombre;

/**
 * Regla de sp_emision_condominio_nexus para una cobertura, en céntimos enteros: las primeras cuotas pagan
 * ROUND(prima / cuotas, 2) (la mitad hacia arriba, como SQL Server) y la última absorbe el ajuste del redondeo.
 */
export const cuotaRegularCentimos = (centimos: number, cuotas: number): number => Math.floor((2 * centimos + cuotas) / (2 * cuotas));

/**
 * ¿La cobertura lleva al menos 0,01 en todos los recibos de la póliza? Con primas de céntimos no siempre: 0,01 en 12
 * cuotas paga 0,00 once veces y 0,01 la última; 0,01 en 2 cuotas paga 0,01 y 0,00.
 */
export const pagaEnTodasLasCuotas = (centimos: number, cuotas: number): boolean => {
  const regular = cuotaRegularCentimos(centimos, cuotas);
  return regular >= 1 && centimos - (cuotas - 1) * regular >= 1;
};

/** 1.ª cuota de una póliza: la suma de la cuota de cada cobertura (regla del SP de emisión). */
export function primeraCuota(primas: number[], cuotas: number): number {
  const n = Math.max(1, Math.trunc(cuotas));
  const centimos = primas.reduce((t, p) => {
    const cts = Number.isFinite(p) && p > 0 ? Math.round(redondear(p) * 100) : 0;
    return t + cuotaRegularCentimos(cts, n);
  }, 0);
  return centimos / 100;
}

type Obj = Record<string, unknown>;
const esObj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v);

/** Bodies de emisión de la opción (uno por póliza); vacío si esa opción no se paga en línea. */
const bodiesDe = (emisiones: unknown, opcion: string | null): Obj[] => {
  const v = opcion && esObj(emisiones) ? emisiones[opcion] : undefined;
  return (Array.isArray(v) ? v : [v]).filter(esObj);
};

const primasDe = (body: Obj): number[] =>
  (Array.isArray(body.coberturas) ? body.coberturas : []).map((c) => (esObj(c) ? Number(c.prima) : 0));

/** Lo mínimo de la cotización guardada que hace falta para saber qué se paga. */
export interface CotizacionConPago {
  alternativas: { opcion: string; prima: number; detalle?: { prima: number }[] }[];
  emisiones?: unknown;
  estado?: unknown;
}

/**
 * Frecuencia con la que se guardó la cotización: la de sus bodies de emisión (con esa emite y cobra Nexus) o, si no
 * tiene ninguno (no se paga en línea), la del estado del cotizador.
 */
export function frecuenciaDeDatos(d: Pick<CotizacionConPago, 'emisiones' | 'estado'>): FrecuenciaPago {
  if (esObj(d.emisiones)) {
    for (const v of Object.values(d.emisiones)) {
      const body = (Array.isArray(v) ? v : [v]).find(esObj);
      if (body) return frecuenciaDe(body.ifrecuencia);
    }
  }
  const comun = esObj(d.estado) && esObj(d.estado.comun) ? d.estado.comun : null;
  return frecuenciaDe(comun?.frecuencia);
}

/** Lo que se paga al emitir una opción de la cotización. */
export interface PagoOpcion {
  frecuencia: FrecuenciaPago;
  /** Cuotas del año de póliza (1 = pago anual). */
  cuotas: number;
  /** Prima anual de la opción. */
  primaAnual: number;
  /** Lo que se paga al emitir: la prima (anual) o la 1.ª cuota, con todas las pólizas de la opción. */
  cuota: number;
  /** Lo mismo por póliza (RCP + RCE son dos), en el orden de los bodies de emisión. */
  porPoliza: number[];
  /** true: sale de los bodies de emisión, es lo que cobra Nexus. false: la opción no tiene body y la cuota es referencial. */
  exacta: boolean;
}

/**
 * Pago de una opción con la frecuencia de la cotización. Anual: la prima de la opción, como siempre. Con cuotas: la
 * 1.ª cuota de cada póliza (misma cuenta que Nexus al abrir el checkout). null si la opción no existe.
 */
export function pagoDeOpcion(d: CotizacionConPago, opcion: string | null): PagoOpcion | null {
  const alt = d.alternativas.find((a) => a.opcion === opcion);
  if (!alt) return null;
  const bodies = bodiesDe(d.emisiones, alt.opcion);
  const frecuencia = bodies.length ? frecuenciaDe(bodies[0].ifrecuencia) : frecuenciaDeDatos(d);
  const cuotas = cuotasDe(frecuencia);
  const primas = bodies.length
    ? bodies.map((b) => redondear(Number(b.prima_total) || 0))
    : alt.detalle?.length ? alt.detalle.map((x) => redondear(x.prima)) : [alt.prima];
  if (cuotas <= 1) return { frecuencia: 'A', cuotas: 1, primaAnual: alt.prima, cuota: alt.prima, porPoliza: primas, exacta: bodies.length > 0 };
  // Sin body no se conoce la prima de cada cobertura: la cuota sale de la prima de la póliza y puede variar en céntimos.
  const porPoliza = bodies.length ? bodies.map((b) => primeraCuota(primasDe(b), cuotas)) : primas.map((p) => primeraCuota([p], cuotas));
  return { frecuencia, cuotas, primaAnual: alt.prima, cuota: redondear(porPoliza.reduce((t, x) => t + x, 0)), porPoliza, exacta: bodies.length > 0 };
}

/** «Pago mensual · 12 cuotas»; con pago anual, «Pago anual». */
export const textoFrecuencia = (p: Pick<PagoOpcion, 'frecuencia' | 'cuotas'>): string =>
  (p.cuotas > 1 ? `Pago ${nombreFrecuencia(p.frecuencia).toLowerCase()} · ${p.cuotas} cuotas` : 'Pago anual');

/** «Anual» / «Mensual (12 cuotas)»: la frecuencia de pago tal como la imprimen los PDF de cotización. */
export const textoFrecuenciaPdf = (v: unknown): string => {
  const f = datosFrecuencia(v);
  return f.cuotas > 1 ? `${f.nombre} (${f.cuotas} cuotas)` : f.nombre;
};

/** Lo que no se paga al emitir: «La otra cuota queda como recibo pendiente» / «Las otras 11 cuotas quedan como recibos pendientes». */
export const textoRestantes = (cuotas: number): string =>
  (cuotas - 1 === 1 ? 'La otra cuota queda como recibo pendiente' : `Las otras ${cuotas - 1} cuotas quedan como recibos pendientes`);

/**
 * ¿La respuesta de Nexus al abrir el pago corresponde a lo que se va a cobrar? Con cuotas, Nexus devuelve la
 * frecuencia, el n.º de cuotas y el monto de la 1.ª: sin ese eco (un Nexus anterior cobraría la prima anual completa)
 * o con otro monto no se abre el pago. null = coincide; si no, el motivo.
 */
export function errorEcoCheckout(pago: PagoOpcion, eco: { ifrecuencia?: unknown; cuotas?: unknown; cuota?: unknown }): string | null {
  if (pago.cuotas <= 1) return eco.ifrecuencia === undefined || eco.ifrecuencia === 'A' ? null : 'El enlace de pago no corresponde al pago anual de la cotización.';
  const centimos = (n: number) => Math.round(n * 100);
  if (eco.ifrecuencia !== pago.frecuencia || Number(eco.cuotas) !== pago.cuotas) return 'El pago en cuotas no está disponible en este momento.';
  if (!(Number(eco.cuota) > 0) || centimos(Number(eco.cuota)) !== centimos(pago.cuota)) return 'El monto de la 1.ª cuota del enlace de pago no coincide con el de la cotización.';
  return null;
}
