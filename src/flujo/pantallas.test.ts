import { describe, expect, it } from 'vitest';
import { indiceDe, pantallasDe, posicionDe, type EstadoFlujo, type IdPantalla } from './pantallas';
import { MENSAJES, MENSAJE_EXITO, MENSAJE_FALTA_DATO, MENSAJE_POR_CODIGO, REACCIONES, mensajeRaymundo, textoFalta, type ContextoRaymundo } from './raymundo';

const base: EstadoFlujo = { producto: 'rcg', modo: 'both', moneda: 'USD', planRcg: false };
const ids = (e: Partial<EstadoFlujo>, cliente = false) => pantallasDe({ ...base, ...e }, cliente).map((p) => p.id);

describe('flujo guiado: pantallas', () => {
  it('RC General (admin): diez pantallas, de producto a resumen', () => {
    expect(ids({})).toEqual(['producto', 'identidad', 'contacto', 'elabora', 'fianza', 'clase', 'actividad', 'suma', 'opcion', 'resumen']);
  });

  it('vista cliente: no pregunta quién elabora', () => {
    expect(ids({}, true)).not.toContain('elabora');
  });

  it('RCP/RCE: pregunta el modo y una pantalla de opción por producto cotizado', () => {
    expect(ids({ producto: 'rc', modo: 'both' })).toEqual(['producto', 'modo', 'identidad', 'contacto', 'elabora', 'fianza', 'clase-rc', 'nomina', 'suma-rc', 'patronal', 'empresarial', 'resumen']);
    expect(ids({ producto: 'rc', modo: 'p' })).not.toContain('empresarial');
    expect(ids({ producto: 'rc', modo: 'e' })).not.toContain('patronal');
    // En bolívares no se elige una suma libre.
    expect(ids({ producto: 'rc', moneda: 'VES' })).not.toContain('suma-rc');
  });

  it('planes y combo conservan sus pasos', () => {
    expect(ids({ producto: 'combo' })).toEqual(['producto', 'identidad', 'contacto', 'elabora', 'fianza', 'riesgo', 'combo', 'resumen']);
    expect(ids({ producto: 'planes', planRcg: true })).toEqual(['producto', 'identidad', 'contacto', 'elabora', 'fianza', 'clase', 'actividad', 'planes', 'resumen']);
    expect(ids({ producto: 'planes' })).toContain('riesgo');
  });

  it('los cinco pasos del asistente siguen en orden y todos tienen pantalla', () => {
    for (const e of [{}, { producto: 'rc' as const }, { producto: 'combo' as const }, { producto: 'planes' as const }, { producto: null }]) {
      const pasos = pantallasDe({ ...base, ...e }, false).map((p) => p.paso);
      expect([...pasos].sort((a, b) => a - b)).toEqual(pasos);
      expect(new Set(pasos)).toEqual(new Set([1, 2, 3, 4, 5]));
    }
  });

  it('índice, paso y subpantalla se corresponden', () => {
    const ps = pantallasDe(base, false);
    expect(indiceDe(ps, 1, 0)).toBe(0);
    expect(indiceDe(ps, 2, 2)).toBe(3);
    // Un sub fuera de rango cae en la última pantalla del paso (volver atrás, reabrir en el paso 4).
    expect(ps[indiceDe(ps, 4, 99)].id).toBe('opcion');
    expect(ps[indiceDe(ps, 2, 99)].id).toBe('fianza');
    expect(posicionDe(ps, 3)).toEqual({ paso: 2, sub: 2 });
    expect(posicionDe(ps, 99)).toEqual({ paso: 5, sub: 0 });
  });
});

describe('Raymundo: mensajes por pantalla', () => {
  const ctx: ContextoRaymundo = { juridico: false, contrato: false, opcionRcg: 'I', opcionP: '', opcionE: '', modo: 'both', producto: 'rcg', plan: '', codigo: false };
  const todas = [...new Set((['rcg', 'rc', 'planes', 'combo'] as const).flatMap((producto) => pantallasDe({ ...base, producto, planRcg: true }, false).map((p) => p.id)))];

  it('cada pantalla del flujo tiene su mensaje', () => {
    for (const id of todas) expect(MENSAJES[id], id).toBeTruthy();
    for (const id of Object.keys(MENSAJES) as IdPantalla[]) expect(mensajeRaymundo(id, ctx).length, id).toBeGreaterThan(20);
  });

  it('nunca nombra sistemas internos ni dice «vendedor»', () => {
    const textos = [...Object.values(MENSAJES), MENSAJE_EXITO, MENSAJE_POR_CODIGO, MENSAJE_FALTA_DATO, REACCIONES.fianzaSi, REACCIONES.juridico, REACCIONES.opcion('II'), REACCIONES.plan('X'), ...Object.values(REACCIONES.modo)];
    for (const t of textos) expect(t).not.toMatch(/sis\s?2000|nexus|sysip|ex[eé]lixi|\bqa\b|vendedor/i);
  });

  it('reacciona a lo elegido y avisa del dato faltante', () => {
    expect(mensajeRaymundo('identidad', { ...ctx, juridico: true })).toContain('representante legal');
    expect(mensajeRaymundo('fianza', { ...ctx, contrato: true })).toBe(REACCIONES.fianzaSi);
    expect(mensajeRaymundo('opcion', { ...ctx, opcionRcg: 'II' })).toContain('Opción II');
    expect(mensajeRaymundo('resumen', { ...ctx, codigo: true })).toBe(MENSAJE_EXITO);
    expect(textoFalta('Indica el tomador / asegurado.')).toBe('Casi listo: indica el tomador / asegurado.');
    expect(textoFalta('Error en Sis2000')).toBe(MENSAJE_FALTA_DATO);
  });
});
