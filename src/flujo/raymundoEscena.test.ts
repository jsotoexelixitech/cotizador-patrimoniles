import { describe, expect, it } from 'vitest';
import { accionPara, anguloSenalar, duracionCaminata, entradaFuera, limitar, posicionSlot, tamanoFigura, ubicarGlobo, PLAN_PANTALLA } from './raymundoEscena';

const esc = { w: 520, h: 380 };
const fig = { w: 124, h: 225 };

describe('accionPara (máquina de estados)', () => {
  it('primera entrada: llega de fuera, saluda y señala', () => {
    const a = accionPara({ t: 'pantalla', id: 'producto', primera: true }, null);
    expect(a.llegaDeFuera).toBe(true);
    expect(a.pasos).toEqual(['saludar', 'senalar']);
    expect(a.camina).toBe(PLAN_PANTALLA.producto.slot);
  });
  it('cambio de pantalla: camina a su nueva posición y señala', () => {
    const a = accionPara({ t: 'pantalla', id: 'modo', primera: false }, 'der');
    expect(a.llegaDeFuera).toBe(false);
    expect(a.camina).toBe('centro');
    expect(a.pasos).toEqual(['senalar']);
  });
  it('misma posición: no camina, solo señala', () => {
    expect(accionPara({ t: 'pantalla', id: 'modo', primera: false }, 'centro').camina).toBeNull();
  });
  it('resumen: celebra', () => {
    expect(accionPara({ t: 'pantalla', id: 'resumen', primera: false }, 'der').pasos).toEqual(['celebrar']);
  });
  it('elegir algo: celebra breve sin moverse; dato faltante: duda', () => {
    expect(accionPara({ t: 'eleccion' }, 'der')).toMatchObject({ camina: null, pasos: ['celebrar-breve'] });
    expect(accionPara({ t: 'falta' }, 'der')).toMatchObject({ camina: null, pasos: ['dudar'] });
  });
  it('toda pantalla tiene destino y objetivo', () => {
    for (const p of Object.values(PLAN_PANTALLA)) expect(p.objetivo.length).toBeGreaterThan(0);
  });
});

describe('zonas seguras', () => {
  it('tamaño: 220–280 px en escritorio', () => {
    expect(tamanoFigura(600, true).h).toBe(220);
    expect(tamanoFigura(768, true).h).toBe(261);
    expect(tamanoFigura(1400, true).h).toBe(280);
  });
  it('las posiciones quedan dentro del escenario', () => {
    for (const s of ['izq', 'centro', 'der'] as const) {
      const p = posicionSlot(s, esc, fig);
      expect(p.x).toBeGreaterThanOrEqual(0);
      expect(p.x + fig.w).toBeLessThanOrEqual(esc.w);
      expect(p.y + fig.h).toBeLessThanOrEqual(esc.h);
    }
    expect(posicionSlot('der', esc, fig).x).toBeLessThan(posicionSlot('der', { w: 800, h: 380 }, fig).x);
  });
  it('limitar recorta lo que se sale', () => {
    expect(limitar({ x: 900, y: 900 }, esc, fig)).toEqual({ x: esc.w - fig.w - 6, y: esc.h - fig.h });
    expect(limitar({ x: -50, y: -9 }, esc, fig)).toEqual({ x: 6, y: 0 });
  });
  it('escenario más pequeño que la figura no produce valores negativos', () => {
    const p = limitar({ x: 0, y: 0 }, { w: 100, h: 100 }, fig);
    expect(p.x).toBeGreaterThanOrEqual(0);
    expect(p.y).toBeGreaterThanOrEqual(0);
  });
  it('entra desde fuera del borde izquierdo', () => {
    expect(entradaFuera(esc, fig).x + fig.w).toBeLessThan(0);
  });
  it('caminata: duración acotada', () => {
    expect(duracionCaminata(10)).toBe(0.5);
    expect(duracionCaminata(280)).toBe(2);
    expect(duracionCaminata(5000)).toBe(2.4);
  });
});

describe('globo de texto', () => {
  const globo = { w: 300, h: 110 };
  it('a la derecha si la figura está a la izquierda y cabe', () => {
    const f = { ...posicionSlot('izq', esc, fig), ...fig };
    expect(ubicarGlobo(f, globo, esc).lado).toBe('der');
  });
  it('a la izquierda si la figura está en el borde derecho (el brazo señala hacia la derecha)', () => {
    const f = { ...posicionSlot('der', esc, fig), ...fig };
    const g = ubicarGlobo(f, globo, esc);
    expect(g.lado).toBe('izq');
    expect(g.x + globo.w).toBeLessThanOrEqual(f.x);
  });
  it('arriba si a los lados no cabe', () => {
    const ancho = { w: 360, h: 100 };
    const f = { x: 200, y: 160, ...fig };
    const g = ubicarGlobo(f, ancho, { w: 520, h: 400 });
    expect(g.lado).toBe('arriba');
    expect(g.y + ancho.h).toBeLessThanOrEqual(f.y);
  });
  it('siempre dentro del escenario aunque no haya sitio', () => {
    const f = { x: 100, y: 10, ...fig };
    const g = ubicarGlobo(f, { w: 480, h: 200 }, { w: 520, h: 380 });
    expect(g.x).toBeGreaterThanOrEqual(0);
    expect(g.y).toBeGreaterThanOrEqual(0);
    expect(g.x + 480).toBeLessThanOrEqual(520);
  });
});

describe('anguloSenalar', () => {
  it('objetivo a la derecha a la altura del hombro: brazo derecho casi horizontal', () => {
    const s = anguloSenalar({ x: 0, y: 0 }, { x: 300, y: 0 });
    expect(s.lado).toBe('d');
    expect(s.grados).toBeCloseTo(-90, 0);
  });
  it('objetivo a la izquierda usa el otro brazo', () => {
    expect(anguloSenalar({ x: 0, y: 0 }, { x: -300, y: 0 })).toMatchObject({ lado: 'i' });
  });
  it('se limita a un rango natural', () => {
    expect(anguloSenalar({ x: 0, y: 0 }, { x: 10, y: 500 }).grados).toBe(-40);
    expect(anguloSenalar({ x: 0, y: 0 }, { x: 10, y: -500 }).grados).toBe(-125);
  });
});
