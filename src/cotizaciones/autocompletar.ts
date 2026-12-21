// Autocompletar por RIF/cédula (iTop R-102267): qué campos se llenan con el cliente encontrado. Módulo puro.
// Reglas: solo se llena lo que está vacío (nunca se pisa lo que la persona ya escribió) y lo que no vino se deja como está.
import type { ClienteEncontrado } from '../api/clientes';

const vacio = (v: string | undefined | null) => !String(v ?? '').trim();

export interface DatosTomadorEditables { asegurado: string; apellido: string; telefono: string; direccion: string; correo: string }
export interface DatosAseguradoEditables { nombre: string; apellido: string; telefono: string; direccion: string }

const natural = (tipo: string) => ['V', 'E', 'P'].includes(tipo);

/**
 * Tomador. `apellidoAparte`: solo los planes piden el apellido en un campo propio; en los demás productos el nombre
 * y el apellido de la persona natural van juntos en «Nombre o razón social».
 */
export function completarTomador(actual: DatosTomadorEditables, c: ClienteEncontrado, apellidoAparte: boolean): Partial<DatosTomadorEditables> {
  const r: Partial<DatosTomadorEditables> = {};
  if (vacio(actual.asegurado) && c.nombre) {
    r.asegurado = natural(c.tipo) && !apellidoAparte ? [c.nombre, c.apellido].filter(Boolean).join(' ') : c.nombre;
  }
  if (apellidoAparte && natural(c.tipo) && vacio(actual.apellido) && c.apellido) r.apellido = c.apellido;
  if (vacio(actual.telefono) && c.telefono) r.telefono = c.telefono;
  if (vacio(actual.direccion) && c.direccion) r.direccion = c.direccion;
  if (vacio(actual.correo) && c.correo) r.correo = c.correo;
  return r;
}

/** Asegurado distinto del tomador: nombre (y apellido si es persona natural), teléfono y dirección; el correo no se pide. */
export function completarAsegurado(actual: DatosAseguradoEditables, c: ClienteEncontrado): Partial<DatosAseguradoEditables> {
  const r: Partial<DatosAseguradoEditables> = {};
  if (vacio(actual.nombre) && c.nombre) r.nombre = c.nombre;
  if (natural(c.tipo) && vacio(actual.apellido) && c.apellido) r.apellido = c.apellido;
  if (vacio(actual.telefono) && c.telefono) r.telefono = c.telefono;
  if (vacio(actual.direccion) && c.direccion) r.direccion = c.direccion;
  return r;
}
