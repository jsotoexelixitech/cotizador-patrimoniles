import { describe, expect, it } from 'vitest';
import { escalaEscudo, glifoDe, MAX_ICONOS, posicionesIconos, varianteRc, varianteRcg } from './escena';

describe('escena animada', () => {
  it('cada clase del RC General tiene su tipo de local', () => {
    expect([0, 1, 2, 3, 4].map(varianteRcg)).toEqual(['oficina', 'comercio', 'servicios', 'salud', 'industria']);
    expect(varianteRcg(9)).toBe('general');
  });
  it('las clases patronales se agrupan en al menos cuatro locales distintos', () => {
    const v = new Set(Array.from({ length: 11 }, (_, i) => varianteRc(i)));
    expect(v.size).toBeGreaterThanOrEqual(4);
    expect(varianteRc(null)).toBe('general');
  });
  it('el escudo crece con la suma asegurada y se mantiene acotado', () => {
    expect(escalaEscudo(null)).toBe(1);
    expect(escalaEscudo(5000)).toBeLessThan(escalaEscudo(100000));
    expect(escalaEscudo(100000)).toBeLessThan(escalaEscudo(1_000_000));
    expect(escalaEscudo(1e12)).toBeLessThanOrEqual(1.3);
    expect(escalaEscudo(1)).toBeGreaterThanOrEqual(0.82);
  });
  it('asigna un glifo a cada cobertura y reparte los íconos dentro de la escena', () => {
    expect(glifoDe('Gastos médicos')).toBe('medica');
    expect(glifoDe('Cobertura desconocida')).toBe('escudo');
    expect(glifoDe('Responsabilidad Civil Daños Causados por Agua')).toBe('agua');
    expect(glifoDe('Riesgo de Vecinos')).toBe('vecinos');
    expect(glifoDe('Responsabilidad Civil por Incendio y/o Explosión')).toBe('fuego');
    const p = posicionesIconos(MAX_ICONOS, 1);
    expect(p).toHaveLength(MAX_ICONOS);
    expect(p.every((q) => q.x >= 5 && q.x <= 95 && q.y >= 8 && q.y <= 70)).toBe(true);
  });
});
