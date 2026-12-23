// Datos del «Anexo de Emisión» (pdf/anexoEmision.ts) a partir de la cotización guardada: uno por póliza que se emite
// (RCG: una; RCP + RCE: dos). Los límites por persona de RCP/RCE se recalculan con el estado del cotizador; la prima y
// el límite por evento son los guardados de la opción (lo que se cobró).
import type { DatosAnexoEmision, RamoAnexo } from '../pdf/anexoEmision';
import { cotizarRc, NOMBRES, PARAMETROS_RC, type ParametrosRc } from '../tarifas/rcp-rce';
import type { DatosCotizacion, Opcion } from './snapshot';
import { mesesDeOpcion } from './polizas';
import { nombreFrecuencia, pagoDeOpcion } from './frecuencia';
import { EMISOR_CLIENTE, solicitudRc } from './solicitud';

const texto = (v: unknown) => String(v ?? '').trim();

/** Código del productor del body de emisión guardado (uno o un arreglo: RCP + RCE). */
function productorDe(d: DatosCotizacion, opcion: Opcion): string {
  const e = d.emisiones?.[opcion];
  const body = (Array.isArray(e) ? e[0] : e) as { productor?: unknown } | undefined;
  const p = body?.productor;
  return p != null && p !== '' ? String(p) : '';
}

export interface ExtraAnexo {
  /** Pólizas ya emitidas (por ramo) con su fecha de emisión: llenan número y vigencia. */
  polizas?: { cramo?: number; cnpoliza: string; emitidaEn?: string | Date }[];
  /** Productor cuando la cotización no guardó body de emisión. */
  cproductor?: number | string;
  parametrosRc?: ParametrosRc;
}

/** Ramo de Sis2000 de cada anexo: identifica la póliza en Nexus (RCP + RCE van en el mismo PDF). */
export const CRAMO_ANEXO: Record<RamoAnexo, number> = { rcg: 28, rcp: 27, rce: 37 };
const CRAMO = CRAMO_ANEXO;

/** Anexos de emisión de la opción elegida. [] si la cotización no es RCG / RCP / RCE o no tiene la opción. */
export function anexosDeCotizacion(d: DatosCotizacion, opcion: Opcion | null, x: ExtraAnexo = {}): DatosAnexoEmision[] {
  const alt = d.alternativas.find((a) => a.opcion === opcion) ?? (d.alternativas.length === 1 ? d.alternativas[0] : undefined);
  if (!alt) return [];
  const idx = d.alternativas.indexOf(alt);
  const e = d.estado;
  const contrato = e?.contrato;
  const conContrato = !!contrato?.esContrato;
  const comunes = {
    // Con asegurado distinto del tomador (iTop R-101155) el anexo lleva el asegurado.
    asegurado: d.asegurado?.nombre || d.tomador.nombre,
    indole: d.riesgo.indole,
    // Dirección de quien figura como asegurado (R-102267); sin ella, la ubicación del riesgo, como antes.
    direccion: (d.asegurado ? d.asegurado.direccion?.trim() : d.tomador.direccion?.trim()) || d.tomador.ubicacion,
    ubicacion: d.tomador.ubicacion,
    intermediario: texto(e?.comun?.intermediario),
    codigo: productorDe(d, alt.opcion) || texto(x.cproductor),
    coasegurado: texto(contrato?.coasegurado),
    numeroContrato: conContrato ? texto(contrato?.numero) : '',
    objeto: conContrato ? texto(contrato?.objeto) : '',
    moneda: d.moneda,
    notaIgtf: d.notaIgtf,
  };
  // Vigencia menor a un año fijada en la cotización: la que lleva el body de emisión de ese ramo.
  // Con frecuencia de pago (S, T, M) esos meses son el periodo que compra el pago: el anexo dice la frecuencia y la cuota.
  const pago = pagoDeOpcion(d, alt.opcion);
  const vigencia = (ramo: RamoAnexo, n: number) => {
    const meses = mesesDeOpcion(d, alt.opcion, CRAMO[ramo]);
    if (!meses) return {};
    return pago && pago.cuotas > 1 && pago.exacta ? { meses, frecuencia: nombreFrecuencia(pago.frecuencia), cuota: pago.porPoliza[n] } : { meses };
  };
  const emitida = (ramo: RamoAnexo, n: number) => {
    const lista = x.polizas ?? [];
    const p = lista.find((q) => q.cramo === CRAMO[ramo]) ?? (lista.every((q) => q.cramo == null) ? lista[n] : undefined);
    if (!p?.cnpoliza) return {};
    const f = p.emitidaEn ? new Date(p.emitidaEn) : new Date();
    return { cnpoliza: p.cnpoliza, emitidaEn: Number.isNaN(f.getTime()) ? new Date() : f };
  };

  if (d.producto === 'rcg') {
    return [{
      ramo: 'rcg', ...comunes, ...emitida('rcg', 0), ...vigencia('rcg', 0),
      limite: alt.limite, prima: alt.prima,
      coberturas: d.coberturas.filter((c) => !c.montos.length || (c.montos[idx] ?? 0) > 0).map((c) => c.nombre),
      deducible: d.deducible,
    }];
  }

  // RCP / RCE: un anexo por producto, en el orden de la cotización (patronal primero).
  let cot: ReturnType<typeof cotizarRc> | null = null;
  try {
    cot = e?.rc ? cotizarRc(solicitudRc(e, EMISOR_CLIENTE), x.parametrosRc ?? PARAMETROS_RC) : null;
  } catch {
    cot = null;
  }
  const ks: ('p' | 'e')[] = d.producto === 'rcp' ? ['p'] : d.producto === 'rce' ? ['e'] : ['p', 'e'];
  return ks.map((k, n) => {
    const ramo: RamoAnexo = k === 'p' ? 'rcp' : 'rce';
    const r = cot?.resultados.find((q) => q.k === k);
    const o = r?.opciones?.find((q) => q.id === alt.opcion);
    const limites = o ? o.limites : r?.limites ?? [];
    const guardado = d.coberturas.find((c) => c.nombre.startsWith(NOMBRES[k]))?.montos[idx];
    return {
      ramo, ...comunes, ...emitida(ramo, n), ...vigencia(ramo, n),
      limite: guardado ?? limites[2] ?? alt.limite,
      prima: alt.detalle?.find((q) => q.nombre === NOMBRES[k])?.prima ?? (ks.length === 1 ? alt.prima : (o?.prima ?? r?.prima ?? 0)),
      nomina: cot?.nomina,
      empleados: Number(e?.rc?.empleados) || undefined,
      limitePersona: limites[0],
      limiteVarias: limites[1],
    };
  });
}
