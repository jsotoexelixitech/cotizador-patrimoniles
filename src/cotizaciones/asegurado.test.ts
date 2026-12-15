import { describe, expect, it } from 'vitest';
import { erroresAsegurado, mismoNumeroQueTomador } from './asegurado';

describe('asegurado distinto: validación del documento (iTop R-101155)', () => {
  const otro = (o: Record<string, unknown>) => ({ otroAsegurado: { activo: true, nombre: 'Jorge', apellido: 'Mariña', tipoDoc: 'V', documento: '12345678', ...o } });

  it('sin la casilla no hay errores', () => {
    expect(erroresAsegurado({ tipoDoc: 'J', documento: '' }, { otroAsegurado: { activo: false } })).toEqual({});
  });

  it('pide nombre, apellido (persona natural) y documento de hasta 9 dígitos', () => {
    expect(erroresAsegurado({ tipoDoc: 'J', documento: '123456789' }, otro({ nombre: ' ', apellido: '', documento: '' })))
      .toEqual({ asegNombre: expect.any(String), asegApellido: expect.any(String), asegDocumento: expect.stringContaining('hasta 9 dígitos') });
    expect(erroresAsegurado({ tipoDoc: 'J', documento: '123456789' }, otro({ tipoDoc: 'J', apellido: '', documento: '987654321' }))).toEqual({});
  });

  it('el mismo número que el tomador es error aunque cambie la letra o haya ceros a la izquierda (Sis2000 usa solo el número)', () => {
    expect(erroresAsegurado({ tipoDoc: 'V', documento: '12345678' }, otro({ tipoDoc: 'E' })).asegDocumento).toMatch(/mismo número/);
    expect(erroresAsegurado({ tipoDoc: 'J', documento: '012345678' }, otro({})).asegDocumento).toMatch(/mismo número/);
    expect(mismoNumeroQueTomador('', '12345678')).toBe(false);
    expect(mismoNumeroQueTomador('12345679', '12345678')).toBe(false);
  });
});
