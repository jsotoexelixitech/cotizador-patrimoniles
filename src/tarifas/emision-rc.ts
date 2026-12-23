// Emisión en Sis2000 de las cotizaciones RCG (ramo 28), RCP (27) y RCE (37) con la prima del propio cotizador.
// En Sis2000 esos ramos no tienen tarifa: la aplica Técnico. Se emite con POST v1/riesgos-generales/emision en
// `modo: cotizador` (nest-api valida, no recalcula). Las coberturas salen de data/mapeo-sis2000.ts.
import { normalizar, redondear } from './comun';
import { armarEmisionCoberturas, type DatosEmisionCoberturas } from './coberturas';
import type { CoberturaRamo } from './combo';
import { FALTA_DIRECCION, pideUnidad } from './combo';
import {
  BASICA_RCE, BASICA_RCG, BASICA_RCP, MAPEO_RCE, MAPEO_RCG, MAPEO_RCP, RAMOS_RC,
  type CotizadorRc, type MapeoCobertura, type MonedaSis2000,
} from './data/mapeo-sis2000';
import type { CotizacionRcg } from './rcg';
import { COBERTURAS_BASICAS, type ResultadoProducto } from './rcp-rce';
import { mismoNumeroQueTomador } from '../cotizaciones/asegurado';
import { faltantesContacto, type ContactoEmision } from '../cotizaciones/contacto';
import { cuotaRegularCentimos, frecuenciaDe, pagaEnTodasLasCuotas, type FrecuenciaPago } from '../cotizaciones/frecuencia';

/** Línea de la póliza: concepto del cotizador → ccober de Sis2000, con su suma y su prima. */
export interface LineaEmision { concepto: string; ccober: string; ctarifa?: string; suma: number; prima: number; ambigua?: string }

export interface CoberturasEmision {
  cotizador: CotizadorRc | 'combo';
  cramo: number;
  moneda: MonedaSis2000;
  lineas: LineaEmision[];
  /** Conceptos de la cotización sin cobertura de Sis2000 en esa moneda: con alguno no se puede emitir. */
  sinMapeo: string[];
  primaTotal: number;
}

/** USD / EUR / Bs. / VES del cotizador → moneda de las coberturas de Sis2000. */
export const monedaSis2000 = (m: string): MonedaSis2000 => {
  const t = m.trim().toUpperCase();
  return t === 'EUR' ? 'EUR' : t.startsWith('BS') || t === 'VES' ? 'BS' : 'USD';
};

const buscar = (mapeo: MapeoCobertura[], concepto: string) => mapeo.find((x) => normalizar(x.concepto) === normalizar(concepto));

/**
 * Arma las líneas con el mapeo. Con `catalogo` (GET coberturas del ramo) además exige que el ccober exista en Sis2000 y
 * toma su ctarifa. Un concepto sin ccober en la moneda o que no exista en el ramo va a `sinMapeo`.
 */
function armar(
  cotizador: CotizadorRc, moneda: MonedaSis2000, pedidas: { m: MapeoCobertura | undefined; concepto: string; suma: number; prima: number }[],
  catalogo?: CoberturaRamo[] | null,
): CoberturasEmision {
  const lineas: LineaEmision[] = [];
  const sinMapeo: string[] = [];
  for (const p of pedidas) {
    const ccober = p.m?.ccober[moneda];
    const enRamo = catalogo ? catalogo.find((c) => c.ccober === ccober) : undefined;
    if (!ccober) { sinMapeo.push(`${p.concepto} (sin cobertura en ${moneda})`); continue; }
    if (catalogo && !enRamo) { sinMapeo.push(`${p.concepto} (la ${ccober} no está en el ramo ${RAMOS_RC[cotizador]})`); continue; }
    lineas.push({
      concepto: p.concepto, ccober, suma: redondear(p.suma), prima: redondear(p.prima),
      ...(enRamo?.ctarifa ? { ctarifa: enRamo.ctarifa } : {}), ...(p.m?.ambigua ? { ambigua: p.m.ambigua } : {}),
    });
  }
  return { cotizador, cramo: RAMOS_RC[cotizador], moneda, lineas, sinMapeo, primaTotal: redondear(lineas.reduce((s, l) => s + l.prima, 0)) };
}

/** Prima mínima por cobertura: con prima 0 Siniestros no reconoce la cobertura en Sis2000 (pedido de La Mundial, 1-dic-2026). */
export const PRIMA_MINIMA_COBERTURA = 0.01;

const aCentimos = (v: number): number => Math.round(redondear(v) * 100);

/**
 * La misma regla con frecuencia de pago (S, T o M). Sis2000 guarda la prima de cada cobertura recibo por recibo
 * (adpoltar y adpolcob), y una cobertura de 0,01 al año queda en 0,00 en casi todos: 0,01 / 12 paga 0,00 once veces y
 * 0,01 la última. Cada línea que dejaría algún recibo sin su 0,01 se lleva a la prima que paga lo mismo en todas las
 * cuotas (0,01 por cuota: 0,02 semestral, 0,04 trimestral, 0,12 mensual) y la básica cede la diferencia: la prima total
 * no cambia. null = la básica no alcanza.
 */
function conPrimaMinimaPorCuota(e: CoberturasEmision, cuotas: number): CoberturasEmision | null {
  const [basica, ...resto] = e.lineas;
  const antes = resto.map((l) => aCentimos(l.prima));
  const despues = antes.map((cts) => (pagaEnTodasLasCuotas(cts, cuotas) ? cts : cuotas * Math.max(1, cuotaRegularCentimos(cts, cuotas))));
  const aporte = despues.reduce((s, cts, i) => s + cts - antes[i], 0);
  if (aporte === 0) return e;
  const basicaCts = aCentimos(basica.prima) - aporte;
  if (!pagaEnTodasLasCuotas(basicaCts, cuotas)) return null;
  const lineas = [
    { ...basica, prima: basicaCts / 100 },
    ...resto.map((l, i) => (despues[i] === antes[i] ? l : { ...l, prima: despues[i] / 100 })),
  ];
  return { ...e, lineas, primaTotal: redondear(lineas.reduce((s, l) => s + l.prima, 0)) };
}

/**
 * Ninguna cobertura sale con prima 0: cada línea con prima menor a 0,01 lleva 0,01 y esos céntimos se descuentan de la
 * cobertura básica (primera línea), así la prima total de la póliza no cambia. Si la básica no alcanza, se deja como está.
 * `cuotas`: las de la frecuencia de pago (1 = anual). Con más de una, el mínimo es 0,01 en cada recibo de la póliza; si
 * la básica no alcanza para eso, queda la regla anual.
 */
export function conPrimaMinima(e: CoberturasEmision, cuotas = 1): CoberturasEmision {
  if (e.lineas.length < 2) return e;
  const n = Math.max(1, Math.trunc(cuotas));
  const porCuota = n > 1 ? conPrimaMinimaPorCuota(e, n) : null;
  if (porCuota) return porCuota;
  const [basica, ...resto] = e.lineas;
  const faltan = resto.filter((l) => l.prima < PRIMA_MINIMA_COBERTURA);
  const aporte = redondear(faltan.reduce((s, l) => s + (PRIMA_MINIMA_COBERTURA - l.prima), 0));
  if (!(aporte > 0) || redondear(basica.prima - aporte) < PRIMA_MINIMA_COBERTURA) return e;
  const lineas = [
    { ...basica, prima: redondear(basica.prima - aporte) },
    ...resto.map((l) => (l.prima < PRIMA_MINIMA_COBERTURA ? { ...l, prima: PRIMA_MINIMA_COBERTURA } : l)),
  ];
  return { ...e, lineas, primaTotal: redondear(lineas.reduce((s, l) => s + l.prima, 0)) };
}

/**
 * RCG: la opción elegida. Básica = límite y toda la prima; cada cobertura incluida con su sublímite y prima mínima.
 * `cuotas`: las de la frecuencia de pago de la cotización (prima mínima en cada recibo); sin dato, anual.
 */
export function coberturasRcg(cot: CotizacionRcg, opcion: 'I' | 'II' | 'III', monedaRcg: string, catalogo?: CoberturaRamo[] | null, cuotas = 1): CoberturasEmision | null {
  const i = cot.alternativas.findIndex((a) => a.opcion === opcion);
  const alt = cot.alternativas[i];
  if (!alt) return null;
  return conPrimaMinima(armar('rcg', monedaSis2000(monedaRcg), [
    { m: BASICA_RCG, concepto: BASICA_RCG.concepto, suma: alt.limite, prima: alt.prima },
    ...cot.coberturas.map((c) => ({ m: buscar(MAPEO_RCG, c.nombre), concepto: c.nombre, suma: c.montos[i] ?? 0, prima: 0 })),
  ], catalogo), cuotas);
}

/**
 * RCP o RCE: básica = límite por evento / año con la prima de la opción (menos las adicionales con prima propia);
 * coberturas básicas con el límite por trabajador y prima 0; adicionales por empleado (USD/EUR) con su prima; en Bs.
 * las opcionales elegidas van con prima 0 porque la prima de Bs. no se reparte por línea.
 * `cuotas`: las de la frecuencia de pago de la cotización (prima mínima en cada recibo); sin dato, anual.
 */
export function coberturasRc(r: ResultadoProducto, monedaRc: string, catalogo?: CoberturaRamo[] | null, cuotas = 1): CoberturasEmision {
  const cotizador: CotizadorRc = r.k === 'p' ? 'rcp' : 'rce';
  const mapeo = r.k === 'p' ? MAPEO_RCP : MAPEO_RCE;
  const basica = r.k === 'p' ? BASICA_RCP : BASICA_RCE;
  const [porTrabajador, , porEvento] = r.limites;
  const fijas = [...COBERTURAS_BASICAS, r.k === 'p' ? 'Gastos de entierro' : 'Secuelas o deformidades permanentes'];
  const elegida = r.opciones?.find((o) => o.id === r.opcion);
  const adicionales = elegida
    ? elegida.detalleOpcionales.map((d) => ({ nombre: d.nombre, prima: d.prima }))
    : r.lineas.filter((l) => normalizar(l.nombre) !== normalizar('Cobertura básica')).map((l) => ({ nombre: l.nombre, prima: 0 }));
  // La prima la fija el cotizador: Sis2000 solo recibe las líneas. Una cobertura sin código de Sis2000 en esa moneda
  // (o fuera del ramo) no bloquea la emisión: si es adicional, su prima se suma a la básica (la prima total no cambia);
  // si es de las incluidas (prima 0), no se envía como línea propia.
  const moneda = monedaSis2000(monedaRc);
  const conCodigo = (nombre: string) => {
    const ccober = buscar(mapeo, nombre)?.ccober[moneda];
    return !!ccober && (!catalogo || catalogo.some((c) => c.ccober === ccober));
  };
  const adicionalesConCodigo = adicionales.filter((a) => conCodigo(a.nombre));
  const primaAdicionales = adicionalesConCodigo.reduce((s, a) => s + a.prima, 0);
  return conPrimaMinima(armar(cotizador, moneda, [
    { m: basica, concepto: basica.concepto, suma: porEvento, prima: r.prima - primaAdicionales },
    ...fijas.filter(conCodigo).map((nombre) => ({ m: buscar(mapeo, nombre), concepto: nombre, suma: porTrabajador, prima: 0 })),
    ...adicionalesConCodigo.map((a) => ({ m: buscar(mapeo, a.nombre), concepto: a.nombre, suma: porTrabajador, prima: a.prima })),
  ], catalogo), cuotas);
}

/** Lo que falta para emitir con prima informada (vacío = listo). */
export function faltantesEmisionRc(x: {
  emision: CoberturasEmision | null; valida: boolean; documento: string; cplan: string; apartamento: string;
  /** Ubicación del riesgo (direccion_riesgo): obligatoria en la emisión. */
  direccion?: string;
  /** Teléfono y dirección del tomador y del asegurado distinto (R-102267): obligatorios para emitir. Sin el campo no se valida (compatibilidad). */
  contacto?: ContactoEmision;
  /** Asegurado distinto del tomador (iTop R-101155), si se marcó la casilla. */
  asegurado?: { nombre: string; documento: string };
}): string[] {
  const f: string[] = [];
  if (!x.valida || !x.emision) f.push('Revisa la cotización: tiene errores o no hay opción elegida.');
  const e = x.emision;
  if (e?.sinMapeo.length) f.push(`Sin cobertura equivalente en Sis2000: ${e.sinMapeo.join('; ')}.`);
  if (e && !(e.primaTotal > 0)) f.push('La prima total es 0: no se emite una póliza sin prima.');
  if (e && !e.lineas.some((l) => l.prima > 0)) f.push('Ninguna cobertura lleva prima.');
  if (e?.lineas.some((l) => !(l.suma > 0))) f.push('Hay coberturas con suma 0.');
  const rif = x.documento.replace(/\D/g, '');
  if (!rif || rif.length > 9) f.push('Indica el RIF o la cédula del tomador (hasta 9 dígitos) en el paso del tomador.');
  if (x.asegurado) {
    const doc = x.asegurado.documento.replace(/\D/g, '');
    if (!x.asegurado.nombre.trim() || !doc || doc.length > 9) f.push('Indica el nombre y la cédula o el RIF del asegurado (hasta 9 dígitos) en el paso del tomador.');
    else if (mismoNumeroQueTomador(x.documento, doc)) f.push('El asegurado tiene el mismo número de documento que el tomador: desmarca la casilla en el paso del tomador.');
  }
  if (x.direccion !== undefined && !x.direccion.trim()) f.push(FALTA_DIRECCION);
  if (x.contacto) f.push(...faltantesContacto(x.contacto));
  if (!x.cplan.trim()) f.push('Elige el plan contenedor.');
  if (e && pideUnidad(e.cramo) && !(Number(x.apartamento) > 0)) f.push(`En el ramo ${e.cramo} indica el número de apartamento o unidad.`);
  return f;
}

/**
 * Body de POST v1/riesgos-generales/emision en `modo: cotizador`: cada cobertura con su suma y su prima, la prima total
 * (= suma de las primas) y la cotización de origen. nest-api valida y no recalcula.
 * `ifrecuencia` (S, T o M) va con `meses` (6, 3 o 1): la póliza sale por ese periodo y se paga su cuota; las primas
 * del body siguen siendo las anuales (Nexus, o bodyDePeriodo en la emisión directa, las lleva a la cuota). Anual no se
 * envía: el body queda igual que antes de la frecuencia de pago.
 */
export function armarEmisionInformada(
  x: Omit<DatosEmisionCoberturas, 'cot' | 'cramo'> & { emision: CoberturasEmision; ncotizacion: string; ifrecuencia?: FrecuenciaPago },
) {
  const { emision: e } = x;
  const ifrecuencia = frecuenciaDe(x.ifrecuencia);
  const cot = {
    suma_asegurada: Math.max(0, ...e.lineas.map((l) => l.suma)), prima_total: e.primaTotal,
    coberturas: e.lineas.map((l) => ({ ccober: l.ccober, nombre: l.concepto, tasa: 0, suma: l.suma, prima: l.prima })), errores: {}, generales: [],
  };
  return {
    ...armarEmisionCoberturas({ ...x, cramo: e.cramo, cot }),
    modo: 'cotizador' as const,
    cotizador: e.cotizador,
    ncotizacion: x.ncotizacion.trim().slice(0, 40),
    prima_total: e.primaTotal,
    coberturas: e.lineas.map((l) => ({ ccober: l.ccober, ...(l.ctarifa ? { ctarifa: l.ctarifa } : {}), suma: l.suma, prima: l.prima })),
    ...(ifrecuencia !== 'A' ? { ifrecuencia } : {}),
  };
}
