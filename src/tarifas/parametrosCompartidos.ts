// Parámetros de tarifa compartidos por todos los usuarios: los guarda el área Técnica en el servidor del cotizador
// (servidor/parametros.ts) y los leen la pantalla y la validación de la prima. Módulo puro (navegador y servidor).
import { erroresTramos } from './descuentos';
import { PARAMETROS_RCG, tasaPromedio, type ParametrosRcg } from './rcg';
import { PARAMETROS_RC, tasaMedia, type ParametrosRc, type Rango } from './rcp-rce';

export interface Parametros { rcg: ParametrosRcg; rc: ParametrosRc }

/** Lo que responde GET {base}/config/parametros. version 0 = nadie ha guardado: tarifa oficial del código. */
export interface ParametrosVigentes extends Parametros {
  version: number;
  actualizado: string | null;
  actualizadoPor: string | null;
}

const clonar = <T,>(x: T): T => JSON.parse(JSON.stringify(x)) as T;
export const parametrosOficiales = (): Parametros => ({ rcg: clonar(PARAMETROS_RCG), rc: clonar(PARAMETROS_RC) });

/** Completa con los oficiales lo que falte (archivos exportados o guardados con una versión anterior del cotizador). */
export function completarParametros(j: { rcg?: Partial<ParametrosRcg>; rc?: Partial<ParametrosRc> } | null | undefined): Parametros {
  const o = parametrosOficiales();
  return {
    rcg: { ...o.rcg, ...(j?.rcg ?? {}) },
    rc: { ...o.rc, ...(j?.rc ?? {}), bs: { ...o.rc.bs, ...(j?.rc?.bs ?? {}) } },
  };
}

/** JSON con las claves ordenadas: el archivo del servidor y el borrador del navegador pueden traerlas en otro orden. */
const canonico = (v: unknown): string => JSON.stringify(v, (_, x: unknown) =>
  (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).filter(([, y]) => y !== false).sort(([a], [b]) => (a < b ? -1 : 1))) : x));

export const mismosParametros = (a: Parametros, b: Parametros): boolean => canonico([a.rcg, a.rc]) === canonico([b.rcg, b.rc]);

type Regla = (v: unknown, donde: string) => unknown;
const falla = (donde: string, que: string): never => { throw new Error(`${donde}: ${que}.`); };
const num: Regla = (v, d) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : falla(d, 'debe ser un número de 0 o más'));
const txt: Regla = (v, d) => (typeof v === 'string' && v.length <= 2000 ? v : falla(d, 'debe ser un texto'));
const lista = (r: Regla): Regla => (v, d) => (Array.isArray(v) && v.length <= 5000 ? v.map((x, i) => r(x, `${d} ${i + 1}`)) : falla(d, 'debe ser una lista'));
const objeto = (campos: Record<string, Regla>): Regla => (v, d) => {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return falla(d, 'falta');
  const o = v as Record<string, unknown>;
  return Object.fromEntries(Object.entries(campos).map(([k, r]) => [k, r(o[k], `${d} · ${k}`)]).filter(([, x]) => x !== undefined));
};
const rango: Regla = (v, d) => {
  if (!Array.isArray(v) || v.length !== 3) return falla(d, 'debe llevar nombre, tasa mínima y tasa máxima');
  return [txt(v[0], d), num(v[1], d), num(v[2], d)];
};
const mapaNumeros: Regla = (v, d) => {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return falla(d, 'falta');
  return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, num(x, `${d} · ${k}`)]));
};
const numeros = (...claves: string[]) => Object.fromEntries(claves.map((k) => [k, num]));
const tramos = lista(objeto(numeros('desde', 'pct')));

const REGLA_RCG = objeto({
  clases: lista(objeto({
    nombre: txt, etiqueta: txt, min: num, max: num, indoles: lista(txt),
    industria: (v, d) => (v === undefined || typeof v === 'boolean' ? v : falla(d, 'debe ser sí o no')),
  })),
  industrias: lista(txt), restringidas: lista(txt), palabrasRestringidas: lista(txt),
  ...numeros('limiteMin', 'limiteMax'), factoresOpciones: lista(num), ...numeros('primaMinimaDivisa', 'pctMinimoBs', 'pctSublimite'),
  sublimites: mapaNumeros, coberturasSinContrato: lista(txt), coberturasConContrato: lista(txt), condicionesOpcionales: lista(txt),
  condicionFija: txt, deducible: objeto(numeros('pct', 'pctMinSuma', 'minUSD', 'minEUR', 'minBs')), vigenciaDias: num, descuentos: tramos,
});
const REGLA_RC = objeto({
  clases: lista(rango), actividades: lista(rango), equivalencias: lista(objeto({ activity: num, classes: lista(num) })),
  opcionalesP: lista(rango), opcionalesE: lista(rango), ...numeros('primaMinima', 'salarioMinimo', 'ajusteMaximo', 'multiplicadorColectivo'),
  opcionesRcp: lista(objeto({ id: txt, ...numeros('medica', 'hernia', 'factor', 'topeIndividual', 'topeColectivo') })),
  opcionesRce: lista(objeto(numeros('negligencia', 'defensa', 'medica'))),
  diferenciacion: lista(num), factoresSumaDeseada: lista(num), descuentos: tramos,
  bs: objeto(numeros('pctPrimaRcp', 'pctRce', 'salariosLimite', 'maxTrabajadoresColectivo', 'limiteIndividual', 'limiteColectivo', 'limiteOpcional', 'pctOpcionalRestringido', 'multOpcionalColectivo')),
});

/**
 * Revisa unos parámetros antes de guardarlos para todos y devuelve solo los campos conocidos. Lanza un Error con el
 * motivo, en palabras: con un valor malo nadie podría cotizar.
 */
export function validarParametros(j: unknown): Parametros {
  const o = (j && typeof j === 'object' ? j : {}) as { rcg?: unknown; rc?: unknown };
  const p = { rcg: REGLA_RCG(o.rcg, 'RC General'), rc: REGLA_RC(o.rc, 'RC Patronal / Empresarial') } as Parametros;
  const { rcg, rc } = p;
  if (!rcg.clases.length || !rc.clases.length || !rc.actividades.length) throw new Error('Debe quedar al menos una clase de riesgo y una actividad.');
  const rangos: Rango[] = [...rcg.clases.map((c): Rango => [c.nombre, c.min, c.max]), ...rc.clases, ...rc.actividades, ...rc.opcionalesP, ...rc.opcionalesE];
  const malo = rangos.find((r) => r[1] > r[2] || r[2] > 100);
  if (malo) throw new Error(`«${malo[0]}»: la tasa mínima (${malo[1]} %) no puede superar la máxima (${malo[2]} %) ni pasar de 100 %.`);
  if (rcg.limiteMin >= rcg.limiteMax) throw new Error('RC General: la suma asegurada mínima debe ser menor que la máxima.');
  if (rcg.factoresOpciones.length !== 3 || rc.opcionesRcp.length !== 3 || rc.opcionesRce.length !== 3 || rc.diferenciacion.length !== 3 || rc.factoresSumaDeseada.length !== 3) {
    throw new Error('Deben quedar las tres opciones (I, II y III).');
  }
  if (rcg.vigenciaDias < 1) throw new Error('La vigencia de la cotización debe ser de al menos 1 día.');
  const e = [...erroresTramos(rcg.descuentos), ...erroresTramos(rc.descuentos)];
  if (e.length) throw new Error(`Descuentos: ${e.join(' ')}`);
  return p;
}

const NOMBRES_RCG: Partial<Record<keyof ParametrosRcg, string>> = {
  industrias: 'actividades que exigen clase de Industrias', restringidas: 'actividades restringidas', palabrasRestringidas: 'palabras restringidas',
  limiteMin: 'suma mínima', limiteMax: 'suma máxima', factoresOpciones: 'multiplicadores de opciones', primaMinimaDivisa: 'prima mínima',
  pctMinimoBs: 'prima mínima en Bs', pctSublimite: 'porcentaje de sublímites', sublimites: 'sublímites', coberturasSinContrato: 'coberturas sin contrato',
  coberturasConContrato: 'coberturas con contrato', condicionesOpcionales: 'condiciones opcionales', condicionFija: 'condición fija',
  deducible: 'deducible', vigenciaDias: 'vigencia de la cotización', descuentos: 'descuentos',
};
const NOMBRES_RC: Partial<Record<keyof ParametrosRc, string>> = {
  equivalencias: 'equivalencias de actividades', opcionalesP: 'opcionales patronal', opcionalesE: 'opcionales empresarial', primaMinima: 'prima mínima',
  salarioMinimo: 'salario mínimo', ajusteMaximo: 'ajuste máximo', multiplicadorColectivo: 'multiplicador colectivo', opcionesRcp: 'opciones patronal',
  opcionesRce: 'opciones empresarial', diferenciacion: 'diferencia entre opciones', factoresSumaDeseada: 'factores de suma deseada',
  descuentos: 'descuentos', bs: 'reglas en bolívares',
};

/** Lo demás que cambia (todo menos los rangos de tasa, que van en cambiosDeTasa), por su nombre en la pantalla. */
export function otrosCambios(antes: Parametros, ahora: Parametros): string[] {
  const distintos = <T extends object>(a: T, b: T, nombres: Partial<Record<keyof T, string>>, donde: string) =>
    (Object.keys(nombres) as (keyof T)[]).filter((k) => canonico(a[k]) !== canonico(b[k])).map((k) => `${donde}: ${nombres[k]}`);
  const indoles = canonico(antes.rcg.clases.map((c) => [c.nombre, c.indoles, !!c.industria])) !== canonico(ahora.rcg.clases.map((c) => [c.nombre, c.indoles, !!c.industria]));
  const quitadas = antes.rcg.clases.length > ahora.rcg.clases.length || antes.rc.clases.length > ahora.rc.clases.length || antes.rc.actividades.length > ahora.rc.actividades.length;
  return [
    ...distintos(antes.rcg, ahora.rcg, NOMBRES_RCG, 'RC General'), ...(indoles ? ['RC General: índoles de las clases'] : []),
    ...distintos(antes.rc, ahora.rc, NOMBRES_RC, 'RC Patronal / Empresarial'), ...(quitadas ? ['se quitan clases o actividades'] : []),
  ];
}

const pct = (n: number) => `${n.toLocaleString('es-VE', { maximumFractionDigits: 3 })} %`;

/**
 * Rangos de tasa que cambian, en palabras. Dice la tasa media porque es la que se propone al productor y la que se
 * le cotiza al cliente en la web (que no ve la tasa).
 */
export function cambiosDeTasa(antes: Parametros, ahora: Parametros): string[] {
  const out: string[] = [];
  const comparar = (a: Rango | undefined, b: Rango, media: number) => {
    if (a && a[0] === b[0] && a[1] === b[1] && a[2] === b[2]) return;
    out.push(`${b[0]}: ${a ? `${pct(a[1])} – ${pct(a[2])} → ` : ''}${pct(b[1])} – ${pct(b[2])} (tasa media ${pct(media)})`);
  };
  ahora.rcg.clases.forEach((c, i) => {
    const a = antes.rcg.clases[i];
    comparar(a && [a.nombre, a.min, a.max], [c.nombre, c.min, c.max], tasaPromedio(c));
  });
  ahora.rc.clases.forEach((r, i) => comparar(antes.rc.clases[i], r, tasaMedia(r)));
  ahora.rc.actividades.forEach((r, i) => comparar(antes.rc.actividades[i], r, tasaMedia(r)));
  return out;
}
