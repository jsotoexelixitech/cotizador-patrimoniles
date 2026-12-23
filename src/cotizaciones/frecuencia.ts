// Frecuencia de pago de la cotización. Cada pago compra un periodo de póliza: con Semestral, Trimestral o Mensual la
// póliza se emite con vigencia de 6, 3 o 1 mes y un solo recibo por la cuota de ese periodo (Anual: 12 meses y la prima
// completa, como siempre). Mismos códigos que nest-api (GET v1/riesgos-generales/frecuencias) y misma regla de cuota
// que Nexus (cotizaciones-rc.domain.ts, primeraCuota / bodyDeEmision): cada cobertura paga su prima / n.º de cuotas a
// dos decimales, así que la cuota no es la prima total dividida. Bimensual no existe en Sis2000 ni en nest-api.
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

/** La regla que ve el usuario cuando el contrato adjudicado (RCP / RCE) fija una vigencia menor a 12 meses. */
export const AVISO_VIGENCIA_UN_PAGO = 'Con un contrato de menos de 12 meses la póliza sale por la vigencia del contrato y el pago es en una sola cuota.';

/**
 * Frecuencia con la que se emite según el contrato. Con un contrato adjudicado de menos de un año (RCP / RCE) la póliza
 * sale por la vigencia del contrato y solo queda el pago único (A).
 * `mesesContrato`: vigencia menor a un año del contrato; undefined = sin contrato corto, todas las frecuencias.
 */
export const frecuenciaConVigencia = (v: unknown, mesesContrato?: number): FrecuenciaPago => (mesesContrato ? 'A' : frecuenciaDe(v));

/** «3 meses» / «1 mes». */
const textoMeses = (meses: number): string => `${meses} ${meses === 1 ? 'mes' : 'meses'}`;

/** Meses de póliza que compra cada pago con la frecuencia: S 6, T 3, M 1. undefined = anual. */
export const mesesDeFrecuencia = (v: unknown): number | undefined => {
  const f = datosFrecuencia(v);
  return f.cuotas > 1 ? f.meses : undefined;
};

/**
 * Meses de vigencia con que sale la póliza (`meses` del body de emisión): los del contrato corto de RCP / RCE (pago
 * único) o, sin él, los del periodo de la frecuencia de pago. undefined = un año (anual).
 */
export const mesesDePoliza = (v: unknown, mesesContrato?: number): number | undefined => mesesContrato || mesesDeFrecuencia(v);

/** «la póliza cubre 6 meses»: lo que compra el pago de una cuota. */
export const textoPeriodo = (cuotas: number): string => `la póliza cubre ${textoMeses(Math.round(12 / Math.max(1, cuotas)))}`;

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
 * Pago de una opción con la frecuencia de la cotización. Anual: la prima de la opción, como siempre. Con frecuencia de
 * pago: la cuota del periodo de cada póliza (misma cuenta que Nexus al abrir el checkout). null si la opción no existe.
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

/** «Pago mensual · vigencia 1 mes»; con pago anual, «Pago anual». */
export const textoFrecuencia = (p: Pick<PagoOpcion, 'frecuencia' | 'cuotas'>): string =>
  (p.cuotas > 1 ? `Pago ${nombreFrecuencia(p.frecuencia).toLowerCase()} · vigencia ${textoMeses(datosFrecuencia(p.frecuencia).meses)}` : 'Pago anual');

/** «Anual» / «Mensual (vigencia 1 mes)»: la frecuencia de pago tal como la imprimen los PDF de cotización. */
export const textoFrecuenciaPdf = (v: unknown): string => {
  const f = datosFrecuencia(v);
  return f.cuotas > 1 ? `${f.nombre} (vigencia ${textoMeses(f.meses)})` : f.nombre;
};

type BodyEmision = { ifrecuencia?: unknown; meses?: unknown; prima_total?: unknown; coberturas?: unknown };

/**
 * Body que recibe nest-api cuando el cotizador emite directo (sin Nexus). Igual que bodyDeEmision de Nexus: anual o
 * contrato corto, tal cual; con frecuencia de pago se emite el periodo (`ifrecuencia` A: un solo recibo, `meses` =
 * 12 / cuotas) y la prima de cada cobertura es su cuota, así el recibo es exactamente la cuota del periodo.
 */
export function bodyDePeriodo<T extends BodyEmision>(body: T): T {
  const f = datosFrecuencia(body.ifrecuencia);
  if (f.cuotas <= 1) return body;
  const coberturas = (Array.isArray(body.coberturas) ? body.coberturas : []) as unknown[];
  const cuotaDe = (c: unknown): number => {
    const p = esObj(c) ? Number(c.prima) : 0;
    return cuotaRegularCentimos(Number.isFinite(p) && p > 0 ? Math.round(redondear(p) * 100) : 0, f.cuotas) / 100;
  };
  return {
    ...body, ifrecuencia: 'A', meses: f.meses,
    coberturas: coberturas.map((c) => (esObj(c) ? { ...c, prima: cuotaDe(c) } : c)),
    prima_total: redondear(coberturas.reduce<number>((t, c) => t + cuotaDe(c), 0)),
  };
}

/**
 * ¿La respuesta de Nexus al abrir el pago corresponde a lo que se va a cobrar? Con cuotas, Nexus devuelve la
 * frecuencia, el n.º de cuotas y el monto de la 1.ª: sin ese eco (un Nexus anterior cobraría la prima anual completa)
 * o con otro monto no se abre el pago. null = coincide; si no, el motivo.
 */
export function errorEcoCheckout(pago: PagoOpcion, eco: { ifrecuencia?: unknown; cuotas?: unknown; cuota?: unknown }): string | null {
  if (pago.cuotas <= 1) return eco.ifrecuencia === undefined || eco.ifrecuencia === 'A' ? null : 'El enlace de pago no corresponde al pago anual de la cotización.';
  const centimos = (n: number) => Math.round(n * 100);
  if (eco.ifrecuencia !== pago.frecuencia || Number(eco.cuotas) !== pago.cuotas) return 'El pago en cuotas no está disponible en este momento.';
  if (!(Number(eco.cuota) > 0) || centimos(Number(eco.cuota)) !== centimos(pago.cuota)) return 'El monto de la cuota del enlace de pago no coincide con el de la cotización.';
  return null;
}
