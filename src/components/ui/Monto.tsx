import NumberFlow from '@number-flow/react';

/**
 * Importe animado dígito a dígito (NumberFlow). Mismo formato que `importe()` (es-VE, 2 decimales): solo cambia cómo se
 * pinta, no el valor. Respeta prefers-reduced-motion.
 */
export function Monto({ valor, moneda, decimales = 2, className }: { valor: number; moneda?: string; decimales?: number; className?: string }) {
  return (
    <span className={className}>
      {moneda && <small>{moneda}</small>}
      <NumberFlow value={valor} locales="es-VE" format={{ minimumFractionDigits: decimales, maximumFractionDigits: decimales }} />
    </span>
  );
}
