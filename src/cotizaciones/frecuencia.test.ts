import { describe, expect, it } from 'vitest';
import { parsearCoberturasRamo } from '../tarifas/combo';
import { armarEmisionInformada, coberturasRc, coberturasRcg } from '../tarifas/emision-rc';
import { cotizarRcg, PARAMETROS_RCG, tasaPromedio } from '../tarifas/rcg';
import { actividadesDeClase, cotizarRc, opcionalesDe, PARAMETROS_RC, tasaMedia } from '../tarifas/rcp-rce';
import { completarContactoDatos } from './contacto';
import {
  cuotasDe, errorEcoCheckout, esFrecuencia, FRECUENCIAS_PAGO, frecuenciaDe, frecuenciaDeDatos, nombreFrecuencia, pagaEnTodasLasCuotas, pagoDeOpcion,
  primeraCuota, textoFrecuencia, textoFrecuenciaPdf, textoPeriodo, type FrecuenciaPago, AVISO_VIGENCIA_UN_PAGO, fechasVigencia, frecuenciaConVigencia,
  bodyDePeriodo, mesesDeFrecuencia, mesesDePoliza } from './frecuencia';
import { anexosDeCotizacion } from './anexoEmision';
import { mesesDeOpcion } from './polizas';
import { redondear } from '../tarifas/comun';
import { vigenciaDeEmision } from '../pdf/anexoEmision';
import { polizasDe } from './polizas';
import { datosCotizacionRc, datosCotizacionRcg, estadoParaReabrir, huellaCotizacion, type DatosCotizacion, type EstadoCotizador } from './snapshot';
import { EMISOR_CLIENTE, solicitudRc, solicitudRcg } from './solicitud';
import { verificarCotizacionCliente } from './verificarPrima';

// Estado completo del cotizador tal como lo deja la vista cliente (mismos datos que verificarPrima.test.ts).
const comun = {
  asegurado: 'Empresa C.A.', tipoDoc: 'J', documento: '123456789', correo: 'a@b.com', intermediario: '', ubicacion: 'Caracas, Chacao',
  sucursal: '', emisor: '', correoEmisor: '', apellido: '', telefono: '04121234567', apartamento: '',
};
const contrato = { esContrato: false, numero: '', objeto: '', coasegurado: '', vigencia: 'Anual' };
const productoForm = (k: 'p' | 'e', tasa: string) => ({
  tasa, ajuste: '0', opcion: 'II' as const, adicionales: k === 'p' ? [true, true] : [true, false, true],
  opcionalesVes: opcionalesDe(k).map((o) => ({ seleccionada: false, tasa: String(o[1]), limite: '650', grupo: '2000' })),
});
const claseRc = 0;
const actividad = actividadesDeClase(claseRc)[0];
const rc = {
  modo: 'both' as 'both' | 'p' | 'e', moneda: 'USD' as const, tasaBcv: '', base: 'total' as const, monto: '1000000', empleados: '10',
  claseSel: String(claseRc), claseRelacionada: '', actividad: String(actividad), indole: 'Oficina', sumaDeseada: '',
  p: productoForm('p', String(tasaMedia(PARAMETROS_RC.clases[claseRc]))),
  e: productoForm('e', String(tasaMedia(PARAMETROS_RC.actividades[actividad]))),
};
const rcg = {
  moneda: 'USD' as const, clase: 1, indole: 'Farmacias', actividadEspecifica: 'Venta de medicinas', limite: '50000',
  tasa: String(tasaPromedio(PARAMETROS_RCG.clases[1])), condiciones: [], opcion: 'II' as const,
};

type Producto = 'rcg' | 'rcp' | 'rce' | 'rc';
const PRODUCTOS: Producto[] = ['rcg', 'rcp', 'rce', 'rc'];
const FRECUENCIAS: FrecuenciaPago[] = ['A', 'S', 'T', 'M'];
const CUOTAS: Record<FrecuenciaPago, number> = { A: 1, S: 2, T: 4, M: 12 };

/** Estado del cotizador del producto; `frecuencia` undefined = cotización anterior a la frecuencia de pago. */
const estadoDe = (producto: Producto, frecuencia?: FrecuenciaPago, extra: Record<string, unknown> = {}): EstadoCotizador => ({
  producto: producto === 'rcg' ? 'rcg' : 'rc',
  comun: { ...comun, ...(frecuencia ? { frecuencia } : {}) },
  contrato: { ...contrato, ...extra },
  rcg,
  rc: { ...rc, modo: producto === 'rcp' ? 'p' : producto === 'rce' ? 'e' : 'both' },
}) as unknown as EstadoCotizador;

const plan = (cramo: number, cplan: string) => ({ cramo, xramo: 'X', cplan, xplan: cplan, cproducto: null, qcoberturas: 1, msumamax: 0, mprima: 0, cotizable: true });
const catalogoDe = (lineas: { ccober: string; concepto: string }[]) => parsearCoberturasRamo({
  status: true, data: { coberturas: lineas.map((l) => ({ ccober: l.ccober, ctarifa: '7', xcobertura: l.concepto, cmoneda: '$' })) },
});

/** La cotización que guarda el cotizador (la misma cuenta que hace el navegador), con el catálogo de Sis2000 completo. */
function datosDe(estado: EstadoCotizador): DatosCotizacion {
  if (estado.producto === 'rcg') {
    const cot = cotizarRcg(solicitudRcg(estado));
    return datosCotizacionRcg(estado, cot, {
      mesaTecnica: false, vigenciaDias: 15,
      emision: {
        catalogo: catalogoDe(coberturasRcg(cot, 'I', 'USD')!.lineas), contenedores: [{ cramo: 28, xramo: 'RCG', planes: [plan(28, 'RCGGEN')] }],
        planConfigurado: 'RCGGEN', cproductor: 80080, esPersonaNatural: false,
      },
    });
  }
  const cot = cotizarRc(solicitudRc(estado, EMISOR_CLIENTE));
  const cat = (k: 'p' | 'e') => {
    const r = cot.resultados.find((x) => x.k === k);
    return r ? catalogoDe(coberturasRc(r, 'USD').lineas) : null;
  };
  return datosCotizacionRc(estado, cot, {
    vigenciaDias: 15,
    emision: {
      catalogos: { 27: cat('p'), 37: cat('e') },
      contenedores: [{ cramo: 27, xramo: 'RCP', planes: [plan(27, 'RCPGEN')] }, { cramo: 37, xramo: 'RCE', planes: [plan(37, 'RCEGEN')] }],
      cproductor: 80080, esPersonaNatural: false,
    },
  });
}

type Body = { cramo: number; prima_total: number; ifrecuencia?: string; coberturas: { ccober: string; prima: number }[] };
const bodiesDe = (d: DatosCotizacion, opcion: string): Body[] => {
  const v = (d.emisiones as Record<string, unknown> | undefined)?.[opcion];
  return (Array.isArray(v) ? v : [v]).filter(Boolean) as Body[];
};
const viaJson = <T>(d: T): T => JSON.parse(JSON.stringify(d)) as T;
const cfg = { cproductor: 80080 };
const RAMOS: Record<Producto, number[]> = { rcg: [28], rcp: [27], rce: [37], rc: [27, 37] };

describe('frecuencia de pago: códigos y cuotas', () => {
  it('ofrece Anual, Semestral, Trimestral y Mensual, con las cuotas de Sis2000; Bimensual no existe', () => {
    expect(FRECUENCIAS_PAGO.map((f) => [f.valor, f.nombre, f.cuotas, f.meses])).toEqual([
      ['A', 'Anual', 1, 12], ['S', 'Semestral', 2, 6], ['T', 'Trimestral', 4, 3], ['M', 'Mensual', 12, 1],
    ]);
    expect(esFrecuencia('B')).toBe(false);
    expect(FRECUENCIAS_PAGO.some((f) => /bimens/i.test(f.nombre))).toBe(false);
  });

  it('sin dato o con un código desconocido es anual', () => {
    expect([undefined, null, '', 'B', 'm', 12, {}].map(frecuenciaDe)).toEqual(['A', 'A', 'A', 'A', 'A', 'A', 'A']);
    expect(FRECUENCIAS.map(frecuenciaDe)).toEqual(FRECUENCIAS);
    expect(FRECUENCIAS.map(cuotasDe)).toEqual([1, 2, 4, 12]);
    expect(nombreFrecuencia('T')).toBe('Trimestral');
    expect(nombreFrecuencia(undefined)).toBe('Anual');
  });

  it('textos de la frecuencia', () => {
    expect(textoFrecuencia({ frecuencia: 'A', cuotas: 1 })).toBe('Pago anual');
    expect(textoFrecuencia({ frecuencia: 'M', cuotas: 12 })).toBe('Pago mensual · vigencia 1 mes');
    expect(textoFrecuenciaPdf('A')).toBe('Anual');
    expect(textoFrecuenciaPdf('S')).toBe('Semestral (vigencia 6 meses)');
    expect(textoPeriodo(2)).toBe('la póliza cubre 6 meses');
    expect(textoPeriodo(12)).toBe('la póliza cubre 1 mes');
  });
});

describe('1.ª cuota: regla del SP de emisión (cada cobertura, prima / cuotas a dos decimales)', () => {
  it('redondea por cobertura, con la mitad hacia arriba: no es la prima total dividida', () => {
    const primas = [300.5, 99.5]; // prima anual 400
    expect(primeraCuota(primas, 1)).toBe(400);
    expect(primeraCuota(primas, 2)).toBe(200);
    expect(primeraCuota(primas, 4)).toBe(100.01); // 75,125 → 75,13 y 24,875 → 24,88
    expect(primeraCuota(primas, 12)).toBe(33.33); // 25,04 + 8,29
  });

  it('las coberturas con la prima mínima (0,01) se redondean cada una por su lado', () => {
    // Básica con casi toda la prima y cada cobertura incluida con 0,01 al año: en 12 cuotas no pagan nada hasta la última.
    // Por eso, con cuotas, el cotizador lleva esas coberturas a 0,01 por recibo (emision-rc.ts, conPrimaMinima).
    expect(primeraCuota([399.96, 0.01, 0.01, 0.01, 0.01], 12)).toBe(33.33);
    expect(pagaEnTodasLasCuotas(1, 12)).toBe(false);
    expect(pagaEnTodasLasCuotas(1, 2)).toBe(false);
    expect(pagaEnTodasLasCuotas(1, 1)).toBe(true);
    expect(pagaEnTodasLasCuotas(12, 12)).toBe(true);
    expect(pagaEnTodasLasCuotas(18, 12)).toBe(false); // 0,02 once veces pasan de 0,18: la última quedaría negativa
    // Semestral: 0,005 sube a 0,01 en cada cobertura mínima, así que la 1.ª cuota pasa de la mitad (la 2.ª absorbe el ajuste).
    expect(primeraCuota([399.96, 0.01, 0.01, 0.01, 0.01], 2)).toBe(200.02);
    expect(primeraCuota([0.06], 12)).toBe(0.01);
    expect(primeraCuota([0.05], 12)).toBe(0);
  });

  it('ignora primas inválidas y nunca divide entre menos de una cuota', () => {
    expect(primeraCuota([100, Number.NaN, -5, 0], 4)).toBe(25);
    expect(primeraCuota([100], 0)).toBe(100);
    expect(primeraCuota([], 12)).toBe(0);
  });
});

describe.each(PRODUCTOS)('cotización %s con frecuencia de pago', (producto) => {
  it.each(FRECUENCIAS)('frecuencia %s: cada body de emisión la lleva y la 1.ª cuota sale de sus coberturas', (frecuencia) => {
    const d = datosDe(estadoDe(producto, frecuencia));
    const anual = datosDe(estadoDe(producto, 'A'));
    const n = CUOTAS[frecuencia];
    expect(d.sinPagoEnLinea).toEqual([]);
    expect(d.alternativas.length).toBeGreaterThan(0);
    expect(frecuenciaDeDatos(d)).toBe(frecuencia);
    for (const a of d.alternativas) {
      const bodies = bodiesDe(d, a.opcion);
      expect(bodies.map((b) => b.cramo)).toEqual(RAMOS[producto]);
      // Anual: el body queda igual que antes de la frecuencia (sin el campo). Con cuotas: el código en cada póliza.
      for (const b of bodies) {
        if (frecuencia === 'A') expect('ifrecuencia' in b).toBe(false);
        else expect(b.ifrecuencia).toBe(frecuencia);
      }
      const pago = pagoDeOpcion(d, a.opcion)!;
      expect(pago).toMatchObject({ frecuencia, cuotas: n, primaAnual: a.prima, exacta: true });
      expect(pago.porPoliza).toHaveLength(bodies.length);
      if (frecuencia === 'A') {
        expect(pago.cuota).toBe(a.prima);
        expect(pago.porPoliza).toEqual(bodies.map((b) => b.prima_total));
        continue;
      }
      // La frecuencia no cambia la prima de la póliza, y ninguna cobertura queda en 0 en ningún recibo (Siniestros no la
      // reconocería): las de prima mínima llevan 0,01 por cuota.
      expect(bodies.map((b) => b.prima_total)).toEqual(bodiesDe(anual, a.opcion).map((b) => b.prima_total));
      for (const b of bodies) for (const c of b.coberturas) expect(pagaEnTodasLasCuotas(Math.round(c.prima * 100), n)).toBe(true);
      // Misma cuenta que nest-api y Nexus, en céntimos enteros, por cobertura.
      const esperadas = bodies.map((b) => b.coberturas.reduce((t, c) => t + Math.floor((2 * Math.round(c.prima * 100) + n) / (2 * n)), 0) / 100);
      expect(pago.porPoliza).toEqual(esperadas);
      expect(Math.round(pago.cuota * 100)).toBe(esperadas.reduce((t, x) => t + Math.round(x * 100), 0));
      // La cuota es una fracción de la prima anual: nunca la prima completa, y n cuotas dan la prima salvo redondeo por cobertura.
      expect(pago.cuota).toBeGreaterThan(0);
      expect(pago.cuota).toBeLessThan(a.prima);
      const coberturas = bodies.reduce((t, b) => t + b.coberturas.length, 0);
      expect(Math.abs(pago.cuota * n - a.prima)).toBeLessThanOrEqual(n * coberturas * 0.005 + 0.001);
    }
  });

  it.each(FRECUENCIAS)('frecuencia %s: el servidor acepta la cotización legítima', (frecuencia) => {
    expect(verificarCotizacionCliente(viaJson(datosDe(estadoDe(producto, frecuencia))), cfg)).toBeNull();
  });

  it('con contrato anual (12 meses) también lleva la frecuencia, con la vigencia de su periodo', () => {
    const d = datosDe(estadoDe(producto, 'T', { esContrato: true, numero: 'CT-1', objeto: 'Obra', coasegurado: 'Otra C.A.', vigencia: 'Anual' }));
    for (const a of d.alternativas) for (const b of bodiesDe(d, a.opcion)) { expect(b.ifrecuencia).toBe('T'); expect((b as { meses?: number }).meses).toBe(3); }
    expect(pagoDeOpcion(d, d.alternativas[0].opcion)).toMatchObject({ frecuencia: 'T', cuotas: 4 });
  });

  it('contrato de menos de 12 meses (RCP / RCE): vigencia del contrato y pago en una sola cuota; el RCG no tiene contrato corto', () => {
    const d = datosDe(estadoDe(producto, 'T', { esContrato: true, numero: 'CT-1', objeto: 'Obra', coasegurado: 'Otra C.A.', vigencia: 'Semestral' }));
    const pago = pagoDeOpcion(d, d.alternativas[0].opcion);
    if (producto === 'rcg') {
      for (const a of d.alternativas) for (const b of bodiesDe(d, a.opcion)) { expect(b.ifrecuencia).toBe('T'); expect((b as { meses?: number }).meses).toBe(3); }
      expect(pago).toMatchObject({ frecuencia: 'T', cuotas: 4 });
      return;
    }
    for (const a of d.alternativas) for (const b of bodiesDe(d, a.opcion)) { expect(b).not.toHaveProperty('ifrecuencia'); expect(b.meses).toBe(6); }
    expect(pago).toMatchObject({ frecuencia: 'A', cuotas: 1, cuota: d.alternativas[0].prima });
    expect(verificarCotizacionCliente(viaJson(d), cfg)).toBeNull();
    // Un body con cuotas y esa vigencia no pasa la verificación del servidor.
    const opcion = d.alternativas[0].opcion;
    const alterada = viaJson(d) as { emisiones: Record<string, unknown> };
    const v = alterada.emisiones[opcion];
    const conCuotas = (b: unknown) => ({ ...(b as object), ifrecuencia: 'T' });
    alterada.emisiones[opcion] = Array.isArray(v) ? v.map(conCuotas) : conCuotas(v);
    expect(verificarCotizacionCliente(alterada, cfg)).toMatch(/frecuencia de pago/);
  });
});

describe('la frecuencia que se emite es la cotizada', () => {
  it('una cotización anterior a la frecuencia (sin el dato) sigue siendo anual y su body no cambia', () => {
    const sin = datosDe(estadoDe('rcg'));
    const anual = datosDe(estadoDe('rcg', 'A'));
    expect(sin.emisiones).toEqual(anual.emisiones);
    expect(JSON.stringify(sin.emisiones)).not.toContain('ifrecuencia');
    expect(frecuenciaDeDatos(sin)).toBe('A');
    expect(pagoDeOpcion(sin, 'II')).toMatchObject({ frecuencia: 'A', cuotas: 1, cuota: sin.alternativas[1].prima, exacta: true });
  });

  it('armarEmisionInformada solo agrega ifrecuencia con cuotas', () => {
    const cot = cotizarRcg(solicitudRcg(estadoDe('rcg')));
    const base = {
      cplan: 'RCGGEN', emision: coberturasRcg(cot, 'I', 'USD')!, ncotizacion: 'COTIZACION', tipoDoc: 'J', documento: '123456789', nombre: 'Empresa C.A.',
      apellido: '', correo: 'a@b.com', telefono: '04121234567', direccion: 'Caracas', bien: 'Farmacia', cproductor: 80080,
    };
    expect('ifrecuencia' in armarEmisionInformada(base)).toBe(false);
    expect('ifrecuencia' in armarEmisionInformada({ ...base, ifrecuencia: 'A' })).toBe(false);
    expect(armarEmisionInformada({ ...base, ifrecuencia: 'M' })).toMatchObject({ modo: 'cotizador', ifrecuencia: 'M' });
  });

  it('el servidor rechaza un body con una frecuencia distinta de la cotizada', () => {
    const anual = viaJson(datosDe(estadoDe('rcg', 'A'))) as unknown as { emisiones: Record<string, Body> };
    anual.emisiones.II.ifrecuencia = 'M';
    expect(verificarCotizacionCliente(anual, cfg)).toContain('Opción II: la frecuencia de pago');

    const mensual = viaJson(datosDe(estadoDe('rc', 'M'))) as unknown as { emisiones: Record<string, Body[]> };
    delete mensual.emisiones.I[1].ifrecuencia;
    expect(verificarCotizacionCliente(mensual, cfg)).toContain('Opción I: la frecuencia de pago');

    const otra = viaJson(datosDe(estadoDe('rcp', 'S'))) as unknown as { emisiones: Record<string, Body> };
    otra.emisiones.III.ifrecuencia = 'T';
    expect(verificarCotizacionCliente(otra, cfg)).toContain('Opción III: la frecuencia de pago');
  });

  it('el servidor rechaza una frecuencia que no existe (bimensual), aunque el estado diga lo mismo', () => {
    const d = viaJson(datosDe(estadoDe('rcg', 'M'))) as unknown as { emisiones: Record<string, Body>; estado: { comun: Record<string, unknown> } };
    d.estado.comun.frecuencia = 'B';
    for (const b of Object.values(d.emisiones)) b.ifrecuencia = 'B';
    expect(verificarCotizacionCliente(d, cfg)).toContain('la frecuencia de pago');
  });

  it('la frecuencia cambia la huella (se guarda otra cotización); anual es lo mismo que no tenerla', () => {
    const prm = { rcg: PARAMETROS_RCG, rc: PARAMETROS_RC };
    const sin = huellaCotizacion(estadoDe('rcg'), prm);
    expect(huellaCotizacion(estadoDe('rcg', 'A'), prm)).toBe(sin);
    expect(sin).not.toContain('frecuencia');
    const huellas = FRECUENCIAS.map((f) => huellaCotizacion(estadoDe('rcg', f), prm));
    expect(new Set(huellas).size).toBe(4);
  });

  it('al reabrir la cotización conserva su frecuencia', () => {
    const d = viaJson(datosDe(estadoDe('rce', 'T')));
    expect(frecuenciaDe(estadoParaReabrir(d)?.comun.frecuencia)).toBe('T');
    expect(frecuenciaDe(estadoParaReabrir(viaJson(datosDe(estadoDe('rce'))))?.comun.frecuencia)).toBe('A');
  });

  it('completar el contacto de una cotización guardada no pierde la frecuencia de sus bodies', () => {
    const d = datosDe(estadoDe('rc', 'S'));
    const nueva = completarContactoDatos(d, { tomador: { telefono: '0212-5551234', direccion: 'Av. Principal' } });
    for (const a of nueva.alternativas) for (const b of bodiesDe(nueva, a.opcion)) expect(b.ifrecuencia).toBe('S');
    expect(pagoDeOpcion(nueva, 'I')).toEqual(pagoDeOpcion(d, 'I'));
  });
});

describe('pago de una opción sin body de emisión (no se paga en línea)', () => {
  it('toma la frecuencia del estado y da una cuota referencial por póliza', () => {
    const d = datosDe(estadoDe('rc', 'T'));
    const sinBodies = { ...d, emisiones: undefined };
    const a = d.alternativas[0];
    const pago = pagoDeOpcion(sinBodies, a.opcion)!;
    expect(pago).toMatchObject({ frecuencia: 'T', cuotas: 4, primaAnual: a.prima, exacta: false });
    expect(pago.porPoliza).toEqual(a.detalle!.map((x) => primeraCuota([x.prima], 4)));
    expect(pagoDeOpcion(sinBodies, 'IV')).toBeNull();
    expect(pagoDeOpcion(d, null)).toBeNull();
  });

  it('una cotización vieja sin estado ni bodies es anual', () => {
    expect(pagoDeOpcion({ alternativas: [{ opcion: 'I', prima: 250 }] }, 'I')).toEqual({ frecuencia: 'A', cuotas: 1, primaAnual: 250, cuota: 250, porPoliza: [250], exacta: false });
  });
});

describe('eco de Nexus al abrir el pago', () => {
  const mensual = pagoDeOpcion(datosDe(estadoDe('rcg', 'M')), 'I')!;
  const anual = pagoDeOpcion(datosDe(estadoDe('rcg', 'A')), 'I')!;

  it('anual: no hace falta eco (un Nexus anterior cobra la prima, como siempre)', () => {
    expect(errorEcoCheckout(anual, {})).toBeNull();
    expect(errorEcoCheckout(anual, { ifrecuencia: 'A' })).toBeNull();
    expect(errorEcoCheckout(anual, { ifrecuencia: 'M', cuotas: 12, cuota: 20 })).toContain('pago anual');
  });

  it('con cuotas: sin el eco no se abre el pago (un Nexus anterior cobraría la prima anual completa)', () => {
    expect(errorEcoCheckout(mensual, {})).toContain('no está disponible');
    expect(errorEcoCheckout(mensual, { ifrecuencia: 'T', cuotas: 4, cuota: mensual.cuota })).toContain('no está disponible');
    expect(errorEcoCheckout(mensual, { ifrecuencia: 'M', cuotas: 12 })).toContain('monto de la cuota');
    expect(errorEcoCheckout(mensual, { ifrecuencia: 'M', cuotas: 12, cuota: mensual.primaAnual })).toContain('monto de la cuota');
    expect(errorEcoCheckout(mensual, { ifrecuencia: 'M', cuotas: 12, cuota: mensual.cuota })).toBeNull();
  });
});

describe('pólizas emitidas con frecuencia de pago', () => {
  it('conservan la frecuencia, las cuotas y el monto de la 1.ª', () => {
    const p = polizasDe({ cnpoliza: '28-1-1', cnrecibo: '1', urlpoliza: '', ifrecuencia: 'M', cuotas: 12, cuota: 20.83 });
    expect(p).toEqual([{ cnpoliza: '28-1-1', cnrecibo: '1', urlpoliza: '', ifrecuencia: 'M', cuotas: 12, cuota: 20.83 }]);
    expect(polizasDe({ cnpoliza: '28-1-2', cnrecibo: '2', urlpoliza: '' })).toEqual([{ cnpoliza: '28-1-2', cnrecibo: '2', urlpoliza: '' }]);
  });
});

// CRITERIO DE ACEPTACIÓN (emisión del 23/12/2026): la vigencia de la póliza sale de la frecuencia de pago.
describe('vigencia según la frecuencia de pago · emisión del 23/12/2026', () => {
  const HOY = new Date('2026-12-23T15:30:00.000Z');
  const HASTA: Record<FrecuenciaPago, string> = { A: '23/12/2027', S: '23/06/2027', T: '23/03/2027', M: '23/01/2027' };
  const NOMBRE: Record<FrecuenciaPago, string> = { A: 'Anual', S: 'Semestral', T: 'Trimestral', M: 'Mensual' };
  const CONTRATOS: [string, Record<string, unknown>][] = [
    ['sin contrato', { esContrato: false }],
    ['con contrato anual', { esContrato: true, numero: 'CT-1', objeto: 'Obra', coasegurado: 'Otra C.A.', vigencia: 'Anual' }],
  ];
  const casos = PRODUCTOS.flatMap((producto) => FRECUENCIAS.flatMap((f) => CONTRATOS.map(([nombre, contrato]) => ({ producto, f, nombre, contrato }))));

  it.each(casos)('$producto $f $nombre: vigencia en pantalla, body, verificación y anexo', ({ producto, f, contrato }) => {
    const d = datosDe(estadoDe(producto, f, contrato));
    const meses = mesesDeFrecuencia(f);
    expect(meses).toBe({ A: undefined, S: 6, T: 3, M: 1 }[f]);
    const vigencia = `23/12/2026 – ${HASTA[f]}`;
    // Cotización y Emisión (antes de guardar): la vigencia sale de la frecuencia elegida.
    expect(fechasVigencia(mesesDePoliza(f, undefined), HOY)).toBe(vigencia);
    for (const a of d.alternativas) {
      // Cotización guardada: la vigencia sale del body de emisión guardado.
      expect(fechasVigencia(mesesDeOpcion(d, a.opcion), HOY)).toBe(vigencia);
      const pago = pagoDeOpcion(d, a.opcion)!;
      const bodies = bodiesDe(d, a.opcion) as (Body & { meses?: number })[];
      expect(bodies.map((b) => b.cramo)).toEqual(RAMOS[producto]);
      bodies.forEach((b, n) => {
        expect(b.meses).toBe(meses);
        expect(b.ifrecuencia).toBe(f === 'A' ? undefined : f);
        // Lo que llega a nest-api: un solo recibo (A), el periodo en meses y cada cobertura con su cuota.
        const emitido = bodyDePeriodo(b);
        const v = vigenciaDeEmision(HOY, emitido.meses);
        expect([v.desde, v.hasta]).toEqual(['23/12/2026', HASTA[f]]);
        if (f === 'A') { expect(emitido).toBe(b); return; }
        expect(emitido.ifrecuencia).toBe('A');
        expect(emitido.prima_total).toBe(pago.porPoliza[n]);
        expect(redondear(emitido.coberturas.reduce((t, c) => t + c.prima, 0))).toBe(pago.porPoliza[n]);
        expect(emitido.coberturas.every((c) => c.prima >= 0.01)).toBe(true);
      });
      // Anexo de Emisión: VIGENCIA desde – hasta del periodo y la FRECUENCIA DE PAGO elegida, con su cuota.
      const anexos = anexosDeCotizacion(d, a.opcion, { polizas: RAMOS[producto].map((cramo) => ({ cramo, cnpoliza: `${cramo}-1-1`, emitidaEn: HOY })) });
      expect(anexos).toHaveLength(RAMOS[producto].length);
      anexos.forEach((x, n) => {
        const v = vigenciaDeEmision(x.emitidaEn!, x.meses);
        expect([v.desde, v.hasta]).toEqual(['23/12/2026', HASTA[f]]);
        if (f === 'A') { expect(x.frecuencia).toBeUndefined(); expect(x.cuota).toBeUndefined(); return; }
        expect(x.frecuencia).toBe(NOMBRE[f]);
        expect(x.cuota).toBe(pago.porPoliza[n]);
      });
    }
    expect(verificarCotizacionCliente(viaJson(d), cfg)).toBeNull();
  });

  it('RCP con contrato de 3 meses: igual que antes (vigencia del contrato, pago único aunque se haya elegido cuotas)', () => {
    const d = datosDe(estadoDe('rcp', 'M', { esContrato: true, numero: 'CT-1', objeto: 'Obra', coasegurado: 'Otra C.A.', vigencia: 'Trimestral' }));
    const opcion = d.alternativas[0].opcion;
    const [b] = bodiesDe(d, opcion) as (Body & { meses?: number })[];
    expect(b).not.toHaveProperty('ifrecuencia');
    expect(b.meses).toBe(3);
    expect(bodyDePeriodo(b)).toBe(b);
    expect(pagoDeOpcion(d, opcion)).toMatchObject({ frecuencia: 'A', cuotas: 1, cuota: d.alternativas[0].prima });
    expect(fechasVigencia(mesesDeOpcion(d, opcion), HOY)).toBe('23/12/2026 – 23/03/2027');
    const [anexo] = anexosDeCotizacion(d, opcion, { polizas: [{ cramo: 27, cnpoliza: '27-1-1', emitidaEn: HOY }] });
    expect(anexo).toMatchObject({ meses: 3 });
    expect(anexo.frecuencia).toBeUndefined();
    expect(verificarCotizacionCliente(viaJson(d), cfg)).toBeNull();
  });

  it('el servidor no guarda una cotización en cuotas sin la vigencia de su periodo, ni con otra', () => {
    const d = datosDe(estadoDe('rcg', 'S'));
    const con = (meses: number | undefined) => {
      const x = viaJson(d) as { emisiones: Record<string, Record<string, unknown>> };
      for (const b of Object.values(x.emisiones)) { if (meses === undefined) delete b.meses; else b.meses = meses; }
      return x;
    };
    expect(verificarCotizacionCliente(con(6), cfg)).toBeNull();
    expect(verificarCotizacionCliente(con(undefined), cfg)).toMatch(/vigencia de la emisión/);
    expect(verificarCotizacionCliente(con(3), cfg)).toMatch(/vigencia de la emisión/);
    expect(verificarCotizacionCliente(con(12), cfg)).toMatch(/vigencia de la emisión/);
  });
});

describe('vigencia de la póliza y frecuencia', () => {
  it('sin contrato corto valen todas las frecuencias; con un contrato de menos de 12 meses, solo el pago único', () => {
    expect((['A', 'S', 'T', 'M'] as const).map((f) => frecuenciaConVigencia(f))).toEqual(['A', 'S', 'T', 'M']);
    expect((['A', 'S', 'T', 'M'] as const).map((f) => frecuenciaConVigencia(f, 6))).toEqual(['A', 'A', 'A', 'A']);
    expect((['A', 'S', 'T', 'M'] as const).map((f) => mesesDePoliza(f))).toEqual([undefined, 6, 3, 1]);
    expect(mesesDePoliza('A', 2)).toBe(2);
    expect(AVISO_VIGENCIA_UN_PAGO).toContain('contrato de menos de 12 meses');
  });

  it('desde – hasta si se emite hoy: un año sin `meses`; con meses respeta el fin de mes, como nest-api', () => {
    expect(fechasVigencia(undefined, new Date('2026-12-23T15:00:00Z'))).toBe('23/12/2026 – 23/12/2027');
    expect(fechasVigencia(6, new Date('2026-12-23T15:00:00Z'))).toBe('23/12/2026 – 23/06/2027');
    expect(fechasVigencia(6, new Date('2026-08-31T00:00:00Z'))).toBe('31/08/2026 – 28/02/2027');
    expect(fechasVigencia(1, new Date('2026-01-31T00:00:00Z'))).toBe('31/01/2026 – 28/02/2026');
  });
});
