// Asegurado distinto del tomador (iTop R-101155). Por defecto el tomador es el asegurado; con la casilla «El asegurado
// es distinto del tomador» se piden su nombre o razón social y su cédula o RIF, que viajan en la cotización guardada,
// en el body de emisión (`asegurado` de POST v1/riesgos-generales/emision: Sis2000 guarda casegurado ≠ ctenedor) y en
// los PDF. Módulo puro (sin React, zustand ni import.meta.env): lo usa también el proxy del servidor.
// R-102267: también su teléfono y su dirección (opcionales); ver contacto.ts.
import { ERROR_DIRECCION_LARGA, ERROR_TELEFONO, direccionDemasiadoLarga, telefonoValido, type ContactoEmision } from './contacto';

export interface OtroAsegurado {
  activo: boolean;
  nombre: string;
  /** Solo persona natural (V / E / P). */
  apellido: string;
  tipoDoc: string;
  documento: string;
  /** Teléfono del asegurado (opcional; las cotizaciones anteriores a R-102267 no lo traen). */
  telefono: string;
  /** Dirección del asegurado, distinta de la ubicación del riesgo (opcional). */
  direccion: string;
}

export const OTRO_ASEGURADO_VACIO: OtroAsegurado = { activo: false, nombre: '', apellido: '', tipoDoc: 'V', documento: '', telefono: '', direccion: '' };

/** Asegurado distinto ya normalizado (tipo en una letra, documento solo dígitos). */
export interface AseguradoDistinto { nombre: string; apellido: string; tipoDoc: string; documento: string; telefono: string; direccion: string }

const TIPOS = ['V', 'E', 'J', 'G', 'P'];
const naturalDe = (tipoDoc: string) => ['V', 'E', 'P'].includes(tipoDoc);
const tipoDe = (v: unknown) => {
  const t = String(v ?? '').trim().toUpperCase().charAt(0);
  return TIPOS.includes(t) ? t : 'V';
};

/** Datos del asegurado guardados en el estado; las cotizaciones anteriores a R-101155 no traen el campo. */
export function otroAseguradoDe(comun: unknown): OtroAsegurado {
  const a = comun && typeof comun === 'object' ? (comun as { otroAsegurado?: Partial<OtroAsegurado> }).otroAsegurado : undefined;
  return { ...OTRO_ASEGURADO_VACIO, ...(a && typeof a === 'object' ? a : {}) };
}

/** El asegurado distinto si la casilla está marcada; undefined = el tomador es el asegurado. */
export function aseguradoDe(comun: unknown): AseguradoDistinto | undefined {
  const a = otroAseguradoDe(comun);
  if (!a.activo) return undefined;
  const tipoDoc = tipoDe(a.tipoDoc);
  return {
    nombre: String(a.nombre ?? '').trim(),
    apellido: naturalDe(tipoDoc) ? String(a.apellido ?? '').trim() : '',
    tipoDoc,
    documento: String(a.documento ?? '').replace(/\D/g, ''),
    telefono: String(a.telefono ?? '').trim(),
    direccion: String(a.direccion ?? '').trim(),
  };
}

export const nombreAsegurado = (a: AseguradoDistinto) => [a.nombre, a.apellido].filter(Boolean).join(' ');
export const rifAsegurado = (a: AseguradoDistinto) => (a.documento ? `${a.tipoDoc}-${a.documento}` : '');

/** Errores del asegurado distinto (claves del paso del tomador). Vacío si la casilla no está marcada. */
export function erroresAsegurado(tomador: { tipoDoc: string; documento: string }, comun: unknown, contactoObligatorio = false): Partial<Record<'asegNombre' | 'asegApellido' | 'asegDocumento' | 'asegTelefono' | 'asegDireccion', string>> {
  const a = aseguradoDe(comun);
  if (!a) return {};
  const e: Partial<Record<'asegNombre' | 'asegApellido' | 'asegDocumento' | 'asegTelefono' | 'asegDireccion', string>> = {};
  // Teléfono y dirección: opcionales para cotizar, obligatorios donde se paga o emite en esta pantalla (vista cliente, planes).
  if (a.telefono ? !telefonoValido(a.telefono) : contactoObligatorio) e.asegTelefono = ERROR_TELEFONO;
  if (contactoObligatorio && !a.direccion) e.asegDireccion = 'Indica la dirección del asegurado.';
  else if (direccionDemasiadoLarga(a.direccion)) e.asegDireccion = ERROR_DIRECCION_LARGA;
  if (!a.nombre) e.asegNombre = 'Indica el nombre o la razón social del asegurado.';
  if (naturalDe(a.tipoDoc) && !a.apellido) e.asegApellido = 'Indica el apellido del asegurado.';
  if (!a.documento || a.documento.length > 9) e.asegDocumento = 'Indica la cédula o el RIF del asegurado (hasta 9 dígitos).';
  else if (mismoNumeroQueTomador(tomador.documento, a.documento)) {
    e.asegDocumento = 'El asegurado tiene el mismo número de documento que el tomador: desmarca la casilla.';
  }
  return e;
}

/**
 * Sis2000 identifica al cliente solo por el número (maclient.cci_rif, sin la letra): con el mismo número que el tomador
 * (aunque cambie V/E/J/G/P o haya ceros a la izquierda) la póliza queda con un solo cliente y el asegurado se pierde.
 */
export function mismoNumeroQueTomador(tomadorDocumento: string, aseguradoDocumento: string): boolean {
  const t = tomadorDocumento.replace(/\D/g, '').replace(/^0+/, '');
  return !!t && t === aseguradoDocumento.replace(/\D/g, '').replace(/^0+/, '');
}

/** Teléfono y dirección que exige pagar o emitir (R-102267): los del tomador y, con asegurado distinto, también los suyos. */
export function contactoEmisionDe(comun: unknown): ContactoEmision {
  const c = (comun && typeof comun === 'object' ? comun : {}) as { telefono?: string; direccion?: string };
  const a = aseguradoDe(comun);
  return {
    tomador: { telefono: c.telefono, direccion: c.direccion },
    ...(a ? { asegurado: { telefono: a.telefono, direccion: a.direccion } } : {}),
  };
}
