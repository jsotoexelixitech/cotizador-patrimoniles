import { motion, useReducedMotion } from 'motion/react';

/** Check que se dibuja de un trazo al aparecer (pasos cumplidos, opción elegida, acción lograda). Decorativo. */
export function CheckTrazado({ size = 16, grosor = 3, retraso = 0 }: { size?: number; grosor?: number; retraso?: number }) {
  const quieto = useReducedMotion();
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={grosor} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <motion.path d="M5 12.6l4.6 4.6L19 7.4" initial={quieto ? false : { pathLength: 0, opacity: 0 }} animate={{ pathLength: 1, opacity: 1 }}
        transition={{ pathLength: { duration: 0.3, delay: retraso, ease: 'easeOut' }, opacity: { duration: 0.01, delay: retraso } }} />
    </svg>
  );
}
