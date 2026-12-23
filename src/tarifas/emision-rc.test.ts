import { describe, expect, it } from 'vitest';
import { cotizarRcg, PARAMETROS_RCG, type SolicitudRcg } from './rcg';
import { actividadesDeClase, cotizarRc, TARIFA, type SolicitudRc } from './rcp-rce';
import { armarEmisionInformada, coberturasRc, coberturasRcg, conPrimaMinima, faltantesEmisionRc, monedaSis2000 } from './emision-rc';
import { armarEmisionComboInformada, coberturasSinTarifa, conPrimaTecnica, cotizarCombo, parsearCoberturasRamo, primaTecnica } from './combo';
import { MAPEO_RCG, MAPEO_RCE, MAPEO_RCP } from './data/mapeo-sis2000';
import { COBERTURAS_BASICAS } from './rcp-rce';
import { normalizar } from './comun';

const rcg: SolicitudRcg = {
  sucursal: 'Caracas', usuario: 'Ana', correoUsuario: '', asegurado: 'Empresa C.A.', rif: 'J-1', correoDestinatario: 'a@b.com',
  intermediario: '', ubicacion: '', moneda: 'USD', clase: 1, indole: 'Farmacias', actividadEspecifica: 'Venta de medicinas',
  esContrato: false, numeroContrato: '', objetoObra: '', coasegurado: '', limite: 50000, tasa: 0.5, condiciones: [],
};

const persona = {
  cplan: 'PLANII', tipoDoc: 'J', documento: '12345678-9', nombre: 'Empresa', apellido: '', correo: 'a@b.com', telefono: '0412-1', direccion: 'Caracas',
  bien: 'Farmacias', apartamento: 1, cproductor: 80080,
};

describe('mapeo Sis2000', () => {
  it('cubre todas las coberturas del RCG (con y sin contrato) y las básicas de RCP/RCE', () => {
    const tiene = (mapeo: { concepto: string }[], n: string) => mapeo.some((m) => normalizar(m.concepto) === normalizar(n));
    for (const n of [...PARAMETROS_RCG.coberturasSinContrato, ...PARAMETROS_RCG.coberturasConContrato]) expect(tiene(MAPEO_RCG, n), n).toBe(true);
    for (const n of [...COBERTURAS_BASICAS, 'Gastos de entierro']) expect(tiene(MAPEO_RCP, n), n).toBe(true);
    for (const n of [...COBERTURAS_BASICAS, 'Secuelas o deformidades permanentes', ...TARIFA.e.options.map((o) => o[0])]) expect(tiene(MAPEO_RCE, n), n).toBe(true);
    for (const n of TARIFA.p.options.map((o) => o[0])) expect(tiene(MAPEO_RCP, n), n).toBe(true);
  });

  it('moneda del cotizador → moneda de Sis2000', () => {
    expect(['USD', 'EUR', 'Bs.', 'VES'].map(monedaSis2000)).toEqual(['USD', 'EUR', 'BS', 'BS']);
  });
});

describe('RCG → Sis2000 ramo 28', () => {
  const cot = cotizarRcg(rcg);

  it('opción II: básica con el límite y la prima; sublímites con prima mínima 0,01 descontada de la básica', () => {
    const e = coberturasRcg(cot, 'II', 'USD')!;
    expect(e.cramo).toBe(28);
    expect(e.sinMapeo).toEqual([]);
    expect(e.lineas[0]).toMatchObject({ ccober: '1', suma: 100000 });
    expect(e.lineas[0].prima).toBeCloseTo(500 - 0.01 * (e.lineas.length - 1), 2);
    expect(e.lineas.slice(1).every((l) => l.prima === 0.01 && l.suma > 0)).toBe(true);
    expect(e.lineas.find((l) => l.ccober === '25')?.suma).toBe(20000);
    expect(e.primaTotal).toBe(500);
  });

  it('en Bs. usa las coberturas BS; Vigilantes privados no tiene equivalente y bloquea', () => {
    const e = coberturasRcg(cotizarRcg({ ...rcg, moneda: 'Bs.' }), 'I', 'Bs.')!;
    expect(e.lineas[0].ccober).toBe('29');
    expect(e.sinMapeo).toEqual(['Responsabilidad Civil por Vigilantes Privados (sin cobertura en BS)']);
    expect(faltantesEmisionRc({ emision: e, valida: true, documento: '123456789', cplan: 'P', apartamento: '1' })[0]).toContain('Vigilantes Privados');
  });

  it('con el catálogo del ramo toma la ctarifa y rechaza un ccober que no esté', () => {
    const catalogo = parsearCoberturasRamo({ status: true, data: { coberturas: [{ ccober: '1', ctarifa: '7', xcobertura: 'BASICA', cmoneda: '$' }] } });
    const e = coberturasRcg(cot, 'I', 'USD', catalogo)!;
    expect(e.lineas).toEqual([expect.objectContaining({ ccober: '1', ctarifa: '7' })]);
    expect(e.sinMapeo[0]).toBe('Riesgo de Vecinos (la 2 no está en el ramo 28)');
  });

  it('body modo cotizador: prima por cobertura, prima total, origen y número', () => {
    const e = coberturasRcg(cot, 'II', 'USD')!;
    const body = armarEmisionInformada({ ...persona, emision: e, ncotizacion: 'RCG-2026-P000001' });
    expect(body).toMatchObject({ cramo: 28, cplan: 'PLANII', modo: 'cotizador', cotizador: 'rcg', ncotizacion: 'RCG-2026-P000001', prima_total: 500, apartamento: 1 });
    expect(body.coberturas[0]).toMatchObject({ ccober: '1', suma: 100000 });
    expect(body.coberturas.slice(1).every((c) => c.prima === 0.01)).toBe(true);
    expect(body.coberturas.reduce((s, c) => s + c.prima, 0)).toBeCloseTo(body.prima_total, 2);
    expect(body.tomador.rif).toBe('123456789');
  });

  it('faltantes: RIF de hasta 9 dígitos, plan, unidad en 28 y prima > 0', () => {
    const e = coberturasRcg(cot, 'I', 'USD')!;
    expect(faltantesEmisionRc({ emision: e, valida: true, documento: '12345678-9', cplan: 'PLANI', apartamento: '1' })).toEqual([]);
    expect(faltantesEmisionRc({ emision: { ...e, primaTotal: 0, lineas: e.lineas.map((l) => ({ ...l, prima: 0 })) }, valida: true, documento: '1234567890', cplan: '', apartamento: '' })).toEqual([
      'La prima total es 0: no se emite una póliza sin prima.', 'Ninguna cobertura lleva prima.',
      'Indica el RIF o la cédula del tomador (hasta 9 dígitos) en el paso del tomador.', 'Elige el plan contenedor.',
      'En el ramo 28 indica el número de apartamento o unidad.',
    ]);
  });
});

describe('RCP / RCE → Sis2000 ramos 27 y 37', () => {
  const clase = 1;
  const actividad = actividadesDeClase(clase)[0];
  const producto = { tasa: null, ajuste: 0, opcion: 'II' as const, adicionales: [true, false, true], opcionalesVes: [] };
  const base: SolicitudRc = {
    modo: 'both', moneda: 'USD', tasaBcv: null, base: 'employee', monto: 12000, empleados: 10, clase, otraClase: false, actividad,
    indole: 'Oficina', asegurado: 'Empresa C.A.', rif: 'J-1', correo: '', direccion: 'Caracas', sucursal: 'Caracas',
    emisor: 'Ana', correoEmisor: 'a@b.com', intermediario: '', esContrato: false, numeroContrato: '', vigenciaContrato: 'Anual', objetoContrato: '',
    p: { ...producto, tasa: TARIFA.p.risks[clase][1] },
    e: { ...producto, tasa: TARIFA.e.risks[actividad][1] },
  };
  const cot = cotizarRc(base);

  it('RCP USD con médica: la básica lleva la prima menos la médica; la suma de primas = prima de la opción', () => {
    const r = cot.resultados.find((x) => x.k === 'p')!;
    const e = coberturasRc(r, 'USD');
    expect(e.cramo).toBe(27);
    expect(e.sinMapeo).toEqual([]);
    const medica = e.lineas.find((l) => l.ccober === '12')!;
    expect(medica.prima).toBe(300);
    expect(e.lineas[0]).toMatchObject({ ccober: '1', suma: r.limites[2] });
    expect(e.primaTotal).toBe(r.prima);
    expect(e.lineas.filter((l) => ['2', '3', '4', '5', '6', '7', '8'].includes(l.ccober)).every((l) => l.prima === 0.01 && l.suma === r.limites[0])).toBe(true);
  });

  it('RCP USD con hernia: línea 21 «HERNIAS» con su prima; si el ramo no la tiene, su prima va en la básica', () => {
    const conHernia = cotizarRc({ ...base, modo: 'p', p: { ...base.p, adicionales: [false, true] } });
    const e = coberturasRc(conHernia.resultados[0], 'USD');
    expect(e.sinMapeo).toEqual([]);
    expect(e.lineas.find((l) => /hernia/i.test(l.concepto))?.ccober).toBe('21');
    expect(e.primaTotal).toBe(conHernia.resultados[0].prima);
    // Catálogo sin la 21 (como producción hoy): no bloquea, la prima va en la básica.
    const sin21 = coberturasRc(conHernia.resultados[0], 'USD', [{ ccober: '1', ctarifa: '1' }, { ccober: '12', ctarifa: '1' }] as never);
    expect(sin21.lineas.some((l) => /hernia/i.test(l.concepto))).toBe(false);
    expect(sin21.primaTotal).toBe(conHernia.resultados[0].prima);
  });

  it('RCE USD con negligencia y gastos médicos: 9 y 11 con su prima', () => {
    const r = cot.resultados.find((x) => x.k === 'e')!;
    const e = coberturasRc(r, 'USD');
    expect(e.cramo).toBe(37);
    expect(e.sinMapeo).toEqual([]);
    expect(e.lineas.filter((l) => l.prima > 0.01).map((l) => l.ccober).sort()).toEqual(['1', '11', '9']);
    expect(e.lineas.every((l) => l.prima >= 0.01)).toBe(true);
    expect(e.primaTotal).toBe(r.prima);
  });

  it('RCE en EUR: solo la básica existe en EUR; lleva toda la prima y no bloquea', () => {
    const r = cotizarRc({ ...base, moneda: 'EUR' }).resultados.find((x) => x.k === 'e')!;
    const e = coberturasRc(r, 'EUR');
    expect(e.lineas.map((l) => l.ccober)).toEqual(['13']);
    expect(e.sinMapeo).toEqual([]);
    expect(e.primaTotal).toBe(r.prima);
  });
});

describe('combo: tarifa de Técnico', () => {
  const cob = (ccober: string, xcobertura: string, pprima: number) =>
    ({ ccober, ctarifa: '1', xcobertura, cmoneda: '$', obligatoria: ccober === '1', pprima, mprima: 0, msumamin: 0, msumamax: 0, pcomision: 10 });
  const catalogo = parsearCoberturasRamo({ status: true, data: { cramo: 28, coberturas: [cob('1', 'BÁSICA', 0), cob('4', 'INCENDIO', 0.1), cob('9', 'ROBO', 0)] } });

  it('prima de Técnico: la prima escrita manda; si no, suma × tasa / 100; inválida = NaN', () => {
    expect(primaTecnica({ tasa: '0.5' }, 10000)).toBe(50);
    expect(primaTecnica({ tasa: '0.5', prima: '80' }, 10000)).toBe(80);
    expect(primaTecnica({}, 10000)).toBeNull();
    expect(primaTecnica({ prima: '-1' }, 10000)).toBeNaN();
  });

  it('sin vista técnica nada cambia: la básica sin tarifa bloquea', () => {
    const cot = cotizarCombo(catalogo, { '1': '10000', '4': '1000' });
    expect(conPrimaTecnica(cot)).toBe(false);
    expect(coberturasSinTarifa(catalogo, cot)).toEqual(['BÁSICA']);
  });

  it('con tasa o prima de Técnico (> 0) la cobertura deja de bloquear; con 0 sigue bloqueando', () => {
    const cot = cotizarCombo(catalogo, { '1': '10000', '4': '1000', '9': '2000' }, { '1': { tasa: '0.8' }, '9': { prima: '0' } });
    expect(cot.coberturas.map((c) => [c.ccober, c.prima, !!c.tecnica])).toEqual([['1', 80, true], ['4', 1, false], ['9', 0, true]]);
    expect(coberturasSinTarifa(catalogo, cot)).toEqual(['ROBO']);
    expect(cotizarCombo(catalogo, { '1': '10000' }, { '1': { prima: 'x' } }).errores['1']).toBe('La tasa o la prima de Técnico no es válida.');
  });

  it('body del combo con prima de Técnico: modo cotizador con todas las primas', () => {
    const cot = cotizarCombo(catalogo, { '1': '10000', '4': '1000' }, { '1': { prima: '80' } });
    const body = armarEmisionComboInformada({ ...persona, cramo: 28, cot, catalogo, ncotizacion: 'COMBO-2026-P1' });
    expect(body).toMatchObject({ modo: 'cotizador', cotizador: 'combo', prima_total: 81, ncotizacion: 'COMBO-2026-P1' });
    expect(body.coberturas).toEqual([{ ccober: '1', ctarifa: '1', suma: 10000, prima: 80 }, { ccober: '4', ctarifa: '1', suma: 1000, prima: 1 }]);
  });
});

describe('prima mínima por cobertura (1-dic-2026: ninguna cobertura en 0 para Siniestros)', () => {
  const base = { cotizador: 'rcg' as const, cramo: 28, moneda: 'USD' as const, sinMapeo: [] };
  const linea = (ccober: string, prima: number) => ({ concepto: ccober, ccober, suma: 1000, prima });

  it('cada cobertura en 0 queda en 0,01 y la básica cede esos céntimos: la prima total no cambia', () => {
    const e = conPrimaMinima({ ...base, lineas: [linea('1', 100), linea('2', 0), linea('3', 0), linea('4', 25)], primaTotal: 125 });
    expect(e.lineas.map((l) => l.prima)).toEqual([99.98, 0.01, 0.01, 25]);
    expect(e.primaTotal).toBe(125);
  });

  it('si la básica no alcanza para ceder los céntimos, no toca nada', () => {
    const e = conPrimaMinima({ ...base, lineas: [linea('1', 0.01), linea('2', 0)], primaTotal: 0.01 });
    expect(e.lineas.map((l) => l.prima)).toEqual([0.01, 0]);
  });

  it('una sola línea no cambia', () => {
    const e = conPrimaMinima({ ...base, lineas: [linea('1', 50)], primaTotal: 50 });
    expect(e.lineas[0].prima).toBe(50);
  });
});

describe('prima mínima por cobertura con frecuencia de pago: ningún recibo lleva una cobertura en 0', () => {
  const base = { cotizador: 'rcg' as const, cramo: 28, moneda: 'USD' as const, sinMapeo: [] };
  const linea = (ccober: string, prima: number) => ({ concepto: ccober, ccober, suma: 1000, prima });
  /** Céntimos de la cobertura en cada recibo con la regla del SP: ROUND(prima / n, 2) y la última absorbe el ajuste. */
  const recibos = (prima: number, n: number): number[] => {
    const cts = Math.round(prima * 100);
    const regular = Math.floor((2 * cts + n) / (2 * n));
    return [...Array<number>(n - 1).fill(regular), cts - (n - 1) * regular];
  };

  it('sin el mínimo por recibo, 0,01 al año deja la cobertura en 0 en casi todos los recibos', () => {
    expect(recibos(0.01, 12)).toEqual([...Array<number>(11).fill(0), 1]);
    expect(recibos(0.01, 4)).toEqual([0, 0, 0, 1]);
    expect(recibos(0.01, 2)).toEqual([1, 0]);
  });

  it.each([[2, 0.02, 99.96], [4, 0.04, 99.92], [12, 0.12, 99.76]])(
    '%i cuotas: cada cobertura en 0 queda con 0,01 por recibo (%f al año) y la básica cede la diferencia', (n, minima, basica) => {
      const e = conPrimaMinima({ ...base, lineas: [linea('1', 100), linea('2', 0), linea('3', 0), linea('4', 25)], primaTotal: 125 }, n);
      expect(e.lineas.map((l) => l.prima)).toEqual([basica, minima, minima, 25]);
      expect(e.primaTotal).toBe(125);
      for (const l of e.lineas) expect(Math.min(...recibos(l.prima, n))).toBeGreaterThanOrEqual(1);
      expect(recibos(minima, n)).toEqual(Array<number>(n).fill(1));
    });

  it('anual (1 cuota, 0 o sin dato): la regla de siempre, 0,01 por cobertura', () => {
    const x = { ...base, lineas: [linea('1', 100), linea('2', 0), linea('3', 0), linea('4', 25)], primaTotal: 125 };
    for (const e of [conPrimaMinima(x), conPrimaMinima(x, 1), conPrimaMinima(x, 0)]) expect(e.lineas.map((l) => l.prima)).toEqual([99.98, 0.01, 0.01, 25]);
  });

  it('una prima propia de céntimos que dejaría un recibo en 0 o negativo pasa a cuotas iguales', () => {
    // 0,18 en 12 cuotas: ROUND(0,015; 2) = 0,02 once veces son 0,22, y la última quedaría en -0,04.
    expect(recibos(0.18, 12).at(-1)).toBe(-4);
    const e = conPrimaMinima({ ...base, lineas: [linea('1', 100), linea('2', 0.18), linea('3', 30)], primaTotal: 130.18 }, 12);
    expect(e.lineas.map((l) => l.prima)).toEqual([99.94, 0.24, 30]);
    expect(e.primaTotal).toBe(130.18);
  });

  it('si la básica no alcanza para el mínimo por recibo, queda la regla anual', () => {
    const e = conPrimaMinima({ ...base, lineas: [linea('1', 0.2), linea('2', 0), linea('3', 0)], primaTotal: 0.2 }, 12);
    expect(e.lineas.map((l) => l.prima)).toEqual([0.18, 0.01, 0.01]);
  });

  it('las líneas que ya pagan en todos los recibos no se tocan', () => {
    const x = { ...base, lineas: [linea('1', 100), linea('2', 25), linea('3', 0.13)], primaTotal: 125.13 };
    expect(conPrimaMinima(x, 12)).toBe(x);
  });

  it('cualquier prima de céntimos queda con 0,01 o más en cada recibo, nunca baja y la prima total no cambia', () => {
    for (const n of [2, 4, 12]) {
      for (let cts = 0; cts <= 300; cts += 1) {
        const total = (100000 + cts) / 100;
        const e = conPrimaMinima({ ...base, lineas: [linea('1', 1000), linea('2', cts / 100)], primaTotal: total }, n);
        expect(Math.round(e.lineas[1].prima * 100)).toBeGreaterThanOrEqual(cts);
        expect(Math.min(...recibos(e.lineas[1].prima, n), ...recibos(e.lineas[0].prima, n))).toBeGreaterThanOrEqual(1);
        expect(e.primaTotal).toBe(total);
      }
    }
  });

  it.each([2, 4, 12])('RCG, RCP y RCE en %i cuotas: todas las coberturas pagan en todos los recibos y la prima es la misma', (n) => {
    const cotRcg = cotizarRcg(rcg);
    for (const opcion of ['I', 'II', 'III'] as const) {
      const anual = coberturasRcg(cotRcg, opcion, 'USD')!;
      const e = coberturasRcg(cotRcg, opcion, 'USD', null, n)!;
      expect(e.primaTotal).toBe(anual.primaTotal);
      expect(e.lineas.map((l) => l.ccober)).toEqual(anual.lineas.map((l) => l.ccober));
      expect(anual.lineas.some((l) => l.prima === 0.01)).toBe(true);
      for (const l of e.lineas) expect(Math.min(...recibos(l.prima, n))).toBeGreaterThanOrEqual(1);
    }
    const clase = 1;
    const actividad = actividadesDeClase(clase)[0];
    const producto = { ajuste: 0, opcion: 'II' as const, adicionales: [true, false, true], opcionalesVes: [] };
    const rc: SolicitudRc = {
      modo: 'both', moneda: 'USD', tasaBcv: null, base: 'employee', monto: 12000, empleados: 10, clase, otraClase: false, actividad,
      indole: 'Oficina', asegurado: 'Empresa C.A.', rif: 'J-1', correo: '', direccion: 'Caracas', sucursal: 'Caracas',
      emisor: 'Ana', correoEmisor: 'a@b.com', intermediario: '', esContrato: false, numeroContrato: '', vigenciaContrato: 'Anual', objetoContrato: '',
      p: { ...producto, tasa: TARIFA.p.risks[clase][1] },
      e: { ...producto, tasa: TARIFA.e.risks[actividad][1] },
    };
    const resultados = cotizarRc(rc).resultados;
    expect(resultados.map((r) => r.k)).toEqual(['p', 'e']);
    for (const r of resultados) {
      const anual = coberturasRc(r, 'USD');
      expect(anual.lineas.some((l) => l.prima === 0.01)).toBe(true);
      const e = coberturasRc(r, 'USD', null, n);
      expect(e.primaTotal).toBe(anual.primaTotal);
      for (const l of e.lineas) expect(Math.min(...recibos(l.prima, n))).toBeGreaterThanOrEqual(1);
    }
  });
});

describe('asegurado distinto en la emisión con prima informada (iTop R-101155)', () => {
  const e = coberturasRcg(cotizarRcg(rcg), 'II', 'USD')!;

  it('el body informado lleva el asegurado aparte del tomador', () => {
    const body = armarEmisionInformada({ ...persona, emision: e, ncotizacion: 'RCG-2026-P000001', asegurado: { tipoDoc: 'V', documento: '12345678', nombre: 'Jorge Luis', apellido: 'Mariña González' } });
    expect(body.tomador.rif).toBe('123456789');
    expect(body.asegurado).toMatchObject({ tipo_cedula: 'V', rif: '12345678', nombre: 'JORGE LUIS', apellido: 'MARIÑA GONZÁLEZ' });
  });

  it('faltantes: el asegurado marcado necesita nombre y documento de hasta 9 dígitos', () => {
    const base = { emision: e, valida: true, documento: '123456789', cplan: 'PLANII', apartamento: '1' };
    expect(faltantesEmisionRc({ ...base, asegurado: { nombre: 'Jorge', documento: '12345678' } })).toEqual([]);
    expect(faltantesEmisionRc({ ...base, asegurado: { nombre: '', documento: '1234567890' } })).toEqual([
      'Indica el nombre y la cédula o el RIF del asegurado (hasta 9 dígitos) en el paso del tomador.',
    ]);
  });

  it('faltantes: el asegurado con el mismo número que el tomador (Sis2000 = un solo cliente) no se emite', () => {
    const base = { emision: e, valida: true, documento: '012345678', cplan: 'PLANII', apartamento: '1' };
    expect(faltantesEmisionRc({ ...base, asegurado: { nombre: 'Jorge', documento: '12345678' } })).toEqual([
      'El asegurado tiene el mismo número de documento que el tomador: desmarca la casilla en el paso del tomador.',
    ]);
  });
});
