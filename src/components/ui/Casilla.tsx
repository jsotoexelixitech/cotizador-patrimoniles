import type { ReactNode } from 'react';
import { Check } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';

/** Casilla tipo tarjeta (checkbox nativo oculto, accesible con teclado) con marca animada. */
export function Casilla({ checked, onChange, children, detalle, disabled }: {
  checked: boolean; onChange: (v: boolean) => void; children: ReactNode; detalle?: string; disabled?: boolean;
}) {
  return (
    <label className="cs" data-on={checked}>
      <input type="checkbox" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      <span className="cs__caja" aria-hidden="true">
        <AnimatePresence>{checked && (
          <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }} transition={{ type: 'spring', stiffness: 600, damping: 28 }}><Check size={14} strokeWidth={3.2} /></motion.span>
        )}</AnimatePresence>
      </span>
      <span className="text-[0.92rem] text-[#3A3F58] leading-snug">
        {children}
        {detalle && <span className="block text-[0.82rem] text-slate-500 mt-0.5">{detalle}</span>}
      </span>
    </label>
  );
}
