// Beneficiario final (BF) del tomador persona jurídica (RIF tipo J). Módulo puro (sin React, zustand ni import.meta.env):
// lo usan la pantalla, el armado de los bodies de emisión y el servidor.
// Contrato (API-Beneficiario-Final): el objeto `beneficiario_final` va en la RAÍZ del body de POST riesgos-generales/emision.
//  - tipo_cedula V o E (persona natural) o J (otra empresa; G y C no se admiten), rif solo dígitos (máx. 11), nombre,
//    apellido si es V o E; opcionales: segundo nombre y apellido, fnac (AAAA-MM-DD, no futura), sexo, estado_civil.
//  - Cadena J-J-V: una J lleva dentro su propio `beneficiario_final`; hasta 3 niveles bajo el tomador.
//  - `reemplazar: true` solo en el nivel 1 y solo si la persona confirma que la empresa cambió de BF.
//  - Nunca se usan campos planos como rif_beneficiario: esos son del beneficiario preferencial (otro dato).
// nest-api valida de nuevo al emitir; aquí se valida antes de cobrar para que nadie pague y quede sin póliza.

export const BF_MAX_NIVELES = 3;
/** Fecha de nacimiento más antigua que se acepta de una persona natural; a la empresa (J) solo el límite de Sis2000. */
export const BF_FNAC_MINIMA = '1900-01-01';
const BF_FNAC_MINIMA_SIS = '1753-01-01';
const MAX_TEXTO = 120;

export interface BeneficiarioFinal {
  tipo_cedula: string;
  rif: string;
  nombre: string;
  apellido?: string;
  segundo_nombre?: string;
  segundo_apellido?: string;
  fnac?: string;
  sexo?: string;
  estado_civil?: string;
  reemplazar?: boolean;
  beneficiario_final?: BeneficiarioFinal;
}

export const BF_VACIO = (): BeneficiarioFinal => ({ tipo_cedula: 'V', rif: '', nombre: '', apellido: '' });

/** Respuesta de la consulta del servidor del cotizador (servidor/consultaBf.ts). */
export interface ConsultaBf {
  /** false = la exigencia no está activa en ese ambiente: no se pide el dato. */
  activo: boolean;
  /** true = la empresa ya tiene beneficiario final registrado en Sis2000. */
  tieneBf: boolean;
  /** Solo con la sesión de Sys2000: nombre del BF registrado (nunca su documento). */
  bfNombre?: string;
}

/** «¿Sigue siendo el mismo?»: mismo = no se envía bloque; cambio = se envía con reemplazar: true. */
export type DecisionBf = '' | 'mismo' | 'cambio';

const soloDigitos = (v: unknown) => String(v ?? '').replace(/\D/g, '');
const texto = (v: unknown) => (typeof v === 'string' || typeof v === 'number' ? String(v).replace(/\s+/g, ' ').trim().slice(0, MAX_TEXTO) : '');
const esObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/** Solo la J exige beneficiario final (G y C no entran). */
export const exigeBf = (tipoDoc: string | undefined | null): boolean => String(tipoDoc ?? '').trim().toUpperCase().charAt(0) === 'J';

/**
 * Copia limpia del BF: solo las claves del contrato, textos recortados, rif en dígitos, nombres en mayúsculas, la cadena
 * hasta 3 niveles y `reemplazar` solo en el nivel 1. undefined si viene vacío (no se envía bloque vacío).
 */
export function normalizarBf(raw: unknown, nivel = 1): BeneficiarioFinal | undefined {
  if (!esObj(raw)) return undefined;
  const tipo = texto(raw.tipo_cedula).toUpperCase().charAt(0);
  const rif = soloDigitos(raw.rif).slice(0, 11);
  const nombre = texto(raw.nombre).toUpperCase();
  const apellido = texto(raw.apellido).toUpperCase();
  if (!tipo && !rif && !nombre && !apellido) return undefined;
  const opc = (k: string, mayus = true) => { const t = texto(raw[k]); return t ? { [k]: mayus ? t.toUpperCase() : t } : {}; };
  const anidado = nivel < BF_MAX_NIVELES ? normalizarBf(raw.beneficiario_final, nivel + 1) : undefined;
  return {
    tipo_cedula: tipo, rif, nombre,
    ...(apellido ? { apellido } : {}),
    ...opc('segundo_nombre'), ...opc('segundo_apellido'), ...opc('fnac', false), ...opc('sexo'), ...opc('estado_civil'),
    ...(nivel === 1 && raw.reemplazar === true ? { reemplazar: true } : {}),
    ...(anidado ? { beneficiario_final: anidado } : {}),
  };
}

const NIVELES = ['', 'El beneficiario final', 'El beneficiario final de la segunda empresa', 'El beneficiario final de la tercera empresa'];

/**
 * Errores de la cadena (vacío = lista). `docsProhibidos`: documentos (dígitos) del tomador; ningún cliente puede repetirse
 * en la cadena ni ser el tomador. Una J siempre lleva dentro su propio BF (la cadena debe terminar en una persona natural).
 */
export function erroresBf(bf: BeneficiarioFinal | null | undefined, docsProhibidos: string[], hoyIso = new Date().toISOString().slice(0, 10)): string[] {
  const out: string[] = [];
  if (!bf) return ['Indica el beneficiario final de la empresa.'];
  const vistos = docsProhibidos.map(soloDigitos).filter(Boolean);
  let actual: BeneficiarioFinal | undefined = bf;
  for (let nivel = 1; actual; nivel++) {
    const q = NIVELES[Math.min(nivel, 3)];
    if (nivel > BF_MAX_NIVELES) { out.push('La cadena de beneficiarios finales supera el máximo de 3 niveles.'); break; }
    const tipo = String(actual.tipo_cedula ?? '').toUpperCase();
    const rif = soloDigitos(actual.rif);
    if (!['V', 'E', 'J'].includes(tipo)) out.push(`${q}: elige V, E o J.`);
    if (!rif || rif.length > 11) out.push(`${q}: indica la cédula o el RIF (solo dígitos, máximo 11).`);
    else if (vistos.includes(rif)) out.push(`${q} no puede ser el mismo cliente que el tomador ni repetirse en la cadena.`);
    else vistos.push(rif);
    if (!texto(actual.nombre)) out.push(`${q}: indica ${tipo === 'J' ? 'la razón social' : 'el primer nombre'}.`);
    if ((tipo === 'V' || tipo === 'E') && !texto(actual.apellido)) out.push(`${q}: indica el primer apellido.`);
    const f = texto(actual.fnac);
    if (f && (!/^\d{4}-\d{2}-\d{2}$/.test(f) || f > hoyIso)) out.push(`${q}: la fecha de nacimiento no es válida.`);
    // El campo de fecha acepta «85» como año 0085. Sis2000 no admite años tan antiguos y la emisión se caía al registrar
    // al beneficiario final («Validation failed for parameter 'fnac'. Out of range.»): se avisa aquí, antes de emitir o cobrar.
    else if (f && f < (tipo === 'J' ? BF_FNAC_MINIMA_SIS : BF_FNAC_MINIMA)) out.push(`${q}: revisa el año de la fecha de nacimiento (va con cuatro dígitos, por ejemplo 1985).`);
    if (tipo === 'J') {
      if (!actual.beneficiario_final) { out.push(`${q} es una empresa: indica también su beneficiario final (hasta llegar a una persona natural).`); break; }
      if (nivel >= BF_MAX_NIVELES) { out.push('La cadena de beneficiarios finales supera el máximo de 3 niveles.'); break; }
    }
    actual = actual.beneficiario_final;
  }
  return out;
}

export interface EstadoBf {
  /** ¿Hay que pedir el bloque? (J, exigencia activa y la empresa no lo tiene o dijo que cambió). */
  pedir: boolean;
  /** Mensajes de lo que falta (vacío = listo). */
  faltan: string[];
  /** BF a enviar: normalizado, con reemplazar si cambió; undefined si no se envía bloque. */
  enviar?: BeneficiarioFinal;
}

/**
 * Decide qué hay que pedir y qué enviar. `consulta` null = aún no se consultó (o falló): se pide el bloque por prudencia,
 * pero el servidor lo contrasta de nuevo antes de pagar.
 */
export function estadoBf(x: { tipoDoc: string; documento: string; bf?: BeneficiarioFinal | null; decision?: DecisionBf; consulta?: ConsultaBf | null }): EstadoBf {
  if (!exigeBf(x.tipoDoc) || x.consulta?.activo === false) return { pedir: false, faltan: [] };
  const tiene = !!x.consulta?.tieneBf;
  if (tiene && x.decision === 'mismo') return { pedir: false, faltan: [] };
  // La empresa ya tiene BF: sin sesión de Sys2000 no se ofrece cambiarlo (quedó el registrado).
  if (tiene && !x.decision && x.consulta?.bfNombre === undefined) return { pedir: false, faltan: [] };
  if (tiene && !x.decision) return { pedir: false, faltan: ['Confirma si el beneficiario final registrado sigue siendo el mismo.'] };
  const bf = normalizarBf(tiene && x.decision === 'cambio' ? { ...(x.bf ?? {}), reemplazar: true } : { ...(x.bf ?? {}), reemplazar: false });
  const faltan = erroresBf(bf, [x.documento]);
  return { pedir: true, faltan, ...(bf && !faltan.length ? { enviar: bf } : {}) };
}

// ── Cotización guardada ─────────────────────────────────────────────────────────────────────────────────────────────

type Obj = Record<string, unknown>;

/** BF guardado en una cotización (`datos.beneficiario_final`), normalizado. */
export const bfDeDatos = (d: unknown): BeneficiarioFinal | undefined => normalizarBf(esObj(d) ? d.beneficiario_final : undefined);

/** Pone el BF en la raíz de un body de emisión (copia). Sin BF, devuelve el body igual. */
export function conBfEnBody<T extends Obj>(body: T, bf: BeneficiarioFinal | undefined | null): T {
  const n = normalizarBf(bf);
  return n ? { ...body, beneficiario_final: n } : body;
}

/** Cada body de `datos.emisiones` (uno o un arreglo por opción) con el BF en la raíz. */
export function conBfEnEmisiones(emisiones: unknown, bf: BeneficiarioFinal | undefined | null): unknown {
  if (!esObj(emisiones)) return emisiones;
  const poner = (b: unknown) => (esObj(b) ? conBfEnBody(b, bf) : b);
  return Object.fromEntries(Object.entries(emisiones).map(([k, v]) => [k, Array.isArray(v) ? v.map(poner) : poner(v)]));
}

/**
 * Copia de la cotización guardada con el BF completado: en `datos.beneficiario_final`, en el estado del cotizador (para
 * poder reabrirla) y en la raíz de cada body de emisión. La prima y las sumas no cambian. Se guarda como cotización
 * nueva (Nexus no edita la guardada).
 */
export function completarBfDatos<T extends { emisiones?: unknown; estado?: unknown }>(d: T, bf: BeneficiarioFinal, decision: DecisionBf = ''): T {
  const n = normalizarBf(bf);
  const copia = JSON.parse(JSON.stringify(d)) as Obj;
  if (!n) return copia as T;
  copia.beneficiario_final = n;
  const estado = copia.estado;
  if (esObj(estado) && esObj(estado.comun)) { estado.comun.beneficiarioFinal = n; estado.comun.bfDecision = decision; }
  if (copia.emisiones !== undefined) copia.emisiones = conBfEnEmisiones(copia.emisiones, n);
  return copia as T;
}

/** Nombre completo para comparar el BF enviado con el registrado (sin tildes, mayúsculas, palabras sueltas). */
export const palabrasNombre = (bf: Pick<BeneficiarioFinal, 'nombre' | 'segundo_nombre' | 'apellido' | 'segundo_apellido'>): string[] =>
  [bf.nombre, bf.segundo_nombre, bf.apellido, bf.segundo_apellido].join(' ')
    .normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().split(/[^A-Z0-9Ñ]+/).filter(Boolean);

/** ¿El nombre registrado en Sis2000 es el del BF enviado? Basta que todas las palabras de uno estén en el otro. */
export function mismoNombreBf(registrado: string, bf: BeneficiarioFinal): boolean {
  const a = palabrasNombre({ nombre: registrado });
  const b = palabrasNombre(bf);
  if (!a.length || !b.length) return false;
  return a.every((p) => b.includes(p)) || b.every((p) => a.includes(p));
}

/**
 * Revisión del BF de una cotización guardada contra lo que dice Sis2000 (la hace el servidor antes de crear el cobro).
 * null = puede seguir; si no, el motivo en español. `consulta` null = no se pudo consultar.
 */
export function errorBfAntesDePagar(x: { tipoDoc: string; documento: string; bodies: unknown[]; bfDatos?: BeneficiarioFinal; consulta: ConsultaBf | null }): string | null {
  if (!exigeBf(x.tipoDoc)) return null;
  if (x.consulta?.activo === false) return null;
  const bfs = x.bodies.map((b) => (esObj(b) ? normalizarBf(b.beneficiario_final) : undefined));
  const conBf = bfs.filter((b): b is BeneficiarioFinal => !!b);
  if (x.consulta?.tieneBf) {
    for (const bf of conBf) {
      if (bf.reemplazar) continue;
      if (x.consulta.bfNombre && !mismoNombreBf(x.consulta.bfNombre, bf)) {
        return 'La empresa ya tiene registrado otro beneficiario final. Vuelve a la cotización y confirma si sigue siendo el mismo o si cambió.';
      }
    }
    return null;
  }
  if (!x.consulta) {
    // No se pudo consultar: solo se sigue si cada body ya trae un BF completo (si no, no se sabe si se exige).
    if (bfs.length && bfs.every((b) => b && !erroresBf(b, [x.documento]).length)) return null;
    return 'No se pudo verificar el beneficiario final de la empresa. Intenta de nuevo en unos minutos.';
  }
  if (!bfs.length || bfs.some((b) => !b)) return 'El tomador es una empresa (J) sin beneficiario final registrado: indica el beneficiario final antes de pagar o emitir.';
  for (const b of bfs) {
    const e = erroresBf(b, [x.documento]);
    if (e.length) return `Beneficiario final: ${e.join(' ')}`;
  }
  return null;
}

/**
 * BF que va en el body de emisión según lo capturado en el paso del tomador (`comun.beneficiarioFinal` y
 * `comun.bfDecision`): solo J; «mismo» = la empresa ya lo tiene y no se envía bloque; «cambió» = reemplazar: true.
 */
export function bfDeComun(c: { tipoDoc: string; beneficiarioFinal?: BeneficiarioFinal | null; bfDecision?: DecisionBf }): BeneficiarioFinal | undefined {
  if (!exigeBf(c.tipoDoc) || c.bfDecision === 'mismo') return undefined;
  return normalizarBf(c.beneficiarioFinal ? { ...c.beneficiarioFinal, reemplazar: c.bfDecision === 'cambio' } : undefined);
}
