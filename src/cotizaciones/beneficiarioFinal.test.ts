import { describe, expect, it } from 'vitest';
import { armarEmisionCoberturas } from '../tarifas/coberturas';
import { armarEmisionPlan } from '../tarifas/planes-rcg';
import { armarPayloadPastora, FORM_INICIAL } from '../tarifas/pastora';
import {
  bfDeComun, bfDeDatos, completarBfDatos, conBfEnEmisiones, erroresBf, errorBfAntesDePagar, estadoBf, exigeBf, mismoNombreBf, normalizarBf,
  type BeneficiarioFinal,
} from './beneficiarioFinal';

const ANA: BeneficiarioFinal = { tipo_cedula: 'v', rif: 'V-12.345.678', nombre: ' ana ', apellido: 'gomez', fnac: '1985-04-12', sexo: 'f' };
const EMPRESA_J: BeneficiarioFinal = { tipo_cedula: 'J', rif: '987654321', nombre: 'Comercializadora Ejemplo SA', beneficiario_final: { tipo_cedula: 'V', rif: '12345678', nombre: 'Ana', apellido: 'Gomez' } };

describe('beneficiario final: forma del contrato', () => {
  it('solo J lo exige (G, C, V y E no)', () => {
    expect(['J', 'j', 'J-', ' J'].every(exigeBf)).toBe(true);
    expect(['V', 'E', 'G', 'C', 'P', '', undefined].some(exigeBf)).toBe(false);
  });

  it('normaliza: mayúsculas, solo dígitos, sin vacíos y reemplazar solo en el nivel 1', () => {
    const n = normalizarBf({ ...ANA, reemplazar: true, beneficiario_final: { ...ANA, reemplazar: true } });
    expect(n).toMatchObject({ tipo_cedula: 'V', rif: '12345678', nombre: 'ANA', apellido: 'GOMEZ', sexo: 'F', reemplazar: true });
    expect(n?.beneficiario_final?.reemplazar).toBeUndefined();
    expect(normalizarBf({})).toBeUndefined();
    expect(normalizarBf({ tipo_cedula: '', rif: '', nombre: '', apellido: '' })).toBeUndefined();
    expect(normalizarBf(null)).toBeUndefined();
  });

  it('la cadena J-J-V llega intacta y se corta en 3 niveles', () => {
    const n = normalizarBf({ tipo_cedula: 'J', rif: '1', nombre: 'A', beneficiario_final: { tipo_cedula: 'J', rif: '2', nombre: 'B', beneficiario_final: { tipo_cedula: 'J', rif: '3', nombre: 'C', beneficiario_final: { tipo_cedula: 'V', rif: '4', nombre: 'D', apellido: 'E' } } } });
    expect(n?.beneficiario_final?.beneficiario_final?.beneficiario_final).toBeUndefined();
  });
});

describe('beneficiario final: validación antes de cobrar', () => {
  it('persona natural completa: sin errores', () => {
    expect(erroresBf(normalizarBf(ANA), ['123456789'])).toEqual([]);
  });

  it('J-J-V: sin errores; una J sin su propio BF: error', () => {
    expect(erroresBf(normalizarBf(EMPRESA_J), ['123456789'])).toEqual([]);
    const sinInterno = { ...EMPRESA_J, beneficiario_final: undefined };
    expect(erroresBf(sinInterno, ['123456789']).join(' ')).toMatch(/es una empresa: indica también su beneficiario final/);
  });

  it('pide apellido en V/E, rif de máximo 11 dígitos y fecha no futura', () => {
    expect(erroresBf({ tipo_cedula: 'V', rif: '12345678', nombre: 'ANA' }, []).join(' ')).toMatch(/primer apellido/);
    expect(erroresBf({ tipo_cedula: 'V', rif: '123456789012', nombre: 'A', apellido: 'B' }, []).join(' ')).toMatch(/máximo 11/);
    expect(erroresBf({ tipo_cedula: 'V', rif: '1', nombre: 'A', apellido: 'B', fnac: '2999-01-01' }, [], '2026-12-21').join(' ')).toMatch(/fecha de nacimiento/);
    expect(erroresBf(null, [])).toHaveLength(1);
  });

  it('avisa del año mal escrito en la fecha de nacimiento (el navegador guarda «85» como año 0085)', () => {
    const ana = { tipo_cedula: 'V', rif: '1', nombre: 'A', apellido: 'B' };
    for (const fnac of ['0085-03-15', '1085-03-15', '1899-12-31']) {
      expect(erroresBf({ ...ana, fnac }, [], '2026-12-28').join(' ')).toMatch(/revisa el año de la fecha de nacimiento/);
    }
    expect(erroresBf({ ...ana, fnac: '1900-01-01' }, [], '2026-12-28')).toEqual([]);
    expect(erroresBf({ ...ana, fnac: '1985-03-15' }, [], '2026-12-28')).toEqual([]);
    expect(erroresBf(ana, [], '2026-12-28')).toEqual([]);
  });

  it('no puede ser el tomador ni repetirse en la cadena', () => {
    expect(erroresBf(normalizarBf({ ...ANA, rif: '123456789' }), ['J-123456789']).join(' ')).toMatch(/mismo cliente que el tomador/);
    const repetido = { ...EMPRESA_J, beneficiario_final: { ...EMPRESA_J.beneficiario_final!, rif: '987654321' } } as BeneficiarioFinal;
    expect(erroresBf(repetido, ['123456789']).join(' ')).toMatch(/repetirse/);
  });

  it('G y C no se admiten', () => {
    expect(erroresBf({ tipo_cedula: 'G', rif: '1', nombre: 'A' }, []).join(' ')).toMatch(/elige V, E o J/);
  });
});

describe('estadoBf: qué se pide y qué se envía', () => {
  const base = { tipoDoc: 'J', documento: '123456789' };
  it('no J o exigencia apagada: nada', () => {
    expect(estadoBf({ ...base, tipoDoc: 'V' })).toEqual({ pedir: false, faltan: [] });
    expect(estadoBf({ ...base, consulta: { activo: false, tieneBf: false } })).toEqual({ pedir: false, faltan: [] });
  });
  it('empresa sin BF: se pide y se envía el bloque', () => {
    const r = estadoBf({ ...base, bf: ANA, consulta: { activo: true, tieneBf: false } });
    expect(r.pedir).toBe(true);
    expect(r.faltan).toEqual([]);
    expect(r.enviar).toMatchObject({ rif: '12345678' });
    expect(r.enviar?.reemplazar).toBeUndefined();
    expect(estadoBf({ ...base, consulta: { activo: true, tieneBf: false } }).faltan.length).toBeGreaterThan(0);
  });
  it('sin consulta (falló): se pide por prudencia', () => {
    expect(estadoBf({ ...base, consulta: null }).pedir).toBe(true);
  });
  it('empresa con BF: «mismo» no envía; «cambió» envía con reemplazar; sin responder pide confirmar', () => {
    const consulta = { activo: true, tieneBf: true, bfNombre: 'ANA GOMEZ' };
    expect(estadoBf({ ...base, decision: 'mismo', consulta })).toEqual({ pedir: false, faltan: [] });
    expect(estadoBf({ ...base, consulta }).faltan[0]).toMatch(/sigue siendo el mismo/);
    const cambio = estadoBf({ ...base, decision: 'cambio', bf: { ...ANA, rif: '23456789' }, consulta });
    expect(cambio.enviar?.reemplazar).toBe(true);
    // Vista cliente (sin nombre): no se ofrece cambiarlo.
    expect(estadoBf({ ...base, consulta: { activo: true, tieneBf: true } })).toEqual({ pedir: false, faltan: [] });
  });
});

describe('bfDeComun y los bodies de emisión', () => {
  const comun = { tipoDoc: 'J', beneficiarioFinal: ANA, bfDecision: '' as const };
  it('solo J; «mismo» no envía; «cambió» manda reemplazar', () => {
    expect(bfDeComun(comun)?.reemplazar).toBeUndefined();
    expect(bfDeComun({ ...comun, tipoDoc: 'V' })).toBeUndefined();
    expect(bfDeComun({ ...comun, bfDecision: 'mismo' })).toBeUndefined();
    expect(bfDeComun({ ...comun, bfDecision: 'cambio' })?.reemplazar).toBe(true);
    expect(bfDeComun({ tipoDoc: 'J' })).toBeUndefined();
  });

  const persona = { tipoDoc: 'J', documento: '123456789', nombre: 'Empresa C.A.', apellido: '', correo: 'a@b.com', telefono: '04121234567', direccion: 'Galpón', bien: 'Bien', cproductor: 80080 };
  it('riesgos-generales por coberturas: beneficiario_final en la raíz, al lado del tomador', () => {
    const cot = { coberturas: [{ ccober: '101', suma: 1000 }] } as never;
    const con = armarEmisionCoberturas({ cramo: 28, cplan: 'P', cot, ...persona, beneficiarioFinal: normalizarBf(ANA) });
    expect(con.beneficiario_final).toMatchObject({ tipo_cedula: 'V', rif: '12345678', nombre: 'ANA', apellido: 'GOMEZ' });
    expect(con.tomador.tipo_cedula).toBe('J');
    expect(JSON.stringify(con)).not.toMatch(/rif_beneficiario|nombre_beneficiario/);
    expect('beneficiario_final' in armarEmisionCoberturas({ cramo: 28, cplan: 'P', cot, ...persona })).toBe(false);
    // Tomador persona natural: aunque llegue un BF, no se envía.
    expect('beneficiario_final' in armarEmisionCoberturas({ cramo: 28, cplan: 'P', cot, ...persona, tipoDoc: 'V', beneficiarioFinal: normalizarBf(ANA) })).toBe(false);
  });

  it('plan del partner patrimonial: beneficiario_final en la raíz', () => {
    const plan = { cplan: 'X', cramo: 20, suma: 100, prima: 10 } as never;
    const p = armarEmisionPlan({ plan, ...persona, pep: false, bien: ['a', 'b', 'c', 'd'], beneficiarioFinal: normalizarBf(EMPRESA_J) });
    expect(p.beneficiario_final?.beneficiario_final?.rif).toBe('12345678');
  });

  it('Pastora: beneficiario_final en la raíz al emitir y no en la cotización de la prima', () => {
    const f = { ...FORM_INICIAL, rif: '123456789', beneficiario_final: ANA };
    expect(armarPayloadPastora(f).beneficiario_final?.rif).toBe('12345678');
    expect('beneficiario_final' in armarPayloadPastora(f, { conBf: false })).toBe(false);
    expect('beneficiario_final' in armarPayloadPastora({ ...f, tipo_cedula: 'V' })).toBe(false);
  });
});

describe('cotización guardada', () => {
  const datos = {
    tomador: { tipoDoc: 'J' }, estado: { comun: { tipoDoc: 'J' } },
    emisiones: { I: { cramo: 28, prima_total: 10 }, II: [{ cramo: 27 }, { cramo: 37 }] },
  };
  it('completarBfDatos pone el BF en datos, en el estado y en la raíz de cada body (RCG y RCP + RCE)', () => {
    const bf = normalizarBf(ANA)!;
    const nuevo = completarBfDatos(datos, bf, '') as unknown as { beneficiario_final: unknown; estado: { comun: Record<string, unknown> }; emisiones: Record<string, unknown> };
    expect(nuevo.beneficiario_final).toEqual(bf);
    expect(nuevo.estado.comun.beneficiarioFinal).toEqual(bf);
    expect((nuevo.emisiones.I as Record<string, unknown>).beneficiario_final).toEqual(bf);
    expect((nuevo.emisiones.II as Record<string, unknown>[]).map((b) => b.beneficiario_final)).toEqual([bf, bf]);
    expect('beneficiario_final' in (datos.emisiones.I as object)).toBe(false); // no muta lo original
    expect(bfDeDatos(nuevo)).toEqual(bf);
    expect(conBfEnEmisiones(datos.emisiones, null)).toEqual(datos.emisiones);
  });
});

describe('errorBfAntesDePagar (guarda del servidor)', () => {
  const doc = { tipoDoc: 'J', documento: '123456789' };
  const conBf = [{ cramo: 28, beneficiario_final: normalizarBf(ANA) }];
  const sinBf = [{ cramo: 28 }];
  it('tomador no J o exigencia apagada: no bloquea', () => {
    expect(errorBfAntesDePagar({ tipoDoc: 'V', documento: '1', bodies: sinBf, consulta: null })).toBeNull();
    expect(errorBfAntesDePagar({ ...doc, bodies: sinBf, consulta: { activo: false, tieneBf: false } })).toBeNull();
  });
  it('J sin BF registrado y sin bloque: bloquea; con bloque completo: pasa', () => {
    const c = { activo: true, tieneBf: false };
    expect(errorBfAntesDePagar({ ...doc, bodies: sinBf, consulta: c })).toMatch(/sin beneficiario final registrado/);
    expect(errorBfAntesDePagar({ ...doc, bodies: [...conBf, ...sinBf], consulta: c })).toMatch(/sin beneficiario final registrado/);
    expect(errorBfAntesDePagar({ ...doc, bodies: conBf, consulta: c })).toBeNull();
    expect(errorBfAntesDePagar({ ...doc, bodies: [{ beneficiario_final: { tipo_cedula: 'V', rif: '1', nombre: 'A' } }], consulta: c })).toMatch(/Beneficiario final/);
  });
  it('J con BF registrado: sin bloque pasa; con otro BF sin reemplazar, bloquea; con el mismo o con reemplazar, pasa', () => {
    const c = { activo: true, tieneBf: true, bfNombre: 'ANA GOMEZ' };
    expect(errorBfAntesDePagar({ ...doc, bodies: sinBf, consulta: c })).toBeNull();
    expect(errorBfAntesDePagar({ ...doc, bodies: conBf, consulta: c })).toBeNull();
    const otro = [{ beneficiario_final: normalizarBf({ ...ANA, nombre: 'Luis', apellido: 'Perez' }) }];
    expect(errorBfAntesDePagar({ ...doc, bodies: otro, consulta: c })).toMatch(/otro beneficiario final/);
    const cambio = [{ beneficiario_final: normalizarBf({ ...ANA, nombre: 'Luis', apellido: 'Perez', reemplazar: true }) }];
    expect(errorBfAntesDePagar({ ...doc, bodies: cambio, consulta: c })).toBeNull();
  });
  it('no se pudo consultar: solo sigue si cada body ya trae un BF completo', () => {
    expect(errorBfAntesDePagar({ ...doc, bodies: conBf, consulta: null })).toBeNull();
    expect(errorBfAntesDePagar({ ...doc, bodies: sinBf, consulta: null })).toMatch(/No se pudo verificar/);
  });
  it('compara nombres sin tildes ni orden', () => {
    expect(mismoNombreBf('JOSÉ PÉREZ', normalizarBf({ tipo_cedula: 'V', rif: '1', nombre: 'Jose', apellido: 'Perez' })!)).toBe(true);
    expect(mismoNombreBf('JOSE PEREZ', normalizarBf({ tipo_cedula: 'V', rif: '1', nombre: 'Luis', apellido: 'Perez' })!)).toBe(false);
  });
});
