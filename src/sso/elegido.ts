// Intermediario que el usuario TÉCNICO eligió en pantalla (solo presentación y armado del body). Módulo puro y sin
// React: lo leen los armadores de emisión (tarifas/) y la tienda de sesión. El servidor del cotizador lo valida y decide
// (servidor/intermediarios.ts): de un no técnico se ignora, y uno inexistente o inactivo se rechaza con 400.
import { CAMPO_PRODUCTOR_ELEGIDO, type IntermediarioElegido } from './actor';

let actual: IntermediarioElegido | null = null;
const oyentes = new Set<() => void>();

export const intermediarioElegido = (): IntermediarioElegido | null => actual;

export function elegirIntermediario(v: IntermediarioElegido | null): void {
  if (actual?.cproductor === v?.cproductor && actual?.nombre === v?.nombre) return;
  actual = v;
  oyentes.forEach((f) => f());
}

export function suscribirElegido(f: () => void): () => void {
  oyentes.add(f);
  return () => { oyentes.delete(f); };
}

/** Fragmento del body de emisión: `productor_elegido` solo si hay elección (si no, el body queda igual que siempre). */
export const campoProductorElegido = (): { [CAMPO_PRODUCTOR_ELEGIDO]?: number } =>
  actual ? { [CAMPO_PRODUCTOR_ELEGIDO]: actual.cproductor } : {};
