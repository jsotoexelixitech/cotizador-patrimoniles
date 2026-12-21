// Combo de coberturas por ramo (acuerdo con La Mundial, 30-oct-2026): todas las coberturas con tarifa vigente
// del ramo (GET v1/riesgos-generales/coberturas?cramo), sin depender de un plan. Cada cobertura elegida lleva su
// suma dentro de sus topes; su prima es suma × tasa / 100 o, si no tiene tasa, la prima fija de Sis2000.
// Se emite con POST v1/riesgos-generales/emision en modo combo: un plan vigente del ramo hace de contenedor
// (moneda, cplan y regla de duplicados) y la póliza lleva las coberturas y sumas elegidas; nest-api recalcula la prima.
import { redondear } from './comun';
import { faltantesContacto, type ContactoEmision } from '../cotizaciones/contacto';
import { armarEmisionCoberturas, type CoberturaTarifa, type CotizacionCoberturas, type DatosEmisionCoberturas } from './coberturas';
import { errorDeRespuesta, type RamoCatalogo } from './planes-rcg';

/** Cobertura del ramo: la de la tarifa del plan sin suma por defecto, con moneda y prima fija. */
export interface CoberturaRamo extends Omit<CoberturaTarifa, 'msumaplan'> {
  cmoneda: string;
  /** Prima fija: aplica cuando la cobertura no tiene tasa (pprima 0). */
  mprima: number;
}

type Obj = Record<string, unknown>;

/** Básica ('1') primero y luego por código numérico, como las devuelve nest-api. */
const orden = (ccober: string) => (ccober === '1' ? -1 : Number.isFinite(Number(ccober)) ? Number(ccober) : Infinity);

/** GET v1/riesgos-generales/coberturas?cramo: una fila por cobertura (si se repite el código, vale la primera). */
export function parsearCoberturasRamo(body: unknown): CoberturaRamo[] {
  const error = errorDeRespuesta(body);
  if (error) throw new Error(error);
  let d = body as Obj | undefined;
  for (let i = 0; i < 3 && d && !Array.isArray(d.coberturas) && d.data; i++) d = d.data as Obj;
  if (!d || !Array.isArray(d.coberturas)) throw new Error('nest-api no devolvió las coberturas del ramo.');
  return (d.coberturas as Obj[])
    .map((c) => ({
      ccober: String(c.ccober ?? '').trim(),
      ctarifa: String(c.ctarifa ?? '').trim(),
      nombre: String(c.xcobertura ?? '').trim(),
      cmoneda: String(c.cmoneda ?? '$').trim(),
      obligatoria: c.obligatoria === true,
      pprima: Number(c.pprima ?? 0),
      mprima: Number(c.mprima ?? 0),
      msumamin: Number(c.msumamin ?? 0),
      msumamax: Number(c.msumamax ?? 0),
      pcomision: Number(c.pcomision ?? 0),
    }))
    .filter((c, i, todas) => c.ccober && todas.findIndex((x) => x.ccober === c.ccober) === i)
    .sort((a, b) => orden(a.ccober) - orden(b.ccober) || a.ccober.localeCompare(b.ccober));
}

/** Sin tarifa en Sis2000: ni tasa (pprima) ni prima fija (mprima). Su prima sería 0: no se puede emitir con ella. */
export const sinTarifa = (c: { pprima: number; mprima: number }) => !(c.pprima > 0) && !(c.mprima > 0);

/**
 * Nombres de las coberturas del combo (elegidas u obligatorias) sin tarifa en Sis2000 que todavía no tienen prima:
 * Técnico no les escribió tasa ni prima (> 0) en la vista técnica.
 */
export function coberturasSinTarifa(catalogo: CoberturaRamo[], cot: CotizacionCoberturas): string[] {
  const porCob = new Map(catalogo.map((c) => [c.ccober, c]));
  return cot.coberturas.filter((c) => {
    const t = porCob.get(c.ccober);
    // Con tarifa oficial del cotizador (27/28/37) no hace falta Técnico.
    return t && !c.oficial ? sinTarifa(t) && !(c.tecnica && c.prima > 0) : false;
  }).map((c) => c.nombre);
}

/** Tasa (%) o prima que escribe Técnico para una cobertura sin tarifa; si hay prima, manda la prima. */
export interface PrimaTecnica { tasa?: string; prima?: string }

/** El combo lleva alguna prima fijada por Técnico: se emite con prima informada (nest-api modo cotizador). */
export const conPrimaTecnica = (cot: CotizacionCoberturas) => cot.coberturas.some((c) => c.tecnica);

/** Prima de Técnico para una suma: la prima escrita o suma × tasa / 100. null = no escribió nada; NaN = valor inválido. */
export function primaTecnica(t: PrimaTecnica | undefined, suma: number): number | null {
  const prima = t?.prima?.trim() ?? '';
  const tasa = t?.tasa?.trim() ?? '';
  if (prima !== '') { const n = Number(prima); return Number.isFinite(n) && n >= 0 ? redondear(n) : NaN; }
  if (tasa !== '') { const n = Number(tasa); return Number.isFinite(n) && n >= 0 ? redondear((suma * n) / 100) : NaN; }
  return null;
}

/** Moneda del combo para mostrar: la de sus coberturas en Sis2000 ('$' = USD). */
export const monedaCombo = (catalogo: CoberturaRamo[]) => {
  const m = catalogo[0]?.cmoneda.trim() ?? '';
  return !m || m === '$' ? 'USD' : m;
};

/** Moneda normalizada de una cobertura de Sis2000 ('$' → USD; Bs/VES → BS; €/EUR → EUR). */
export function monedaCobertura(c: { cmoneda: string }): string {
  const m = (c.cmoneda ?? '').trim().toUpperCase();
  if (!m || m === '$' || m === 'USD' || m === 'US$') return 'USD';
  if (m === 'BS' || m === 'BS.' || m === 'VES' || m === 'BSD' || m === 'BSF') return 'BS';
  if (m === '€' || m === 'EUR') return 'EUR';
  return m;
}

/** Moneda del combo = la de la básica ('1'); si no hay básica, la de la primera obligatoria o la primera cobertura. */
export function monedaBaseCombo(catalogo: CoberturaRamo[]): string {
  const base = catalogo.find((c) => c.ccober === '1') ?? catalogo.find((c) => c.obligatoria) ?? catalogo[0];
  return base ? monedaCobertura(base) : 'USD';
}

/** Coberturas del combo en otra moneda que la base: Sis2000 no emite una póliza con monedas mezcladas. */
export function coberturasOtraMoneda(catalogo: CoberturaRamo[], cot: CotizacionCoberturas): string[] {
  const base = monedaBaseCombo(catalogo);
  const porCob = new Map(catalogo.map((c) => [c.ccober, c]));
  return cot.coberturas.filter((c) => {
    const t = porCob.get(c.ccober);
    return !!t && monedaCobertura(t) !== base;
  }).map((c) => c.nombre);
}

const fmt = (n: number) => n.toLocaleString('es-VE');

/**
 * Tarifa oficial del cotizador de Google para el combo (ramos 27/28/37, ver combo-rc.ts): la prima va en la
 * cobertura básica de la moneda elegida y las demás coberturas marcadas van con prima 0.
 */
export interface TarifaComboOficial {
  /** ccober de la básica en la moneda de la cotización; entra siempre. */
  basica: string | null;
  /** Prima del motor; null = faltan datos o tienen errores (ver `errores`). */
  prima: number | null;
  /** Errores de los datos de tarifa (clase, tasa, nómina…): impiden continuar. */
  errores: string[];
  /** Error de la suma de la básica como límite del motor (RCG: entre 5.000 y 1.000.000). */
  errorSuma?: string;
  tasa?: number | null;
}

/**
 * Cotiza el combo: `elegidas` = ccober → suma escrita. Las obligatorias entran siempre (sin suma, con error).
 * Prima = suma × tasa / 100 o la prima fija; ninguna adicional puede superar la suma de la básica ('1').
 * Con `oficial` (ramos 27/28/37) la prima es la del cotizador, entera en su básica, y no se usa matarifa_d.
 */
export function cotizarCombo(
  catalogo: CoberturaRamo[], elegidas: Record<string, string>,
  /** Solo con la vista técnica: tasa o prima de Técnico para las coberturas sin tarifa (ccober → valores). */
  tecnico?: Record<string, PrimaTecnica>,
  oficial?: TarifaComboOficial | null,
): CotizacionCoberturas {
  const errores: Record<string, string> = {};
  const codBasica = oficial ? oficial.basica : '1';
  const coberturas = catalogo
    .filter((c) => c.obligatoria || elegidas[c.ccober] !== undefined || (!!oficial && c.ccober === oficial.basica))
    .map((c) => {
      const n = Number(elegidas[c.ccober] ?? '');
      const suma = Number.isFinite(n) ? redondear(n) : 0;
      if (!(suma > 0)) errores[c.ccober] = 'La suma debe ser mayor a 0.';
      else if (c.msumamin > 0 && suma < c.msumamin && !oficial) errores[c.ccober] = `Mínimo ${fmt(c.msumamin)}.`;
      else if (c.msumamax > 0 && suma > c.msumamax && !oficial) errores[c.ccober] = `Máximo ${fmt(c.msumamax)}.`;
      if (oficial) {
        // Topes de matarifa_d no aplican (como en emision-rc): manda el motor del cotizador.
        const esBasica = c.ccober === oficial.basica;
        if (esBasica && suma > 0 && oficial.errorSuma) errores[c.ccober] = oficial.errorSuma;
        const prima = esBasica && suma > 0 && oficial.prima != null ? oficial.prima : 0;
        return { ccober: c.ccober, nombre: c.nombre, tasa: esBasica ? oficial.tasa ?? 0 : 0, suma, prima, oficial: true };
      }
      // Sin tarifa en Sis2000: la tarifa la aplica Técnico (tasa o prima escrita en la vista técnica).
      const tec = tecnico && sinTarifa(c) ? primaTecnica(tecnico[c.ccober], suma > 0 ? suma : 0) : null;
      if (tec !== null && Number.isNaN(tec) && !errores[c.ccober]) errores[c.ccober] = 'La tasa o la prima de Técnico no es válida.';
      if (tec !== null && !Number.isNaN(tec)) {
        const tasa = tecnico?.[c.ccober]?.prima?.trim() ? (suma > 0 ? redondear((tec * 100 / suma) * 1e4) / 1e4 : 0) : Number(tecnico?.[c.ccober]?.tasa);
        return { ccober: c.ccober, nombre: c.nombre, tasa, suma, prima: suma > 0 ? tec : 0, tecnica: true };
      }
      const prima = !(suma > 0) ? 0 : c.pprima > 0 ? redondear((suma * c.pprima) / 100) : c.mprima;
      return { ccober: c.ccober, nombre: c.nombre, tasa: c.pprima, suma, prima };
    });
  const basica = coberturas.find((c) => c.ccober === codBasica);
  if (basica && basica.suma > 0) {
    for (const c of coberturas) {
      if (c !== basica && !errores[c.ccober] && c.suma > basica.suma) errores[c.ccober] = `No puede superar la suma de la básica (${fmt(basica.suma)}).`;
    }
  }
  const generales = coberturas.length ? [] : ['Elige al menos una cobertura.'];
  if (oficial) {
    if (!basica) generales.push(`La cobertura básica${oficial.basica ? ` (${oficial.basica})` : ''} de esa moneda no está entre las coberturas del ramo.`);
    generales.push(...oficial.errores);
  }
  return {
    suma_asegurada: basica ? basica.suma : Math.max(0, ...coberturas.map((c) => c.suma)),
    prima_total: redondear(coberturas.reduce((s, c) => s + c.prima, 0)),
    coberturas,
    errores,
    generales,
  };
}

/** Ramos donde Sis2000 exige número de apartamento o unidad (clave asegurado + plan + unidad). */
export const RAMOS_CON_UNIDAD = [28, 38];

export const pideUnidad = (cramo: number | null) => cramo != null && RAMOS_CON_UNIDAD.includes(cramo);

/** Plan contenedor del combo: un plan vigente del ramo en Sis2000 (valrep/planes/riesgos-generales). */
export interface PlanContenedor { cplan: string; xplan: string }

/** Planes vigentes del ramo para usar como contenedor, ordenados por código. */
export function planesContenedor(catalogo: RamoCatalogo[], cramo: number | null): PlanContenedor[] {
  const ramo = catalogo.find((r) => r.cramo === cramo);
  return (ramo?.planes ?? [])
    .map((p) => ({ cplan: p.cplan, xplan: p.xplan }))
    .sort((a, b) => a.cplan.localeCompare(b.cplan, 'es', { numeric: true }));
}

/** nest-api exige direccion_riesgo (sale de la ubicación del riesgo del paso del tomador). */
export const FALTA_DIRECCION = 'Indica la ubicación (dirección) del riesgo en el paso del tomador: Sis2000 la exige para emitir.';

/** Lo que falta para poder emitir el combo (vacío = listo). */
export function faltantesEmisionCombo(x: {
  cramo: number | null; cplan: string; apartamento: string; valida: boolean; documento: string;
  /** Coberturas del combo sin tasa ni prima fija en Sis2000 (no se emite con ellas). */
  sinTarifa?: string[];
  /** Prima total calculada; una póliza nunca sale con prima 0. */
  primaTotal?: number;
  /** Ubicación del riesgo (direccion_riesgo): obligatoria en la emisión. Sin el campo no se valida (compatibilidad). */
  direccion?: string;
  /** Teléfono y dirección del tomador y del asegurado distinto (R-102267): obligatorios para emitir. Sin el campo no se valida (compatibilidad). */
  contacto?: ContactoEmision;
  /** Coberturas en otra moneda que la básica (no se emiten juntas). */
  otraMoneda?: string[];
}): string[] {
  const f: string[] = [];
  if (!x.valida) f.push('Revisa las coberturas y sumas en el paso de cotización.');
  if (x.sinTarifa?.length) {
    const n = x.sinTarifa;
    const lista = n.length > 5 ? `${n.slice(0, 5).join(', ')} y ${n.length - 5} más` : n.join(', ');
    f.push(`Falta la tasa de ${lista}: escríbela en la columna «Tasa %» del paso de cotización (o que Técnico la cargue en el «Tarificador»).`);
  }
  if (x.primaTotal !== undefined && !(x.primaTotal > 0)) f.push('La prima total del combo es 0: no se puede emitir una póliza sin prima.');
  const rif = x.documento.replace(/\D/g, '');
  if (!rif || rif.length > 9) f.push('Indica el RIF o la cédula del tomador (hasta 9 dígitos) en el paso del tomador.');
  if (x.direccion !== undefined && !x.direccion.trim()) f.push(FALTA_DIRECCION);
  if (x.contacto) f.push(...faltantesContacto(x.contacto));
  if (x.otraMoneda?.length) {
    const n = x.otraMoneda;
    const lista = n.length > 5 ? `${n.slice(0, 5).join(', ')} y ${n.length - 5} más` : n.join(', ');
    f.push(`Quita las coberturas en otra moneda (${lista}): una póliza va en una sola moneda, la de la básica.`);
  }
  if (!x.cplan.trim()) f.push('Elige el plan contenedor.');
  if (pideUnidad(x.cramo) && !(Number(x.apartamento) > 0)) f.push(`En el ramo ${x.cramo} indica el número de apartamento o unidad.`);
  return f;
}

/**
 * Body de POST v1/riesgos-generales/emision en modo combo: las coberturas y sumas del combo con la tarifa de cada una
 * (la misma que mostró la cotización); `cplan` es el plan contenedor. La prima la recalcula nest-api.
 */
export function armarEmisionCombo(x: DatosEmisionCoberturas & { catalogo: CoberturaRamo[] }) {
  const tarifa = new Map(x.catalogo.map((c) => [c.ccober, c.ctarifa]));
  return {
    ...armarEmisionCoberturas(x),
    modo: 'combo' as const,
    coberturas: x.cot.coberturas.map((c) => ({ ccober: c.ccober, ...(tarifa.get(c.ccober) ? { ctarifa: tarifa.get(c.ccober) } : {}), suma: c.suma })),
  };
}

/**
 * Combo con primas de Técnico: body en `modo: cotizador` con la suma y la prima de cada cobertura (las de tarifa de
 * Sis2000 con la misma regla de la cotización) y la prima total = suma de las primas. nest-api valida y no recalcula.
 */
export function armarEmisionComboInformada(x: DatosEmisionCoberturas & {
  catalogo: CoberturaRamo[]; ncotizacion: string;
  /** Ramos 27/28/37 con la tarifa oficial: el cotizador de origen (la prima va en la básica). Si no, 'combo'. */
  cotizador?: 'rcg' | 'rcp' | 'rce';
}) {
  const tarifa = new Map(x.catalogo.map((c) => [c.ccober, c.ctarifa]));
  return {
    ...armarEmisionCoberturas(x),
    modo: 'cotizador' as const,
    cotizador: x.cotizador ?? ('combo' as const),
    ncotizacion: x.ncotizacion.trim().slice(0, 40),
    prima_total: redondear(x.cot.coberturas.reduce((s, c) => s + c.prima, 0)),
    coberturas: x.cot.coberturas.map((c) => ({
      ccober: c.ccober, ...(tarifa.get(c.ccober) ? { ctarifa: tarifa.get(c.ccober) } : {}), suma: c.suma, prima: c.prima,
    })),
  };
}
