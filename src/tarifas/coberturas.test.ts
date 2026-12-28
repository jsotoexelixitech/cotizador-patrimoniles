import { describe, expect, it } from 'vitest';
import { armarEmisionCoberturas, cotizarCoberturas, datosBienContrato, normalizarDatosBien, parsearTarifa } from './coberturas';

// Respuesta de GET v1/riesgos-generales/tarifa para el plan 38/2 (tasas de matarifa_d en QA, 29-oct-2026).
const cob = (ccober: string, xcobertura: string, msumaplan: number, pprima: number, extra = {}) =>
  ({ ccober, ctarifa: '1', xcobertura, msumaplan, pprima, msumamin: 0, msumamax: 0, obligatoria: ccober === '1', pcomision: 0, ...extra });
const tarifa = { status: true, data: { cramo: 38, cplan: '2', xplan: 'Plan II 100.000 Combinado Residencial', cmoneda: '$', coberturas: [
  cob('1', 'COMBINADO RESIDENCIAL (BÁSICA)', 140000, 0.5),
  cob('4', 'DAÑOS POR AGUA', 42000, 0.3),
  cob('5', 'ROBO, ASALTO Y ATRACO', 24000, 0.4, { msumamin: 1000, msumamax: 50000 }),
  cob('22', 'ROTURA DE VIDRIOS INTERNOS', 9800, 0),
] } };

describe('Cotización por coberturas (ramos 16 y 38)', () => {
  const plan = parsearTarifa(tarifa)!;

  it('sumas del plan por defecto y prima = suma × tasa / 100', () => {
    const c = cotizarCoberturas(plan, ['4', '5'], {});
    expect(c.coberturas.map((x) => [x.ccober, x.suma, x.prima])).toEqual([['1', 140000, 700], ['4', 42000, 126], ['5', 24000, 96]]);
    expect([c.suma_asegurada, c.prima_total, c.errores]).toEqual([140000, 922, {}]);
  });

  it('suma editada por cobertura y la básica siempre incluida', () => {
    const c = cotizarCoberturas(plan, ['5'], { '1': '70000', '5': '30000' });
    expect(c.coberturas.map((x) => [x.ccober, x.suma, x.prima])).toEqual([['1', 70000, 350], ['5', 30000, 120]]);
    expect(c.prima_total).toBe(470);
  });

  it('marca topes y coberturas sin tasa', () => {
    const c = cotizarCoberturas(plan, ['5', '22'], { '5': '60000' });
    expect(c.errores).toEqual({ '5': 'Máximo 50000.', '22': 'Sin tasa vigente en Sis2000.' });
  });

  it('body de riesgos-generales/emision: solo coberturas y sumas', () => {
    const cot = cotizarCoberturas(plan, ['4'], { '4': '20000' });
    const p = armarEmisionCoberturas({
      cramo: 38, cplan: '2', cot, tipoDoc: 'V', documento: '12.345.678', nombre: 'Juan', apellido: 'Pérez', correo: 'j@x.com',
      telefono: '0412-1234567', direccion: 'Caracas', bien: 'Apto 5-B', apartamento: 52, cproductor: 80080,
    });
    expect(p).toEqual({
      cramo: 38, cplan: '2', coberturas: [{ ccober: '1', suma: 140000 }, { ccober: '4', suma: 20000 }],
      tomador: { tipo_cedula: 'V', rif: '12345678', nombre: 'JUAN', apellido: 'PÉREZ', direccion: 'Caracas', telefono: '04121234567', correo: 'j@x.com' },
      bien: 'Apto 5-B', direccion_riesgo: 'Caracas', apartamento: 52, productor: 80080,
    });
  });
});

describe('dirección del tomador desde la ubicación del riesgo', () => {
  it('sin dirección propia se normaliza y se corta a 100; con dirección propia no se toca', () => {
    const cot = cotizarCoberturas(parsearTarifa(tarifa)!, ['4'], { '4': '20000' });
    const base = { cramo: 38, cplan: '2', cot, tipoDoc: 'V', documento: '1', nombre: 'A', apellido: 'B', correo: '', telefono: '', bien: 'B', cproductor: 80080 };
    expect(armarEmisionCoberturas({ ...base, direccion: ' ' + 'CCCCCC  '.repeat(30) }).tomador.direccion).toHaveLength(100);
    expect(armarEmisionCoberturas({ ...base, direccion: 'D'.repeat(130), direccionPersona: 'Mi casa' }).tomador.direccion).toBe('Mi casa');
  });
});

describe('datos del bien (descripción de la póliza)', () => {
  it('sin contrato no hay datos; con contrato van los que se cargaron, sin vacíos', () => {
    expect(datosBienContrato({ esContrato: false, numero: 'X', objeto: 'Y', coasegurado: 'Z', vigencia: 'Anual' })).toEqual([]);
    expect(datosBienContrato({ esContrato: true, numero: '12', objeto: '  ', coasegurado: '', vigencia: '' })).toEqual([{ etiqueta: 'N.º de contrato', valor: '12' }]);
  });
  it('recorta a los límites de nest-api (etiqueta 60, valor 190) y une espacios', () => {
    const [d] = normalizarDatosBien([{ etiqueta: 'E'.repeat(80), valor: 'a  b ' + 'x'.repeat(300) }]);
    expect(d.etiqueta).toHaveLength(60);
    expect(d.valor).toHaveLength(190);
    expect(d.valor.startsWith('a b x')).toBe(true);
  });
  it('el body lleva datos_bien solo si hay datos', () => {
    const base = { cramo: 28, cplan: 'P1', cot: { suma_asegurada: 1, prima_total: 1, coberturas: [], errores: {}, generales: [] }, tipoDoc: 'J', documento: '1', nombre: 'A', apellido: '', correo: '', telefono: '', direccion: 'Caracas', bien: 'B', cproductor: 80080 } as Parameters<typeof armarEmisionCoberturas>[0];
    expect(armarEmisionCoberturas(base)).not.toHaveProperty('datos_bien');
    expect(armarEmisionCoberturas({ ...base, datosBien: [{ etiqueta: 'N.º de contrato', valor: '12' }] }).datos_bien).toEqual([{ etiqueta: 'N.º de contrato', valor: '12' }]);
  });
});

describe('asegurado distinto del tomador (iTop R-101155)', () => {
  const base = { cramo: 28, cplan: 'P1', cot: { suma_asegurada: 1, prima_total: 1, coberturas: [], errores: {}, generales: [] }, tipoDoc: 'J', documento: '123456789', nombre: 'Empresa, C.A.', apellido: '', correo: 'a@b.com', telefono: '0412-1234567', direccion: 'Caracas', bien: 'B', cproductor: 80080 } as Parameters<typeof armarEmisionCoberturas>[0];

  it('sin asegurado el body no lo trae (nest-api usa el tomador)', () => {
    expect(armarEmisionCoberturas(base)).not.toHaveProperty('asegurado');
  });

  it('con asegurado lo manda aparte con el contacto del tomador', () => {
    const p = armarEmisionCoberturas({ ...base, asegurado: { tipoDoc: 'v', documento: '12.345.678', nombre: ' José ', apellido: 'Mariña' } });
    expect(p.tomador).toMatchObject({ tipo_cedula: 'J', rif: '123456789', nombre: 'EMPRESA, C.A.' });
    expect(p.asegurado).toEqual({ tipo_cedula: 'V', rif: '12345678', nombre: 'JOSÉ', apellido: 'MARIÑA', direccion: 'Caracas', telefono: '04121234567', correo: 'a@b.com' });
  });
});

describe('teléfono y dirección de cada persona (iTop R-102267)', () => {
  const base = { cramo: 28, cplan: 'P1', cot: { suma_asegurada: 1, prima_total: 1, coberturas: [], errores: {}, generales: [] }, tipoDoc: 'J', documento: '123456789', nombre: 'Empresa, C.A.', apellido: '', correo: 'a@b.com', telefono: '0412-1234567', direccion: 'Zona industrial, galpón 4', bien: 'B', cproductor: 80080 } as Parameters<typeof armarEmisionCoberturas>[0];

  it('el tomador lleva su dirección y direccion_riesgo la ubicación del riesgo', () => {
    const p = armarEmisionCoberturas({ ...base, direccionPersona: 'Av. Principal, oficina 3' });
    expect(p.tomador).toMatchObject({ direccion: 'Av. Principal, oficina 3', telefono: '04121234567' });
    expect(p.direccion_riesgo).toBe('Zona industrial, galpón 4');
  });

  it('cotización vieja (sin dirección propia): la dirección de la persona sigue siendo la ubicación del riesgo', () => {
    for (const direccionPersona of [undefined, '', '   ']) {
      const p = armarEmisionCoberturas({ ...base, direccionPersona });
      expect(p.tomador.direccion).toBe('Zona industrial, galpón 4');
      expect(p.direccion_riesgo).toBe('Zona industrial, galpón 4');
    }
  });

  it('asegurado distinto con su teléfono y su dirección', () => {
    const p = armarEmisionCoberturas({
      ...base, direccionPersona: 'Av. Principal, oficina 3',
      asegurado: { tipoDoc: 'V', documento: '12345678', nombre: 'José', apellido: 'Mariña', telefono: '(0414) 765.43.21', direccion: 'Calle 5, casa 2' },
    });
    expect(p.asegurado).toMatchObject({ direccion: 'Calle 5, casa 2', telefono: '04147654321', rif: '12345678' });
    expect(p.tomador).toMatchObject({ direccion: 'Av. Principal, oficina 3', telefono: '04121234567' });
    expect(p.direccion_riesgo).toBe('Zona industrial, galpón 4');
  });

  it('asegurado distinto sin esos campos (cotización vieja): usa la ubicación del riesgo y el teléfono del tomador, como antes', () => {
    const p = armarEmisionCoberturas({ ...base, direccionPersona: 'Av. Principal, oficina 3', asegurado: { tipoDoc: 'V', documento: '12345678', nombre: 'José', apellido: 'Mariña' } });
    expect(p.asegurado).toMatchObject({ direccion: 'Zona industrial, galpón 4', telefono: '04121234567' });
  });
});
