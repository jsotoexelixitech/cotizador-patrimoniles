// Teléfono y dirección de las personas de la póliza (iTop R-102267). Módulo puro (sin React, zustand ni import.meta.env):
// lo usan la pantalla, el armado del body de emisión y el servidor.
//  - `direccion` de cada persona (tomador y asegurado) = SU dirección; `direccion_riesgo` = la ubicación del riesgo.
//  - Si la dirección de la persona está vacía (cotizaciones anteriores al cambio o campo sin llenar) se sigue usando la
//    ubicación del riesgo, como se hacía hasta ahora, para que esas cotizaciones se emitan igual.
//  - nest-api recorta la dirección de cada persona a 60 caracteres (Sis2000 xdireccion VARCHAR(60)).

/** Largo que guarda Sis2000 en la dirección de la persona (nest-api recorta a este tamaño). */
export const MAX_DIRECCION_PERSONA = 60;

/** Sis2000 rechaza direcciones de cliente de más de 100 caracteres (maclient_dir.xavecalle). */
export const MAX_DIRECCION_CLIENTE = 100;

/** Error del campo de dirección que pasa del tope. */
export const ERROR_DIRECCION_LARGA = `La dirección admite hasta ${MAX_DIRECCION_CLIENTE} caracteres.`;

/** true si la dirección de una persona pasa del tope (el maxLength no recorta lo autocompletado). */
export const direccionDemasiadoLarga = (t: string | undefined | null): boolean => String(t ?? '').length > MAX_DIRECCION_CLIENTE;

/** Contador visible del campo, p. ej. «87/100». */
export const contadorDireccion = (t: string | undefined | null): string => `${String(t ?? '').length}/${MAX_DIRECCION_CLIENTE}`;

/** Respaldo desde la ubicación del riesgo: espacios repetidos a uno, trim y corte al tope. */
export const direccionDesdeUbicacion = (t: string | undefined | null): string =>
  String(t ?? '').replace(/\s+/g, ' ').trim().slice(0, MAX_DIRECCION_CLIENTE).trim();

/** Texto de error del teléfono mal escrito. */
export const ERROR_TELEFONO = 'Indica un teléfono válido (ej. 0412 1234567).';

/** Solo se acepta lo que escribe una persona: dígitos con espacios, guiones, puntos, paréntesis o «+» al inicio; 10 a 15 dígitos. */
export function telefonoValido(t: string | undefined | null): boolean {
  const v = String(t ?? '').trim();
  return /^\+?[\d\s().-]+$/.test(v) && /^\d{10,15}$/.test(v.replace(/\D/g, ''));
}

/** Teléfono solo con dígitos, como lo espera nest-api. */
export const soloDigitos = (t: string | undefined | null): string => String(t ?? '').replace(/\D/g, '');

/** Dirección del tomador para la emisión: la suya; si está vacía, la ubicación del riesgo (compatibilidad). */
export function direccionTomadorDe(c: { direccion?: string; ubicacion: string }): string {
  return (c.direccion ?? '').trim() || direccionDesdeUbicacion(c.ubicacion);
}

// ── Obligatorios para pagar y emitir (legitimación de capitales) ─────────────────────────────────────────────────────
// Teléfono y dirección del tomador y, si es distinto, del asegurado: opcionales para cotizar, OBLIGATORIOS para pagar o
// emitir en todos los productos. Para emisiones nuevas ya no vale el respaldo de la ubicación del riesgo (los armadores
// de body lo conservan solo para que una cotización ya pagada pueda emitirse y no quede un pago sin póliza).

export interface ContactoPersona { telefono?: string; direccion?: string }
export interface ContactoEmision { tomador: ContactoPersona; asegurado?: ContactoPersona }

/** Lo que falta (vacío = listo). Sin asegurado distinto, el tomador es el asegurado y así se nombra en el mensaje. */
export function faltantesContacto(c: ContactoEmision): string[] {
  const f: string[] = [];
  const revisar = (p: ContactoPersona, rol: string) => {
    if (!telefonoValido(p.telefono)) f.push(`Indica el teléfono del ${rol} (ej. 0412 1234567): es obligatorio para pagar o emitir.`);
    if (!String(p.direccion ?? '').trim()) f.push(`Indica la dirección del ${rol}: es obligatoria para pagar o emitir.`);
    else if (direccionDemasiadoLarga(p.direccion)) f.push(`${ERROR_DIRECCION_LARGA} Corrige la dirección del ${rol}.`);
  };
  revisar(c.tomador, c.asegurado ? 'tomador' : 'asegurado');
  if (c.asegurado) revisar(c.asegurado, 'asegurado');
  return f;
}

/** Contacto de una cotización ya guardada (`DatosCotizacion`): solo lo guardado, sin respaldo. */
export function contactoDeDatos(d: { tomador: { telefono?: string; direccion?: string }; asegurado?: { telefono?: string; direccion?: string } }): ContactoEmision {
  return {
    tomador: { telefono: d.tomador.telefono, direccion: d.tomador.direccion },
    ...(d.asegurado ? { asegurado: { telefono: d.asegurado.telefono, direccion: d.asegurado.direccion } } : {}),
  };
}

type Obj = Record<string, unknown>;
const esObj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v);

/**
 * Copia de la cotización guardada con el teléfono y la dirección completados: en `tomador` / `asegurado`, en el estado
 * del cotizador (para poder reabrirla) y en cada body de emisión. La prima, las sumas y `direccion_riesgo` no cambian.
 * Con esto se guarda una cotización nueva ya completa (Nexus no edita la guardada).
 */
export function completarContactoDatos<T extends { tomador: Obj; asegurado?: Obj; emisiones?: unknown; estado?: unknown }>(d: T, c: ContactoEmision): T {
  const tel = (p: ContactoPersona | undefined) => String(p?.telefono ?? '').trim();
  const dir = (p: ContactoPersona | undefined) => String(p?.direccion ?? '').trim();
  const aseg = c.asegurado;
  const copia = JSON.parse(JSON.stringify(d)) as T;
  copia.tomador = { ...copia.tomador, telefono: tel(c.tomador), direccion: dir(c.tomador) };
  if (copia.asegurado && aseg) copia.asegurado = { ...copia.asegurado, telefono: tel(aseg), direccion: dir(aseg) };
  const estado = copia.estado;
  if (esObj(estado) && esObj(estado.comun)) {
    const comun = estado.comun;
    comun.telefono = tel(c.tomador);
    comun.direccion = dir(c.tomador);
    if (esObj(comun.otroAsegurado) && aseg) comun.otroAsegurado = { ...comun.otroAsegurado, telefono: tel(aseg), direccion: dir(aseg) };
  }
  const parchar = (b: unknown) => {
    if (!esObj(b)) return;
    if (esObj(b.tomador)) { b.tomador.telefono = soloDigitos(tel(c.tomador)); b.tomador.direccion = dir(c.tomador); }
    if (esObj(b.asegurado) && aseg) { b.asegurado.telefono = soloDigitos(tel(aseg)); b.asegurado.direccion = dir(aseg); }
  };
  if (esObj(copia.emisiones)) for (const v of Object.values(copia.emisiones)) (Array.isArray(v) ? v : [v]).forEach(parchar);
  return copia;
}
