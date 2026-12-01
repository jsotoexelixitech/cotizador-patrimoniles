import { useMemo } from 'react';

const COLORES = ['#0F1A5A', '#2E6DBF', '#E84F51', '#663AF3', '#ACACAC', '#F6D9A8'];

/** Celebración sutil de marca (papelitos que caen una sola vez). Oculta con prefers-reduced-motion. Decorativa. */
export function Confeti({ cantidad = 38 }: { cantidad?: number }) {
  const piezas = useMemo(() => Array.from({ length: cantidad }, (_, k) => ({
    k,
    left: Math.random() * 100,
    color: COLORES[k % COLORES.length],
    d: 2.2 + Math.random() * 1.6,
    r: Math.random() * 0.6,
    x: `${(Math.random() - 0.5) * 220}px`,
    g: `${360 + Math.random() * 540}deg`,
  })), [cantidad]);
  return (
    <div className="lm-confeti no-imprimir" aria-hidden="true">
      {piezas.map((p) => (
        <i key={p.k} style={{ left: `${p.left}%`, background: p.color, ['--d' as string]: `${p.d}s`, ['--r' as string]: `${p.r}s`, ['--x' as string]: p.x, ['--g' as string]: p.g }} />
      ))}
    </div>
  );
}
