import { prefiereMenosMovimiento } from '../components/carga/useReducedMotion';

/**
 * Latido único (escala 1 → pico → 1) con la Web Animations API del navegador: solo transform, sin dejar estilos en
 * línea y sin sumar nada al bundle. No hace nada con prefers-reduced-motion.
 */
export function latir(el: Element | null, pico = 1.05, ms = 420): void {
  if (!el || prefiereMenosMovimiento() || typeof el.animate !== 'function') return;
  el.animate([{ transform: 'scale(1)' }, { transform: `scale(${pico})` }, { transform: 'scale(1)' }], { duration: ms, easing: 'cubic-bezier(.22, 1, .36, 1)' });
}
