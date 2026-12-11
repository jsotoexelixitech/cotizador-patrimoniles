// @vitest-environment node
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cambiosDeTasa, mismosParametros, otrosCambios, parametrosOficiales, validarParametros } from '../src/tarifas/parametrosCompartidos';
import { almacenParametros, ConflictoParametros } from './parametros';

let dir = '';
let archivo = '';
beforeEach(() => { dir = mkdtempSync(join(tmpdir(), 'cot-param-')); archivo = join(dir, 'datos', 'parametros.json'); });
afterEach(() => { rmSync(dir, { recursive: true, force: true }); vi.restoreAllMocks(); });

const con80 = () => {
  const p = parametrosOficiales();
  const i = p.rcg.clases.findIndex((c) => c.industria);
  p.rcg.clases[i] = { ...p.rcg.clases[i], max: 80 };
  return p;
};

describe('Almacén de parámetros', () => {
  it('sin archivo: los oficiales, versión 0', () => {
    const v = almacenParametros(archivo).leer();
    expect(v.version).toBe(0);
    expect(mismosParametros(v, parametrosOficiales())).toBe(true);
  });

  it('lo que guarda un proceso lo lee otro (apps cliente y admin); queda quién y la copia en el historial', () => {
    const a = almacenParametros(archivo);
    const b = almacenParametros(archivo);
    expect(b.leer().version).toBe(0);
    a.guardar(con80(), 0, 'Ana');
    expect(b.leer()).toMatchObject({ version: 1, actualizadoPor: 'Ana' });
    expect(b.leer().rcg.clases.find((c) => c.industria)?.max).toBe(80);
    b.guardar(parametrosOficiales(), 1, 'Luis');
    expect(a.leer()).toMatchObject({ version: 2, actualizadoPor: 'Luis' });
    expect(readdirSync(join(dir, 'datos', 'historial'))).toEqual(['parametros-v1.json', 'parametros-v2.json']);
  });

  it('otra persona guardó antes: conflicto y no pisa', () => {
    const a = almacenParametros(archivo);
    a.guardar(con80(), 0, 'Ana');
    expect(() => a.guardar(parametrosOficiales(), 0, 'Luis')).toThrow(ConflictoParametros);
    expect(a.leer().actualizadoPor).toBe('Ana');
  });

  it('archivo dañado: lanza (no vuelve en silencio a la tarifa del código)', () => {
    const a = almacenParametros(archivo);
    a.guardar(con80(), 0, 'Ana');
    writeFileSync(archivo, readFileSync(archivo, 'utf8').slice(0, 50));
    expect(() => a.leer()).toThrow();
  });
});

describe('Validación y resumen de cambios', () => {
  it('los oficiales pasan sin perder nada', () => {
    expect(validarParametros(parametrosOficiales())).toEqual(parametrosOficiales());
  });

  it('rechaza rangos al revés, más de 100 %, campos de otro tipo y vacíos', () => {
    const mal = (f: (p: ReturnType<typeof parametrosOficiales>) => void) => { const p = parametrosOficiales(); f(p); return () => validarParametros(p); };
    expect(mal((p) => { p.rcg.clases[0].min = 90; })).toThrow(/tasa mínima/);
    expect(mal((p) => { p.rc.actividades[0][2] = 101; })).toThrow(/100 %/);
    expect(mal((p) => { p.rcg.limiteMax = 'x' as never; })).toThrow(/número/);
    expect(mal((p) => { p.rcg.clases = []; })).toThrow(/al menos una clase/);
    expect(() => validarParametros(null)).toThrow();
  });

  it('descarta claves desconocidas', () => {
    expect(validarParametros({ ...parametrosOficiales(), otro: 1 })).not.toHaveProperty('otro');
  });

  it('dice el rango y la tasa media que queda', () => {
    const c = cambiosDeTasa(parametrosOficiales(), con80());
    expect(c).toHaveLength(1);
    expect(c[0]).toContain('80 %');
    expect(c[0]).toContain('40,13 %');
    expect(otrosCambios(parametrosOficiales(), con80())).toEqual([]);
    const o = con80(); o.rcg.vigenciaDias = 30;
    expect(otrosCambios(parametrosOficiales(), o)).toEqual(['RC General: vigencia de la cotización']);
  });
});
