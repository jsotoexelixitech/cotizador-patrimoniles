import type { IdPantalla } from './pantallas';

/**
 * Lógica pura del Raymundo animado (sin DOM ni GSAP): qué hace en cada pantalla o evento, dónde se para y dónde va su globo.
 * Todo se calcula en coordenadas de la columna izquierda (el «escenario») para que nunca invada la columna derecha.
 */
export type Slot = 'izq' | 'centro' | 'der';
export type Gesto = 'ninguno' | 'senalar' | 'celebrar';

export interface PlanPantalla {
  /** Dónde se para al llegar. */
  slot: Slot;
  /** Qué hace al llegar. */
  gesto: Gesto;
  /** Selectores (el primero visible gana) del elemento de la columna derecha hacia el que señala. */
  objetivo: string[];
}

const CAMPOS = ['.gf-cont input:not([type="hidden"]):not([type="checkbox"])', '.gf-cont textarea', '.gf-cont select', '.gf-cont [role="slider"]'];
const OPCIONES = ['.gf-cont [role="radiogroup"]', '.gf-cont .cmp', '.gf-cont .el'];

/** Un destino por pantalla: alterna posiciones para que cambiar de pantalla siempre se note como una caminata corta. */
export const PLAN_PANTALLA: Record<IdPantalla, PlanPantalla> = {
  producto: { slot: 'der', gesto: 'senalar', objetivo: ['.gf-cont [role="radiogroup"]', '.gf-cont button'] },
  modo: { slot: 'centro', gesto: 'senalar', objetivo: OPCIONES },
  identidad: { slot: 'der', gesto: 'senalar', objetivo: CAMPOS },
  contacto: { slot: 'centro', gesto: 'senalar', objetivo: CAMPOS },
  elabora: { slot: 'der', gesto: 'senalar', objetivo: CAMPOS },
  fianza: { slot: 'centro', gesto: 'senalar', objetivo: OPCIONES },
  clase: { slot: 'der', gesto: 'senalar', objetivo: [...OPCIONES, ...CAMPOS] },
  actividad: { slot: 'centro', gesto: 'senalar', objetivo: CAMPOS },
  'clase-rc': { slot: 'der', gesto: 'senalar', objetivo: [...OPCIONES, ...CAMPOS] },
  nomina: { slot: 'centro', gesto: 'senalar', objetivo: CAMPOS },
  riesgo: { slot: 'der', gesto: 'senalar', objetivo: CAMPOS },
  suma: { slot: 'centro', gesto: 'senalar', objetivo: CAMPOS },
  opcion: { slot: 'centro', gesto: 'senalar', objetivo: OPCIONES },
  'suma-rc': { slot: 'der', gesto: 'senalar', objetivo: CAMPOS },
  patronal: { slot: 'centro', gesto: 'senalar', objetivo: OPCIONES },
  empresarial: { slot: 'der', gesto: 'senalar', objetivo: OPCIONES },
  planes: { slot: 'centro', gesto: 'senalar', objetivo: OPCIONES },
  combo: { slot: 'der', gesto: 'senalar', objetivo: ['.gf-cont input[type="checkbox"]', ...CAMPOS] },
  resumen: { slot: 'centro', gesto: 'celebrar', objetivo: ['.gf-cont .rc__prima', '.gf-cont'] },
};

export type Evento =
  | { t: 'pantalla'; id: IdPantalla; primera: boolean }
  | { t: 'eleccion' }
  | { t: 'falta' };

export type Paso = 'saludar' | 'senalar' | 'celebrar' | 'celebrar-breve' | 'dudar';

export interface Accion {
  /** Llega desde fuera de la pantalla (primera entrada). */
  llegaDeFuera: boolean;
  /** Hacia dónde camina; null = se queda donde está. */
  camina: Slot | null;
  /** Gestos en orden. */
  pasos: Paso[];
  /** Selectores del objetivo cuando hay que señalar. */
  objetivo: string[];
}

/** Máquina de estados: qué le toca hacer a Raymundo ante cada evento. */
export function accionPara(ev: Evento, slotActual: Slot | null): Accion {
  if (ev.t === 'eleccion') return { llegaDeFuera: false, camina: null, pasos: ['celebrar-breve'], objetivo: [] };
  if (ev.t === 'falta') return { llegaDeFuera: false, camina: null, pasos: ['dudar'], objetivo: [] };
  const plan = PLAN_PANTALLA[ev.id];
  const pasos: Paso[] = [];
  if (ev.primera) pasos.push('saludar');
  if (plan.gesto === 'senalar') pasos.push('senalar');
  if (plan.gesto === 'celebrar') pasos.push('celebrar');
  return {
    llegaDeFuera: ev.primera,
    camina: ev.primera || plan.slot !== slotActual ? plan.slot : null,
    pasos,
    objetivo: plan.objetivo,
  };
}

export interface Caja { w: number; h: number }
export interface Punto { x: number; y: number }
export interface Rect extends Punto, Caja {}

export const PROPORCION_FIGURA = 220 / 400;
const MARGEN = 6;

/** Tamaño de la figura: 220–280 px de alto en escritorio según el alto de la ventana; 190 px (se ven ~120) en móvil. */
export function tamanoFigura(altoVentana: number, escritorio: boolean): Caja {
  const h = escritorio ? Math.min(280, Math.max(220, Math.round(altoVentana * 0.34))) : 190;
  return { w: Math.round(h * PROPORCION_FIGURA), h };
}

/** Mantiene la figura dentro del escenario (zona segura): nunca sale de la columna ni cruza a la derecha. */
export function limitar(p: Punto, escenario: Caja, fig: Caja, margen = MARGEN): Punto {
  const maxX = Math.max(margen, escenario.w - fig.w - margen);
  const maxY = Math.max(0, escenario.h - fig.h);
  return { x: Math.min(maxX, Math.max(margen, p.x)), y: Math.min(maxY, Math.max(0, p.y)) };
}

/** Esquina superior izquierda de la figura para cada posición del escenario (los pies apoyan en el borde inferior). */
export function posicionSlot(slot: Slot, escenario: Caja, fig: Caja): Punto {
  const y = escenario.h - fig.h - 2;
  const x = slot === 'izq' ? MARGEN : slot === 'der' ? escenario.w - fig.w - MARGEN : (escenario.w - fig.w) / 2;
  return limitar({ x, y }, escenario, fig);
}

/** Punto de partida al llegar de fuera: justo fuera del borde izquierdo del escenario. */
export const entradaFuera = (escenario: Caja, fig: Caja): Punto => ({ x: -fig.w - 30, y: posicionSlot('izq', escenario, fig).y });

/** Segundos que tarda en caminar una distancia (~140 px/s, entre 0,5 y 2,4 s). */
export const duracionCaminata = (dist: number): number => Math.min(2.4, Math.max(0.5, Math.abs(dist) / 140));

export interface Globo { lado: 'izq' | 'der' | 'arriba'; x: number; y: number; cola: number }

/**
 * Ubica el globo junto a la cabeza: al lado donde haya más sitio (nunca encima del brazo que señala, que va a la altura del hombro),
 * o arriba si a los lados no cabe. Siempre se limita al escenario. `cola` es la posición (px) de la colita sobre el borde cercano a la cabeza.
 */
export function ubicarGlobo(fig: Rect, globo: Caja, escenario: Caja, hueco = 10): Globo {
  const cx = fig.x + fig.w / 2;
  const cabezaY = fig.y + fig.h * 0.17;
  const derecha = escenario.w - (fig.x + fig.w) - hueco;
  const izquierda = fig.x - hueco;
  const primero: 'der' | 'izq' = cx <= escenario.w / 2 ? 'der' : 'izq';
  const orden: Array<'der' | 'izq'> = primero === 'der' ? ['der', 'izq'] : ['izq', 'der'];
  const cabe = (l: 'der' | 'izq') => (l === 'der' ? derecha : izquierda) >= globo.w;
  const lado = orden.find(cabe);
  const acota = (v: number, max: number) => Math.min(Math.max(0, max), Math.max(0, v));
  if (lado) {
    const y = acota(fig.y + fig.h * 0.26 - globo.h, escenario.h - globo.h);
    const x = lado === 'der' ? fig.x + fig.w + hueco : fig.x - hueco - globo.w;
    return { lado, x, y, cola: Math.min(globo.h - 18, Math.max(18, cabezaY - y)) };
  }
  if (fig.y >= globo.h + hueco) {
    const x = acota(cx - globo.w / 2, escenario.w - globo.w);
    return { lado: 'arriba', x, y: fig.y - globo.h - hueco, cola: Math.min(globo.w - 18, Math.max(18, cx - x)) };
  }
  // Sin espacio en ningún lado: el globo se queda en el lado con más sitio, recortado al escenario, y la figura sigue visible.
  const mejor: 'der' | 'izq' = derecha >= izquierda ? 'der' : 'izq';
  const x = acota(mejor === 'der' ? fig.x + fig.w + hueco : fig.x - hueco - globo.w, escenario.w - globo.w);
  const y = acota(fig.y + fig.h * 0.26 - globo.h, escenario.h - globo.h);
  return { lado: mejor, x, y, cola: Math.min(globo.h - 18, Math.max(18, cabezaY - y)) };
}

export interface Senal { lado: 'i' | 'd'; grados: number }

/**
 * Giro del brazo (grados SVG, horario positivo, 0 = colgando) para apuntar del hombro al objetivo. El brazo derecho de la figura
 * apunta hacia la derecha de la pantalla (giro negativo) y el izquierdo hacia la izquierda; el ángulo se limita a un rango natural.
 */
export function anguloSenalar(desde: Punto, hasta: Punto): Senal {
  const dx = hasta.x - desde.x;
  const dy = hasta.y - desde.y;
  const g = (Math.atan2(-dx, dy) * 180) / Math.PI;
  if (dx >= 0) return { lado: 'd', grados: Math.min(-40, Math.max(-125, g)) };
  return { lado: 'i', grados: Math.max(40, Math.min(125, g)) };
}
