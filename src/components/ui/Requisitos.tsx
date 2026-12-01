import { Check } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';

export interface Requisito { ok: boolean; texto: string }

/** Lista de requisitos del pago o la emisión: cada uno se marca al cumplirse. */
export function Requisitos({ items, titulo = 'Requisitos' }: { items: Requisito[]; titulo?: string }) {
  const listos = items.filter((i) => i.ok).length;
  return (
    <div>
      <p className="lm-sub flex items-center justify-between gap-3"><span>{titulo}</span><span className="tabular-nums normal-case tracking-normal">{listos} de {items.length}</span></p>
      <ul className="rq mt-3">
        {items.map((i) => (
          <li key={i.texto} data-ok={i.ok}>
            <span className="rq__m" aria-hidden="true">
              <AnimatePresence>{i.ok && <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }} transition={{ type: 'spring', stiffness: 600, damping: 26 }}><Check size={13} strokeWidth={3.2} /></motion.span>}</AnimatePresence>
            </span>
            <span>{i.texto}<span className="sr-only">{i.ok ? ' (listo)' : ' (pendiente)'}</span></span>
          </li>
        ))}
      </ul>
    </div>
  );
}
