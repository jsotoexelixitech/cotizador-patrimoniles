/**
 * Lógica pura de la escena animada del asistente (solo presentación): qué tipo de local se dibuja según la clase de riesgo
 * elegida, cuánto crece el escudo con la suma asegurada y qué ícono lleva cada cobertura. No calcula primas ni toca datos.
 */
export type VarianteLocal = 'general' | 'oficina' | 'comercio' | 'servicios' | 'salud' | 'industria';
export type TipoEscena = 'negocio' | 'equipo';

/** RC General: clases del parámetro `rcg.clases` (por posición: oficinas, comercios, hoteles/restaurantes, academias/hospitales, industrias). */
const RCG: VarianteLocal[] = ['oficina', 'comercio', 'servicios', 'salud', 'industria'];
/** RC Patronal/Empresarial: clases comunes de la tarifa (por posición). */
const RC: VarianteLocal[] = ['servicios', 'oficina', 'comercio', 'industria', 'industria', 'comercio', 'industria', 'industria', 'industria', 'industria', 'industria'];

export function varianteRcg(clase: number): VarianteLocal {
  return RCG[clase] ?? 'general';
}
export function varianteRc(clase: number | null): VarianteLocal {
  return clase == null ? 'general' : RC[clase] ?? 'general';
}

/** Escala del escudo (0,82 – 1,3) según la suma asegurada, en escala logarítmica entre el mínimo y el máximo; sin dato, 1. */
export function escalaEscudo(suma: number | null, min = 5000, max = 1_000_000): number {
  if (suma == null || !Number.isFinite(suma) || suma <= 0 || max <= min) return 1;
  const t = Math.min(1, Math.max(0, (Math.log(suma) - Math.log(min)) / (Math.log(max) - Math.log(min))));
  return Math.round((0.82 + t * 0.48) * 1000) / 1000;
}

export type Glifo = 'persona' | 'medica' | 'predio' | 'defensa' | 'auto' | 'fuego' | 'contrato' | 'dinero' | 'escudo'
  | 'vecinos' | 'agua' | 'vigilante' | 'evento' | 'alimentos' | 'ambiente' | 'ascensor' | 'aviso' | 'contratista' | 'cruzada';
const GLIFOS: [RegExp, Glifo][] = [
  [/vecino/i, 'vecinos'],
  [/agua/i, 'agua'],
  [/vigilan/i, 'vigilante'],
  [/evento|social|deport/i, 'evento'],
  [/aliment|bebida/i, 'alimentos'],
  [/ambient|contamin/i, 'ambiente'],
  [/ascensor|gr[uú]a|montacarga/i, 'ascensor'],
  [/aviso|valla|luminos/i, 'aviso'],
  [/contratista|subcontrat/i, 'contratista'],
  [/cruzada/i, 'cruzada'],
  [/m[eé]dic|hernia|salud|gastos/i, 'medica'],
  [/defensa|legal|jur[ií]d/i, 'defensa'],
  [/trabajador|patron|empleador|negligencia|laboral|personal/i, 'persona'],
  [/veh[ií]cul|auto|transport|carga|flota/i, 'auto'],
  [/incendio|explosi|fuego/i, 'fuego'],
  [/contrat|adjudicad|obra/i, 'contrato'],
  [/predio|operacion|local|inmueble|arrend|propiedad/i, 'predio'],
  [/pecuni|econ[oó]mic|lucro|multa|perjuicio|prima/i, 'dinero'],
];
export const glifoDe = (cobertura: string): Glifo => GLIFOS.find(([re]) => re.test(cobertura))?.[1] ?? 'escudo';

/** Posiciones (en % del ancho/alto de la escena) de los íconos alrededor del escudo, de dentro hacia fuera. */
export const MAX_ICONOS = 12;
export function posicionesIconos(n: number, escala: number): { x: number; y: number }[] {
  const cx = 74, cy = 48; // centro del escudo
  const out: { x: number; y: number }[] = [];
  const anillos = [{ r: 27, cuantos: 6 }, { r: 40, cuantos: 7 }];
  let k = 0;
  for (const [ia, a] of anillos.entries()) {
    for (let i = 0; i < a.cuantos && k < n; i++, k++) {
      // Arco superior y laterales (de 160° a -25°): la parte baja queda libre para la burbuja de Raymundo.
      const ang = (160 - (i * 185) / Math.max(1, a.cuantos - 1) + (ia ? 0 : 0)) * (Math.PI / 180);
      const rr = a.r * (0.75 + escala * 0.25);
      out.push({ x: Math.min(94, Math.max(5, cx + Math.cos(ang) * rr * 0.58)), y: Math.min(70, Math.max(8, cy - Math.sin(ang) * rr)) });
    }
  }
  return out;
}
