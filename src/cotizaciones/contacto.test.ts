import { describe, expect, it } from 'vitest';
import { faltantesEmisionCombo } from '../tarifas/combo';
import { faltantesEmisionRc } from '../tarifas/emision-rc';
import { contactoEmisionDe, erroresAsegurado } from './asegurado';
import { completarAsegurado, completarTomador } from './autocompletar';
import { completarContactoDatos, contactoDeDatos, contadorDireccion, direccionDemasiadoLarga, direccionDesdeUbicacion, direccionTomadorDe, ERROR_DIRECCION_LARGA, faltantesContacto, MAX_DIRECCION_CLIENTE, telefonoValido } from './contacto';

describe('teléfono y dirección (iTop R-102267)', () => {
  it('el teléfono admite los formatos habituales y rechaza lo que no es un número', () => {
    for (const t of ['0412 1234567', '0412-123.45.67', '(0212) 555-1234', '+58 412 1234567', '04121234567']) expect(telefonoValido(t), t).toBe(true);
    for (const t of ['', '   ', '12345', 'abc', '0412-ABC1234', '0412 123456789012345', '04121234567 ext 2']) expect(telefonoValido(t), t).toBe(false);
  });

  it('la dirección del tomador vacía cae en la ubicación del riesgo', () => {
    expect(direccionTomadorDe({ direccion: ' Av. Principal ', ubicacion: 'Galpón' })).toBe('Av. Principal');
    expect(direccionTomadorDe({ direccion: '', ubicacion: ' Galpón ' })).toBe('Galpón');
    expect(direccionTomadorDe({ ubicacion: 'Galpón' })).toBe('Galpón');
  });

  it('asegurado distinto: el teléfono es opcional pero, si se escribe, debe ser válido', () => {
    const otro = (o: Record<string, unknown>) => ({ otroAsegurado: { activo: true, nombre: 'Jorge', apellido: 'Mariña', tipoDoc: 'V', documento: '12345678', ...o } });
    expect(erroresAsegurado({ tipoDoc: 'J', documento: '987654321' }, otro({}))).toEqual({});
    expect(erroresAsegurado({ tipoDoc: 'J', documento: '987654321' }, otro({ telefono: '0414 7654321', direccion: 'Calle 5' }))).toEqual({});
    expect(erroresAsegurado({ tipoDoc: 'J', documento: '987654321' }, otro({ telefono: '123' })).asegTelefono).toMatch(/teléfono válido/);
  });
});

describe('autocompletar por RIF/cédula: qué se llena (iTop R-102267)', () => {
  const cliente = { tipo: 'V', nombre: 'JUAN', apellido: 'PÉREZ', telefono: '04141234567', direccion: 'AV PRINCIPAL', correo: 'juan@correo.com' };
  const vacioTomador = { asegurado: '', apellido: '', telefono: '', direccion: '', correo: '' };

  it('llena lo vacío del tomador', () => {
    expect(completarTomador(vacioTomador, cliente, false)).toEqual({ asegurado: 'JUAN PÉREZ', telefono: '04141234567', direccion: 'AV PRINCIPAL', correo: 'juan@correo.com' });
    // Planes: el apellido va en su propio campo.
    expect(completarTomador(vacioTomador, cliente, true)).toMatchObject({ asegurado: 'JUAN', apellido: 'PÉREZ' });
  });

  it('no pisa lo que la persona ya escribió', () => {
    const escrito = { asegurado: 'Mi nombre', apellido: 'Mío', telefono: '0412 1111111', direccion: 'Mi casa', correo: 'yo@x.com' };
    expect(completarTomador(escrito, cliente, true)).toEqual({});
    expect(completarTomador({ ...vacioTomador, correo: 'yo@x.com' }, cliente, false)).not.toHaveProperty('correo');
  });

  it('persona jurídica: razón social sin apellido; lo que no vino no se toca', () => {
    expect(completarTomador(vacioTomador, { tipo: 'J', nombre: 'INVERSIONES C.A.' }, true)).toEqual({ asegurado: 'INVERSIONES C.A.' });
  });

  it('asegurado distinto: nombre, apellido, teléfono y dirección, sin pisar', () => {
    const v = { nombre: '', apellido: '', telefono: '', direccion: '' };
    expect(completarAsegurado(v, cliente)).toEqual({ nombre: 'JUAN', apellido: 'PÉREZ', telefono: '04141234567', direccion: 'AV PRINCIPAL' });
    expect(completarAsegurado({ nombre: 'Otro', apellido: 'Otra', telefono: '0412 1', direccion: 'x' }, cliente)).toEqual({});
  });
});

describe('teléfono y dirección obligatorios para pagar y emitir (legitimación de capitales)', () => {
  const ok = { telefono: '0412 1234567', direccion: 'Av. Principal' };

  it('el tomador (que es también el asegurado) debe traer teléfono válido y dirección', () => {
    expect(faltantesContacto({ tomador: ok })).toEqual([]);
    expect(faltantesContacto({ tomador: {} })).toHaveLength(2);
    expect(faltantesContacto({ tomador: { telefono: 'abc', direccion: '  ' } })).toHaveLength(2);
    expect(faltantesContacto({ tomador: { telefono: '0412 1234567' } })[0]).toMatch(/dirección del asegurado/);
  });

  it('el respaldo de la ubicación del riesgo ya no cuenta como dirección de la persona', () => {
    // contactoEmisionDe solo mira la dirección de la persona; la ubicación del riesgo no entra.
    const comun = { telefono: '0412 1234567', direccion: '', ubicacion: 'Galpón 4' };
    expect(faltantesContacto(contactoEmisionDe(comun))).toEqual([expect.stringMatching(/dirección/)]);
  });

  it('con asegurado distinto se piden también los suyos y los mensajes distinguen tomador y asegurado', () => {
    const comun = { ...ok, otroAsegurado: { activo: true, nombre: 'Jorge', apellido: 'M', tipoDoc: 'V', documento: '12345678' } };
    const f = faltantesContacto(contactoEmisionDe(comun));
    expect(f).toHaveLength(2);
    expect(f.join(' ')).toMatch(/asegurado/);
    expect(f.join(' ')).not.toMatch(/tomador/);
    expect(faltantesContacto(contactoEmisionDe({ ...comun, telefono: '', direccion: '' })).join(' ')).toMatch(/tomador/);
    expect(faltantesContacto(contactoEmisionDe({ ...comun, otroAsegurado: { ...comun.otroAsegurado, telefono: '0414 7654321', direccion: 'Calle 5' } }))).toEqual([]);
  });

  it('en pantalla (vista cliente y planes) asegurado distinto sin teléfono ni dirección es error; cotizando es opcional', () => {
    const otro = { otroAsegurado: { activo: true, nombre: 'Jorge', apellido: 'Mariña', tipoDoc: 'V', documento: '12345678' } };
    expect(erroresAsegurado({ tipoDoc: 'J', documento: '987654321' }, otro, true)).toEqual({ asegTelefono: expect.any(String), asegDireccion: expect.any(String) });
    expect(erroresAsegurado({ tipoDoc: 'J', documento: '987654321' }, otro, false)).toEqual({});
  });

  it('faltantes de emisión (RCP/RCE/RCG y combo) incluyen el contacto cuando se les pasa', () => {
    const combo = { cramo: 28, cplan: 'P1', apartamento: '1', valida: true, documento: 'J-123456789', direccion: 'Galpón' };
    expect(faltantesEmisionCombo(combo)).toEqual([]); // sin el campo no se valida (compatibilidad)
    expect(faltantesEmisionCombo({ ...combo, contacto: { tomador: {} } })).toHaveLength(2);
    expect(faltantesEmisionCombo({ ...combo, contacto: { tomador: ok } })).toEqual([]);
    const rc = { emision: null, valida: true, documento: '123456789', cplan: 'P', apartamento: '1', direccion: 'Galpón' };
    expect(faltantesEmisionRc({ ...rc, contacto: { tomador: ok } }).join(' ')).not.toMatch(/teléfono|dirección del/);
    expect(faltantesEmisionRc({ ...rc, contacto: { tomador: ok, asegurado: {} } }).filter((m) => /del asegurado/.test(m))).toHaveLength(2);
  });
});

describe('completar el contacto de una cotización guardada', () => {
  const datos = {
    tomador: { nombre: 'Empresa', ubicacion: 'Galpón 4' },
    asegurado: { nombre: 'Jorge', rif: 'V-1' },
    estado: { comun: { telefono: '', otroAsegurado: { activo: true, nombre: 'Jorge' } } },
    emisiones: {
      I: { tomador: { direccion: 'Galpón 4', telefono: '' }, asegurado: { direccion: 'Galpón 4', telefono: '' }, direccion_riesgo: 'Galpón 4', prima_total: 10 },
      II: [{ tomador: { direccion: 'Galpón 4', telefono: '' }, direccion_riesgo: 'Galpón 4' }, { tomador: { direccion: 'Galpón 4', telefono: '' }, direccion_riesgo: 'Galpón 4' }],
    },
  };
  const c = { tomador: { telefono: '0412 1234567', direccion: 'Av. Principal' }, asegurado: { telefono: '(0414) 765-4321', direccion: 'Calle 5' } };

  it('pone teléfono y dirección en tomador, asegurado, estado y cada body; no toca direccion_riesgo ni la prima; no muta el original', () => {
    const r = completarContactoDatos(datos, c) as typeof datos & { emisiones: Record<string, unknown> };
    expect(r.tomador).toMatchObject({ telefono: '0412 1234567', direccion: 'Av. Principal', ubicacion: 'Galpón 4' });
    expect(r.asegurado).toMatchObject({ telefono: '(0414) 765-4321', direccion: 'Calle 5' });
    expect(r.estado.comun).toMatchObject({ telefono: '0412 1234567', direccion: 'Av. Principal', otroAsegurado: { telefono: '(0414) 765-4321', direccion: 'Calle 5' } });
    expect(r.emisiones.I).toMatchObject({ tomador: { telefono: '04121234567', direccion: 'Av. Principal' }, asegurado: { telefono: '04147654321', direccion: 'Calle 5' }, direccion_riesgo: 'Galpón 4', prima_total: 10 });
    for (const b of r.emisiones.II as { tomador: object; direccion_riesgo: string }[]) {
      expect(b.tomador).toMatchObject({ telefono: '04121234567', direccion: 'Av. Principal' });
      expect(b.direccion_riesgo).toBe('Galpón 4');
    }
    expect(datos.tomador).not.toHaveProperty('telefono');
    expect(faltantesContacto(contactoDeDatos(r))).toEqual([]);
    expect(faltantesContacto(contactoDeDatos(datos))).not.toEqual([]);
  });
});

describe('dirección: tope de 100 caracteres (Sis2000 maclient_dir)', () => {
  const larga = 'A'.repeat(130);
  it('el respaldo desde la ubicación normaliza espacios y corta a 100', () => {
    expect(MAX_DIRECCION_CLIENTE).toBe(100);
    expect(direccionDesdeUbicacion(larga)).toHaveLength(100);
    expect(direccionDesdeUbicacion('B'.repeat(60))).toBe('B'.repeat(60));
    expect(direccionDesdeUbicacion('  CALLE   LAS  INDUSTRIAS \n LOCAL 1 ')).toBe('CALLE LAS INDUSTRIAS LOCAL 1');
    expect(direccionTomadorDe({ direccion: '', ubicacion: larga })).toHaveLength(100);
  });
  it('detecta direcciones largas y cuenta caracteres', () => {
    expect(direccionDemasiadoLarga('x'.repeat(100))).toBe(false);
    expect(direccionDemasiadoLarga('x'.repeat(101))).toBe(true);
    expect(contadorDireccion('x'.repeat(87))).toBe('87/100');
  });
  it('el asegurado y el contacto con dirección larga no pasan la validación', () => {
    const otro = { otroAsegurado: { activo: true, nombre: 'Ana', apellido: 'Paz', tipoDoc: 'V', documento: '12345678', telefono: '0414 7654321', direccion: larga } };
    expect(erroresAsegurado({ tipoDoc: 'J', documento: '987654321' }, otro).asegDireccion).toBe(ERROR_DIRECCION_LARGA);
    expect(faltantesContacto({ tomador: { telefono: '0412 1234567', direccion: larga } })).toEqual([expect.stringContaining('hasta 100 caracteres')]);
  });
});
