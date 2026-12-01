import { useMemo } from 'react';
import { motion, useReducedMotion } from 'motion/react';

const COLORES = ['#FFFFFF', '#2E6DBF', '#E84F51', '#663AF3', '#ACACAC', '#F6D9A8'];

/**
 * Celebración de marca: estallido único desde el sello, con rombos (isotipo), círculos y cintas en los colores del
 * manual. Decorativa; no se pinta con prefers-reduced-motion.
 */
export function Confeti({ cantidad = 46 }: { cantidad?: number }) {
  const reducido = useReducedMotion();
  const piezas = useMemo(() => Array.from({ length: cantidad }, (_, k) => {
    const ang = (k / cantidad) * Math.PI * 2 + Math.random() * 0.5;
    const dist = 140 + Math.random() * 300;
    return {
      k, x: Math.cos(ang) * dist, y: Math.sin(ang) * dist * 0.62, giro: (Math.random() - 0.5) * 720, color: COLORES[k % COLORES.length],
      forma: k % 3, tam: 7 + Math.random() * 7, d: 1.5 + Math.random() * 1.1, r: Math.random() * 0.18,
    };
  }), [cantidad]);
  if (reducido) return null;
  return (
    <div className="lm-confeti no-imprimir" aria-hidden="true">
      {piezas.map((p) => (
        <motion.i key={p.k}
          style={{ width: p.forma === 2 ? p.tam * 0.45 : p.tam, height: p.forma === 2 ? p.tam * 1.7 : p.tam, background: p.color, borderRadius: p.forma === 1 ? '50%' : 2 }}
          initial={{ x: 0, y: 0, opacity: 0, scale: 0.3, rotate: p.forma === 0 ? 45 : 0 }}
          animate={{ x: p.x, y: [0, p.y - 40, p.y + 220], opacity: [0, 1, 1, 0], scale: [0.3, 1, 1, 0.8], rotate: p.giro + (p.forma === 0 ? 45 : 0) }}
          transition={{ duration: p.d + 0.9, delay: 0.25 + p.r, ease: [0.16, 0.8, 0.3, 1] }} />
      ))}
    </div>
  );
}
