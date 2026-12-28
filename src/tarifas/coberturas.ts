// Cotización por coberturas de los ramos 16 (Combinado Empresarial) y 38 (Combinado Residencial) con la ruta
// propia de nest-api (v1/riesgos-generales): cada cobertura elegida lleva su suma y su prima es
// suma × tasa de matarifa_d / 100. Este cálculo es solo para mostrarlo al momento: nest-api lo repite en
// /cotizacion y /emision (no acepta primas del cliente).
import { redondear } from './comun';
import { direccionDesdeUbicacion } from '../cotizaciones/contacto';
import { campoProductorElegido } from '../sso/elegido';
import { exigeBf, normalizarBf, type BeneficiarioFinal } from '../cotizaciones/beneficiarioFinal';

export const RAMOS_COBERTURAS = [16, 38];

export interface CoberturaTarifa {
  ccober: string; ctarifa: string; nombre: string;
  /** Suma de la cobertura en el plan: valor por defecto. */
  msumaplan: number;
  /** Tasa vigente de matarifa_d (%). */
  pprima: number;
  /** Topes de matarifa_d; 0 = sin tope. */
  msumamin: number; msumamax: number;
  obligatoria: boolean;
  pcomision: number;
}
export interface PlanTarifa { cplan: string; xplan: string; cmoneda: string; coberturas: CoberturaTarifa[] }

export interface CoberturaCotizada {
  ccober: string; nombre: string; tasa: number; suma: number; prima: number;
  /** Combo: cobertura sin tarifa en Sis2000 cuya tasa o prima escribió Técnico (vista técnica). */
  tecnica?: boolean;
  /** Combo de los ramos 27/28/37: prima con la tarifa oficial del cotizador (la básica la lleva, las demás en 0). */
  oficial?: boolean;
}
export interface CotizacionCoberturas {
  suma_asegurada: number; prima_total: number; coberturas: CoberturaCotizada[];
  /** Errores por cobertura (ccober → mensaje) y generales. */
  errores: Record<string, string>; generales: string[];
}

type Obj = Record<string, unknown>;

/** GET v1/riesgos-generales/tarifa?cramo&cplan */
export function parsearTarifa(body: unknown): PlanTarifa | null {
  let d = body as Obj | undefined;
  for (let i = 0; i < 3 && d && !Array.isArray(d.coberturas) && d.data; i++) d = d.data as Obj;
  if (!d || !Array.isArray(d.coberturas)) return null;
  return {
    cplan: String(d.cplan ?? '').trim(),
    xplan: String(d.xplan ?? '').trim(),
    cmoneda: String(d.cmoneda ?? '$').trim(),
    coberturas: (d.coberturas as Obj[]).map((c) => ({
      ccober: String(c.ccober ?? '').trim(),
      ctarifa: String(c.ctarifa ?? '').trim(),
      nombre: String(c.xcobertura ?? '').trim(),
      msumaplan: Number(c.msumaplan ?? 0),
      pprima: Number(c.pprima ?? 0),
      msumamin: Number(c.msumamin ?? 0),
      msumamax: Number(c.msumamax ?? 0),
      obligatoria: c.obligatoria === true,
      pcomision: Number(c.pcomision ?? 0),
    })),
  };
}

/** Suma elegida de una cobertura: la escrita o, si no hay, la del plan. */
export const sumaDe = (c: CoberturaTarifa, sumas: Record<string, string>) =>
  sumas[c.ccober] === undefined || sumas[c.ccober] === '' ? c.msumaplan : Number(sumas[c.ccober]);

/** Coberturas marcadas: las obligatorias siempre; `elegidas` null = todas las del plan. */
export const marcadas = (plan: PlanTarifa, elegidas: string[] | null) =>
  plan.coberturas.filter((c) => c.obligatoria || elegidas === null || elegidas.includes(c.ccober));

/** Mismas reglas que nest-api (riesgos-generales.calculo.ts). */
export function cotizarCoberturas(plan: PlanTarifa, elegidas: string[] | null, sumas: Record<string, string>): CotizacionCoberturas {
  const errores: Record<string, string> = {};
  const coberturas = marcadas(plan, elegidas).map((c) => {
    const suma = redondear(sumaDe(c, sumas));
    if (!(suma > 0)) errores[c.ccober] = 'La suma debe ser mayor a 0.';
    else if (c.msumamin > 0 && suma < c.msumamin) errores[c.ccober] = `Mínimo ${c.msumamin}.`;
    else if (c.msumamax > 0 && suma > c.msumamax) errores[c.ccober] = `Máximo ${c.msumamax}.`;
    else if (!(c.pprima > 0)) errores[c.ccober] = 'Sin tasa vigente en Sis2000.';
    return { ccober: c.ccober, nombre: c.nombre, tasa: c.pprima, suma, prima: redondear((suma * c.pprima) / 100) };
  });
  const basica = coberturas.find((c) => c.ccober === '1');
  return {
    suma_asegurada: basica ? basica.suma : Math.max(0, ...coberturas.map((c) => c.suma)),
    prima_total: redondear(coberturas.reduce((s, c) => s + c.prima, 0)),
    coberturas,
    errores,
    generales: coberturas.length ? [] : ['Elige al menos una cobertura.'],
  };
}

export interface DatosEmisionCoberturas {
  cramo: number; cplan: string; cot: CotizacionCoberturas;
  tipoDoc: string; documento: string; nombre: string; apellido: string; correo: string;
  /** Teléfono del tomador. */
  telefono: string;
  /** Ubicación del riesgo (`direccion_riesgo`). Si el tomador no trae dirección propia, también es la suya (compatibilidad). */
  direccion: string;
  /** Dirección del tomador (`tomador.direccion`, iTop R-102267); vacía = se usa la ubicación del riesgo, como antes. */
  direccionPersona?: string;
  /** Bien o actividad asegurada (xdescrip1). */
  bien: string;
  /** Ramo 38: número de apartamento o unidad. */
  apartamento?: number;
  cproductor: number;
  /** Beneficiario final del tomador J (va en la raíz del body). Sin él (o si el tomador no es J) no se envía. */
  beneficiarioFinal?: BeneficiarioFinal | null;
  /** Datos libres para la descripción de la póliza (nest-api `datos_bien` → xdescrip3 y xdescrip4). */
  datosBien?: DatoBien[];
  /** Meses de vigencia de la póliza (nest-api `meses`: fhasta = fdesde + meses). Sin él, un año. */
  meses?: number;
  /**
   * Asegurado distinto del tomador (iTop R-101155). Sin él nest-api usa el tomador como asegurado. Con R-102267 trae su
   * propio teléfono y dirección; si faltan (cotizaciones anteriores) se usan los del tomador / la ubicación del riesgo,
   * como antes. El correo sigue siendo el del tomador.
   */
  asegurado?: { tipoDoc: string; documento: string; nombre: string; apellido: string; telefono?: string; direccion?: string };
}

/** Dato libre del bien: nest-api lo imprime como «etiqueta: valor» en xdescrip3 y xdescrip4 (250 caracteres cada uno). */
export interface DatoBien { etiqueta: string; valor: string }

/** Límites de DatoBienDto en nest-api. */
const MAX_ETIQUETA = 60;
const MAX_VALOR = 190;
const limpiar = (t: string) => String(t ?? '').replace(/\s+/g, ' ').trim();

/** Sin vacíos (nest-api los rechaza) y recortados a los límites del DTO. */
export function normalizarDatosBien(datos: DatoBien[] = []): DatoBien[] {
  return datos
    .map((d) => ({ etiqueta: limpiar(d.etiqueta).slice(0, MAX_ETIQUETA).trim(), valor: limpiar(d.valor).slice(0, MAX_VALOR).trim() }))
    .filter((d) => d.etiqueta && d.valor);
}

/** Contrato (fianza): número, obra, coasegurado y vigencia que se cargaron en el tomador van a la descripción de la póliza. */
export function datosBienContrato(k: { esContrato: boolean; numero: string; objeto: string; coasegurado: string; vigencia?: string }): DatoBien[] {
  if (!k.esContrato) return [];
  return normalizarDatosBien([
    { etiqueta: 'N.º de contrato', valor: k.numero },
    { etiqueta: 'Objeto de la obra', valor: k.objeto },
    { etiqueta: 'Coasegurado', valor: k.coasegurado },
    { etiqueta: 'Vigencia del contrato', valor: k.vigencia ?? '' },
  ]);
}

/** Body de POST v1/riesgos-generales/emision: solo coberturas y sumas; la prima la calcula nest-api. */
export function armarEmisionCoberturas(x: DatosEmisionCoberturas) {
  const datosBien = normalizarDatosBien(x.datosBien);
  const tipoDe = (t: string) => (['V', 'E', 'J', 'G', 'P'].includes(t.trim().toUpperCase().charAt(0)) ? t.trim().toUpperCase().charAt(0) : 'V');
  // direccion de cada persona = la suya; sin ella, la ubicación del riesgo. Teléfono: el suyo; sin él, el del tomador.
  const personaDe = (p: { tipoDoc: string; documento: string; nombre: string; apellido: string; telefono?: string; direccion?: string }) => ({
    tipo_cedula: tipoDe(p.tipoDoc),
    rif: p.documento.replace(/\D/g, ''),
    nombre: p.nombre.trim().toUpperCase(),
    apellido: p.apellido.trim().toUpperCase(),
    direccion: (p.direccion ?? '').trim() || direccionDesdeUbicacion(x.direccion),
    telefono: (p.telefono ?? '').replace(/\D/g, '') || x.telefono.replace(/\D/g, ''),
    correo: x.correo.trim(),
  });
  const persona = personaDe({ ...x, direccion: x.direccionPersona });
  const bf = normalizarBf(x.beneficiarioFinal);
  return {
    cramo: x.cramo,
    cplan: x.cplan,
    coberturas: x.cot.coberturas.map((c) => ({ ccober: c.ccober, suma: c.suma })),
    tomador: persona,
    ...(x.asegurado ? { asegurado: personaDe(x.asegurado) } : {}),
    bien: x.bien.trim().slice(0, 250),
    direccion_riesgo: x.direccion.trim(),
    ...(x.apartamento ? { apartamento: x.apartamento } : {}),
    productor: x.cproductor,
    // Solo un técnico elige intermediario: el servidor lo valida y, si no es técnico, lo descarta.
    ...campoProductorElegido(),
    ...(datosBien.length ? { datos_bien: datosBien } : {}),
    // Vigencia de la cotización menor a un año: nest-api emite con fhasta = fdesde + meses.
    ...(x.meses ? { meses: x.meses } : {}),
    ...(exigeBf(x.tipoDoc) && bf ? { beneficiario_final: bf } : {}),
  };
}
