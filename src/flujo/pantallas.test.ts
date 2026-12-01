import { describe, expect, it } from 'vitest';
import { indiceDe, pantallasDe, posicionDe, type EstadoFlujo } from './pantallas';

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
