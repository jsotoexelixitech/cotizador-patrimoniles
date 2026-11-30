// Representante legal del tomador persona jurídica (RIF tipo J o G): lo exige La Mundial al emitir (legitimación de
// capitales) y va a la Solicitud de Seguro. No se pide al cotizar.
export interface RepresentanteLegal { nombre: string; cedula: string }

export const REPRESENTANTE_VACIO: RepresentanteLegal = { nombre: '', cedula: '' };

export const esJuridico = (tipoDoc: string | undefined | null) => /^[JG]/i.test((tipoDoc ?? '').trim());

/** Cédula venezolana (V) o extranjera (E) con 6 a 9 dígitos; acepta «V-12345678», «V12345678» o «e 1234567». */
const CEDULA_RE = /^([VE])[-\s]?(\d{6,9})$/i;

export const cedulaRepresentanteValida = (v: string) => CEDULA_RE.test(v.trim());

/** «V-12345678» a partir de lo escrito; si no tiene el formato, devuelve el texto recortado. */
export function normalizarCedulaRepresentante(v: string): string {
  const m = CEDULA_RE.exec(v.trim());
  return m ? `${m[1].toUpperCase()}-${m[2]}` : v.trim();
}

export interface ErroresRepresentante { nombre?: string; cedula?: string }

/** Errores del bloque «Representante legal»; objeto vacío = completo. */
export function erroresRepresentante(r: RepresentanteLegal): ErroresRepresentante {
  const e: ErroresRepresentante = {};
  const nombre = r.nombre.trim();
  if (nombre.split(/\s+/).filter(Boolean).length < 2 || nombre.length < 5) e.nombre = 'Indica el nombre y apellido del representante legal.';
  if (!cedulaRepresentanteValida(r.cedula)) e.cedula = 'Indica la cédula del representante legal (V o E y de 6 a 9 dígitos).';
  return e;
}

/** Textos para deshabilitar emitir / mandar a pagar; vacío si el tomador no es jurídico o el bloque está completo. */
export function faltantesRepresentante(tipoDoc: string, r: RepresentanteLegal): string[] {
  if (!esJuridico(tipoDoc)) return [];
  const e = erroresRepresentante(r);
  return [e.nombre, e.cedula].filter((x): x is string => !!x);
}
