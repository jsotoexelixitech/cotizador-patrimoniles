import { describe, expect, it } from 'vitest';
import { parsearCoberturasRamo } from '../tarifas/combo';
import { coberturasRc, coberturasRcg } from '../tarifas/emision-rc';
import { cotizarRcg, PARAMETROS_RCG, tasaPromedio } from '../tarifas/rcg';
import { actividadesDeClase, cotizarRc, opcionalesDe, PARAMETROS_RC, tasaMedia } from '../tarifas/rcp-rce';
import { parametrosOficiales, type Parametros } from '../tarifas/parametrosCompartidos';
import { datosCotizacionRc, datosCotizacionRcg, estadoParaReabrir, type DatosCotizacion, type EstadoCotizador } from './snapshot';
import { EMISOR_CLIENTE, solicitudRc, solicitudRcg } from './solicitud';
import { estadoComoCliente, verificarCotizacionCliente } from './verificarPrima';
import { completarContactoDatos, contactoDeDatos, faltantesContacto } from './contacto';

// Estado completo del cotizador tal como lo deja la vista cliente.
const comun = {
  asegurado: 'Empresa C.A.', tipoDoc: 'J', documento: '123456789', correo: 'a@b.com', intermediario: '', ubicacion: 'Caracas, Chacao',
  sucursal: '', emisor: '', correoEmisor: '', apellido: '', telefono: '04121234567', apartamento: '',
};
const contrato = { esContrato: false, numero: '', objeto: '', coasegurado: '', vigencia: 'Anual' };
const productoForm = (k: 'p' | 'e', tasa: string) => ({
  tasa, ajuste: '0', opcion: 'II' as const, adicionales: k === 'p' ? [false, false] : [false, false, false],
  opcionalesVes: opcionalesDe(k).map((o) => ({ seleccionada: false, tasa: String(o[1]), limite: '650', grupo: '2000' })),
});
const claseRc = 0;
const actividad = actividadesDeClase(claseRc)[0];
const rc = {
  modo: 'both' as const, moneda: 'USD' as const, tasaBcv: '', base: 'total' as const, monto: '1000000', empleados: '10',
  claseSel: String(claseRc), claseRelacionada: '', actividad: String(actividad), indole: 'Oficina', sumaDeseada: '',
  p: productoForm('p', String(tasaMedia(PARAMETROS_RC.clases[claseRc]))),
  e: productoForm('e', String(tasaMedia(PARAMETROS_RC.actividades[actividad]))),
};
const rcg = {
  moneda: 'USD' as const, clase: 1, indole: 'Farmacias', actividadEspecifica: 'Venta de medicinas', limite: '50000',
  tasa: String(tasaPromedio(PARAMETROS_RCG.clases[1])), condiciones: [], opcion: 'II' as const,
};
const estadoRcg: EstadoCotizador = { producto: 'rcg', comun, contrato, rcg, rc };
const estadoRc: EstadoCotizador = { producto: 'rc', comun, contrato, rcg, rc };

const plan = (cramo: number, cplan: string) => ({ cramo, xramo: 'X', cplan, xplan: cplan, cproducto: null, qcoberturas: 1, msumamax: 0, mprima: 0, cotizable: true });
const catalogoDe = (lineas: { ccober: string; concepto: string }[]) => parsearCoberturasRamo({
  status: true, data: { coberturas: lineas.map((l) => ({ ccober: l.ccober, ctarifa: '7', xcobertura: l.concepto, cmoneda: '$' })) },
});

/** Lo que manda la vista cliente al guardar (la misma cuenta que hace el navegador). */
function datosRcg(estado = estadoRcg): DatosCotizacion {
  const cot = cotizarRcg(solicitudRcg(estado));
  const catalogo = catalogoDe(coberturasRcg(cot, 'I', 'USD')!.lineas);
  return datosCotizacionRcg(estado, cot, {
    mesaTecnica: false, vigenciaDias: 15,
    emision: { catalogo, contenedores: [{ cramo: 28, xramo: 'RCG', planes: [plan(28, 'RCGGEN')] }], planConfigurado: 'RCGGEN', cproductor: 80080, esPersonaNatural: false },
  });
}

function datosRc(estado = estadoRc): DatosCotizacion {
  const cot = cotizarRc(solicitudRc(estado, EMISOR_CLIENTE));
  const cat = (k: 'p' | 'e') => catalogoDe(coberturasRc(cot.resultados.find((r) => r.k === k)!, 'USD').lineas);
  return datosCotizacionRc(estado, cot, {
    vigenciaDias: 15,
    emision: {
      catalogos: { 27: cat('p'), 37: cat('e') },
      contenedores: [{ cramo: 27, xramo: 'RCP', planes: [plan(27, 'RCPGEN')] }, { cramo: 37, xramo: 'RCE', planes: [plan(37, 'RCEGEN')] }],
      cproductor: 80080, esPersonaNatural: false,
    },
  });
}

/** Copia por JSON, como llega al proxy. */
const viaJson = (d: unknown) => JSON.parse(JSON.stringify(d));
const cfg = { cproductor: 80080 };

describe('recálculo de la prima en el servidor (vista cliente)', () => {
  it('RCG: la cotización legítima del cliente pasa', () => {
    const d = datosRcg();
    expect(Object.keys(d.emisiones ?? {})).toEqual(['I', 'II', 'III']);
    expect(verificarCotizacionCliente(viaJson(d), cfg)).toBeNull();
  });

  it('RCP + RCE: la cotización legítima del cliente pasa (dos pólizas por opción)', () => {
    const d = datosRc();
    expect(Object.keys(d.emisiones ?? {})).toEqual(['I', 'II', 'III']);
    expect(verificarCotizacionCliente(viaJson(d), cfg)).toBeNull();
  });

  it('rechaza una prima rebajada en la opción', () => {
    const d = viaJson(datosRcg());
    d.alternativas[1].prima = 1;
    expect(verificarCotizacionCliente(d, cfg)).toContain('opción II');
  });

  it('rechaza un body de emisión con la prima rebajada aunque la opción esté bien', () => {
    const d = viaJson(datosRcg());
    d.emisiones.I.coberturas[0].prima = 1;
    d.emisiones.I.prima_total = 1;
    expect(verificarCotizacionCliente(d, cfg)).toContain('Opción I');
    const r = viaJson(datosRc());
    r.emisiones.II[1].prima_total = 0.5;
    expect(verificarCotizacionCliente(r, cfg)).toContain('Opción II');
  });

  it('rechaza una tasa fuera de la que usa la vista cliente (estado y primas manipulados juntos)', () => {
    const barato: EstadoCotizador = { ...estadoRcg, rcg: { ...rcg, tasa: String(PARAMETROS_RCG.clases[1].min) } };
    expect(verificarCotizacionCliente(viaJson(datosRcg(barato)), cfg)).toContain('no coincide');
    const conAjuste: EstadoCotizador = { ...estadoRc, rc: { ...rc, p: { ...rc.p, tasa: String(PARAMETROS_RC.clases[claseRc][1]) } } };
    expect(verificarCotizacionCliente(viaJson(datosRc(conAjuste)), cfg)).toContain('no coincide');
  });

  it('rechaza sumas mayores, coberturas ajenas, otro productor u otro ramo en la emisión', () => {
    const suma = viaJson(datosRcg());
    suma.emisiones.I.coberturas[0].suma = 10_000_000;
    expect(verificarCotizacionCliente(suma, cfg)).toContain('límite');
    const ajena = viaJson(datosRcg());
    ajena.emisiones.I.coberturas[0].ccober = '999';
    expect(verificarCotizacionCliente(ajena, cfg)).toContain('cobertura');
    const productor = viaJson(datosRcg());
    productor.emisiones.III.productor = 12345;
    expect(verificarCotizacionCliente(productor, cfg)).toContain('productor');
    const ramo = viaJson(datosRcg());
    ramo.emisiones.I.cramo = 27;
    expect(verificarCotizacionCliente(ramo, cfg)).toContain('ramo');
  });

  it('rechaza producto o moneda cambiados y datos sin estado', () => {
    const producto = viaJson(datosRcg());
    producto.producto = 'rcp';
    expect(verificarCotizacionCliente(producto, cfg)).not.toBeNull();
    const moneda = viaJson(datosRcg());
    moneda.moneda = 'Bs.';
    expect(verificarCotizacionCliente(moneda, cfg)).toContain('moneda');
    expect(verificarCotizacionCliente({ producto: 'rcg' }, cfg)).toContain('estado');
    expect(verificarCotizacionCliente(null, cfg)).not.toBeNull();
    expect(verificarCotizacionCliente({ ...viaJson(datosRcg()), estado: { ...estadoRcg, rcg: 5 } }, cfg)).not.toBeNull();
  });

  it('la vista cliente ya usa la tasa media: normalizar no cambia su cotización', () => {
    expect(estadoComoCliente(estadoRcg).rcg.tasa).toBe(rcg.tasa);
    expect(estadoComoCliente(estadoRc).rc.p.tasa).toBe(rc.p.tasa);
    expect(estadoComoCliente(estadoRc).rc.e.tasa).toBe(rc.e.tasa);
  });
});

describe('Tarifa vigente guardada por Técnica', () => {
  const vigente: Parametros = parametrosOficiales();
  vigente.rcg.clases[1] = { ...vigente.rcg.clases[1], max: 80 };
  const con = (tasa: string): DatosCotizacion => {
    const estado = { ...estadoRcg, rcg: { ...estadoRcg.rcg, tasa } };
    const cot = cotizarRcg(solicitudRcg(estado), vigente.rcg);
    return datosCotizacionRcg(estado, cot, {
      mesaTecnica: false, vigenciaDias: 15,
      emision: { catalogo: catalogoDe(coberturasRcg(cot, 'I', 'USD')?.lineas ?? []), contenedores: [{ cramo: 28, xramo: 'RCG', planes: [plan(28, 'RCGGEN')] }], planConfigurado: 'RCGGEN', cproductor: 80080, esPersonaNatural: false },
    });
  };
  const media = String(tasaPromedio(vigente.rcg.clases[1]));

  it('intermediario: acepta su tasa dentro del rango vigente y rechaza la que está fuera', () => {
    expect(verificarCotizacionCliente(con('3'), { parametros: vigente, tasaEnRango: true })).toBeNull();
    expect(verificarCotizacionCliente(con('3'), { tasaEnRango: true })).not.toBeNull();
    expect(verificarCotizacionCliente(con('81'), { parametros: vigente, tasaEnRango: true })).not.toBeNull();
  });

  it('vista cliente: solo la tasa media del rango vigente', () => {
    expect(verificarCotizacionCliente(con(media), { parametros: vigente })).toBeNull();
    expect(verificarCotizacionCliente(con('3'), { parametros: vigente })).not.toBeNull();
  });
});

describe('asegurado distinto en la verificación del servidor (iTop R-101155)', () => {
  const otroAsegurado = { activo: true, nombre: 'Jorge Luis', apellido: 'Mariña', tipoDoc: 'V', documento: '12345678' };
  const conOtroRcg = { ...estadoRcg, comun: { ...comun, otroAsegurado } } as EstadoCotizador;
  const conOtroRc = { ...estadoRc, comun: { ...comun, otroAsegurado } } as EstadoCotizador;
  type Body = { asegurado?: { rif: string; nombre: string } };
  const opcionI = (d: DatosCotizacion) => d.emisiones!.I as Body;

  it('la cotización legítima con asegurado pasa (RCG y RCP + RCE)', () => {
    expect(verificarCotizacionCliente(viaJson(datosRcg(conOtroRcg)), cfg)).toBeNull();
    expect(verificarCotizacionCliente(viaJson(datosRc(conOtroRc)), cfg)).toBeNull();
  });

  it('rechaza un body con otro asegurado que el del estado', () => {
    const d = viaJson(datosRcg(conOtroRcg)) as DatosCotizacion;
    opcionI(d).asegurado!.rif = '99999999';
    expect(verificarCotizacionCliente(d, cfg)).toMatch(/asegurado de la emisión no coincide/);
  });

  it('rechaza un body sin el asegurado marcado o con un asegurado que el estado no tiene', () => {
    const sinAseg = viaJson(datosRcg(conOtroRcg)) as DatosCotizacion;
    delete opcionI(sinAseg).asegurado;
    expect(verificarCotizacionCliente(sinAseg, cfg)).toMatch(/no trae el asegurado/);
    const agregado = viaJson(datosRcg()) as DatosCotizacion;
    opcionI(agregado).asegurado = { rif: '12345678', nombre: 'OTRO' };
    expect(verificarCotizacionCliente(agregado, cfg)).toMatch(/asegurado que no está en la cotización/);
  });

  it('rechaza un body con otro apellido del asegurado', () => {
    const d = viaJson(datosRcg(conOtroRcg)) as DatosCotizacion;
    (opcionI(d).asegurado as { apellido: string }).apellido = 'OTRO';
    expect(verificarCotizacionCliente(d, cfg)).toMatch(/asegurado de la emisión no coincide/);
  });

  it('rechaza un datos.asegurado (sello del condicionado) distinto del estado, agregado o quitado', () => {
    const cambiado = viaJson(datosRcg(conOtroRcg)) as DatosCotizacion;
    cambiado.asegurado!.nombre = 'OTRA PERSONA';
    expect(verificarCotizacionCliente(cambiado, cfg)).toMatch(/asegurado de la cotización no coincide/);
    const quitado = viaJson(datosRcg(conOtroRcg)) as DatosCotizacion;
    delete quitado.asegurado;
    expect(verificarCotizacionCliente(quitado, cfg)).toMatch(/no trae el asegurado indicado/);
    const agregado = viaJson(datosRcg()) as DatosCotizacion;
    agregado.asegurado = { nombre: 'X', tipoDoc: 'V', documento: '1', rif: 'V-1' };
    expect(verificarCotizacionCliente(agregado, cfg)).toMatch(/trae un asegurado que no está/);
  });
});

describe('contrato adjudicado: coberturas al 100 % y cotizaciones ya guardadas (iTop R-102267)', () => {
  const k = { esContrato: true, numero: 'CT-1', objeto: 'Obra norte', coasegurado: 'Constructora XYZ, C.A.', vigencia: 'Anual' };
  const conContrato = { ...estadoRcg, contrato: k } as EstadoCotizador;
  type Body = { coberturas: { suma: number; prima: number }[]; prima_total: number };

  it('la cotización nueva con contrato lleva toda cobertura a la suma del límite y pasa la verificación', () => {
    const d = viaJson(datosRcg(conContrato)) as DatosCotizacion;
    for (const a of d.alternativas) {
      const b = (d.emisiones as Record<string, Body>)[a.opcion];
      expect(b.coberturas.every((c) => c.suma === a.limite)).toBe(true);
    }
    expect(verificarCotizacionCliente(d, cfg)).toBeNull();
  });

  it('la prima no cambia con contrato respecto de la misma cotización sin contrato', () => {
    const con = datosRcg(conContrato);
    const sin = datosRcg(estadoRcg);
    expect(con.alternativas.map((a) => a.prima)).toEqual(sin.alternativas.map((a) => a.prima));
  });

  it('una cotización con contrato guardada ANTES del cambio (sublímites en las sumas de las coberturas) sigue verificándose y emitiéndose', () => {
    const d = viaJson(datosRcg(conContrato)) as DatosCotizacion;
    for (const a of d.alternativas) {
      const b = (d.emisiones as Record<string, Body>)[a.opcion];
      // Como las dejaba la regla anterior: las coberturas incluidas (prima 0) con el 30 % del límite.
      b.coberturas.filter((c) => c.prima <= 0.01).forEach((c) => { c.suma = Math.round(a.limite * 0.3 * 100) / 100; });
      d.coberturas.forEach((c) => { c.montos = c.montos.map((m) => m * 0.3); });
    }
    expect(verificarCotizacionCliente(d, cfg)).toBeNull();
  });
});

describe('teléfono y dirección en la cotización guardada y su emisión (iTop R-102267)', () => {
  type Persona = { direccion: string; telefono: string };
  type Body = { tomador: Persona; asegurado?: Persona; direccion_riesgo: string };
  const nuevos = { direccion: 'Av. Principal, oficina 3', telefono: '0412 1234567' };

  it('la emisión de RCG lleva la dirección del tomador y la ubicación del riesgo por separado', () => {
    const d = datosRcg({ ...estadoRcg, comun: { ...comun, ...nuevos } } as EstadoCotizador);
    for (const a of d.alternativas) {
      const b = (d.emisiones as Record<string, Body>)[a.opcion];
      expect(b.tomador).toMatchObject({ direccion: 'Av. Principal, oficina 3', telefono: '04121234567' });
      expect(b.direccion_riesgo).toBe('Caracas, Chacao');
    }
    expect(d.tomador).toMatchObject({ direccion: 'Av. Principal, oficina 3', telefono: '0412 1234567', ubicacion: 'Caracas, Chacao' });
  });

  it('con asegurado distinto, cada persona con su teléfono y dirección; la verificación del servidor lo acepta', () => {
    const otroAsegurado = { activo: true, nombre: 'Jorge Luis', apellido: 'Mariña', tipoDoc: 'V', documento: '12345678', telefono: '0414 7654321', direccion: 'Calle 5, casa 2' };
    const e = { ...estadoRcg, comun: { ...comun, ...nuevos, otroAsegurado } } as EstadoCotizador;
    const d = datosRcg(e);
    const b = (d.emisiones as Record<string, Body>).I;
    expect(b.tomador).toMatchObject({ direccion: 'Av. Principal, oficina 3', telefono: '04121234567' });
    expect(b.asegurado).toMatchObject({ direccion: 'Calle 5, casa 2', telefono: '04147654321' });
    expect(d.asegurado).toMatchObject({ telefono: '0414 7654321', direccion: 'Calle 5, casa 2' });
    expect(verificarCotizacionCliente(viaJson(d), cfg)).toBeNull();
    // RCP + RCE también.
    const r = datosRc({ ...estadoRc, comun: { ...comun, ...nuevos, otroAsegurado } } as EstadoCotizador);
    const bodies = (r.emisiones as Record<string, Body[]>).I;
    expect(bodies.every((x) => x.asegurado?.direccion === 'Calle 5, casa 2' && x.tomador.direccion === 'Av. Principal, oficina 3')).toBe(true);
    expect(verificarCotizacionCliente(viaJson(r), cfg)).toBeNull();
  });

  it('cotización vieja (sin esos campos): la dirección de la persona es la ubicación del riesgo y se sigue emitiendo', () => {
    const d = datosRcg(); // el estado de prueba no trae direccion ni datos del asegurado
    const b = (d.emisiones as Record<string, Body>).I;
    expect(b.tomador.direccion).toBe('Caracas, Chacao');
    expect(b.direccion_riesgo).toBe('Caracas, Chacao');
    expect(d.tomador).not.toHaveProperty('direccion');
    const viejo = estadoParaReabrir(viaJson(d));
    expect(viejo?.comun.direccion).toBe('');
    expect(verificarCotizacionCliente(viaJson(d), cfg)).toBeNull();
  });
});

describe('cotización guardada sin contacto: se completa y se vuelve a guardar sin tocar la prima (R-102267)', () => {
  it('la copia completada pasa la verificación del servidor, con y sin asegurado distinto', () => {
    const otroAsegurado = { activo: true, nombre: 'Jorge Luis', apellido: 'Mariña', tipoDoc: 'V', documento: '12345678' };
    for (const e of [estadoRcg, { ...estadoRcg, comun: { ...comun, otroAsegurado } } as EstadoCotizador]) {
      const vieja = viaJson(datosRcg(e)) as DatosCotizacion;
      expect(faltantesContacto(contactoDeDatos(vieja)).length).toBeGreaterThan(0);
      const nueva = completarContactoDatos(vieja, {
        tomador: { telefono: '0412 1234567', direccion: 'Av. Principal' },
        ...(vieja.asegurado ? { asegurado: { telefono: '0414 7654321', direccion: 'Calle 5' } } : {}),
      });
      expect(faltantesContacto(contactoDeDatos(nueva))).toEqual([]);
      expect(nueva.alternativas).toEqual(vieja.alternativas);
      expect(verificarCotizacionCliente(viaJson(nueva), cfg)).toBeNull();
      expect((nueva.emisiones as Record<string, { tomador: { direccion: string }; direccion_riesgo: string }>).I)
        .toMatchObject({ tomador: { direccion: 'Av. Principal' }, direccion_riesgo: 'Caracas, Chacao' });
    }
  });
});

describe('beneficiario final en la verificación del servidor (API Beneficiario Final)', () => {
  const bf = { tipo_cedula: 'V', rif: '12345678', nombre: 'ANA', apellido: 'GOMEZ' };
  const conBf = (): EstadoCotizador => ({ ...estadoRcg, comun: { ...comun, beneficiarioFinal: bf } } as EstadoCotizador);

  it('la cotización legítima con BF pasa (RCG y RCP + RCE)', () => {
    expect(verificarCotizacionCliente(viaJson(datosRcg(conBf())), cfg)).toBeNull();
    expect(verificarCotizacionCliente(viaJson(datosRc({ ...estadoRc, comun: { ...comun, beneficiarioFinal: bf } } as EstadoCotizador)), cfg)).toBeNull();
  });

  it('rechaza un body con otro BF que el del estado, agregado o quitado', () => {
    const d = viaJson(datosRcg(conBf()));
    d.emisiones.I.beneficiario_final = { ...bf, rif: '99999999' };
    expect(verificarCotizacionCliente(d, cfg)).toContain('beneficiario final');
    const sin = viaJson(datosRcg(conBf()));
    delete sin.emisiones.II.beneficiario_final;
    expect(verificarCotizacionCliente(sin, cfg)).toContain('beneficiario final');
    const colado = viaJson(datosRcg());
    colado.emisiones.I.beneficiario_final = bf;
    expect(verificarCotizacionCliente(colado, cfg)).toContain('beneficiario final');
  });

  it('rechaza un datos.beneficiario_final distinto del estado', () => {
    const d = viaJson(datosRcg(conBf()));
    d.beneficiario_final = { ...bf, nombre: 'OTRO' };
    expect(verificarCotizacionCliente(d, cfg)).toContain('beneficiario final');
  });
});

describe('vigencia de la cotización en la emisión (contrato adjudicado en RCP / RCE)', () => {
  const trimestral = { ...estadoRc, contrato: { esContrato: true, numero: 'C-1', objeto: 'Obra', coasegurado: '', vigencia: 'Trimestral' } } as EstadoCotizador;

  it('con contrato trimestral cada body lleva meses: 3 y la cotización pasa la verificación', () => {
    const d = viaJson(datosRc(trimestral)) as DatosCotizacion;
    for (const b of d.emisiones!.II as { meses?: number }[]) expect(b.meses).toBe(3);
    expect(verificarCotizacionCliente(d, cfg)).toBeNull();
  });

  it('rechaza un body con otra vigencia que la del contrato, con vigencia sin contrato o con vigencia en un RCG', () => {
    const d = viaJson(datosRc(trimestral));
    d.emisiones.II[0].meses = 6;
    expect(verificarCotizacionCliente(d, cfg)).toContain('vigencia');
    const anual = viaJson(datosRc());
    anual.emisiones.I[1].meses = 1;
    expect(verificarCotizacionCliente(anual, cfg)).toContain('vigencia');
    const g = viaJson(datosRcg());
    g.emisiones.I.meses = 3;
    expect(verificarCotizacionCliente(g, cfg)).toContain('vigencia');
  });

  it('un body sin meses (guardado antes del cambio o desde una página abierta antes) sigue pasando: se emite a un año', () => {
    const d = viaJson(datosRc(trimestral));
    for (const b of d.emisiones.II) delete b.meses;
    expect(verificarCotizacionCliente(d, cfg)).toBeNull();
  });
});
