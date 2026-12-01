import { createContext, useContext, useId, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import { AlertCircle } from 'lucide-react';
import { CheckTrazado } from './CheckTrazado';
import { AnimatePresence, motion } from 'motion/react';
import { cn } from '../../lib/utils';
import { Tip } from './Tip';

/** El campo comparte su id y su estado con el control: etiqueta asociada, aria-invalid y aria-describedby. */
const CampoCtx = createContext<{ id: string; error: boolean; describe?: string } | null>(null);

export function Field({ label, error, hint, tip, full, children, className, ok }: {
  label: string; error?: string; hint?: string;
  /** Campo ya válido: check sutil junto a la etiqueta (solo visual; no valida nada). */
  ok?: boolean;
  /** Ayuda larga en tooltip junto a la etiqueta. */
  tip?: ReactNode;
  full?: boolean; children: ReactNode; className?: string;
}) {
  const id = useId();
  const describe = error ? `${id}-e` : hint ? `${id}-h` : undefined;
  return (
    <div className={cn('lm-campo flex flex-col gap-2 min-w-0', full && 'sm:col-span-2', className)} data-error={!!error}>
      <span className="flex items-center gap-1">
        <label className="lm-etiqueta" htmlFor={id}>{label}</label>
        {tip && <Tip etiqueta={`Ayuda: ${label}`}>{tip}</Tip>}
        <AnimatePresence initial={false}>
          {ok && !error && (
            <motion.span key="ok" className="lm-ok" initial={{ opacity: 0, scale: 0.4 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.4 }} transition={{ type: 'spring', stiffness: 520, damping: 26 }}>
              <CheckTrazado size={12} grosor={3.6} /><span className="sr-only">Campo completo</span>
            </motion.span>
          )}
        </AnimatePresence>
      </span>
      <CampoCtx.Provider value={{ id, error: !!error, describe }}>{children}</CampoCtx.Provider>
      {hint && !error && <p id={`${id}-h`} className="lm-ayuda">{hint}</p>}
      <AnimatePresence initial={false}>
        {error && (
          <motion.div key="e" className="overflow-hidden" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}>
            {/* El mensaje desliza desde arriba (clases); la sacudida la da el control (CSS, una sola vez). */}
            <p id={`${id}-e`} role="alert" className="lm-error lm-error--entra"><AlertCircle size={15} />{error}</p>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function useCampo(props: { id?: string }) {
  const c = useContext(CampoCtx);
  return c ? { id: props.id ?? c.id, 'aria-invalid': c.error || undefined, 'aria-describedby': c.describe } : {};
}

export function Input({ className, ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...useCampo(props)} {...props} className={cn('lm-input', className)} />;
}

export function Select({ className, ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select {...useCampo(props)} {...props}
      className={cn('lm-input', 'cursor-pointer appearance-none bg-no-repeat pr-10 overflow-hidden text-ellipsis', className)}
      style={{
        backgroundImage:
          "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 24 24' fill='none' stroke='%230F1A5A' stroke-width='2.5' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpolyline points='6 9 12 15 18 9'%3E%3C/polyline%3E%3C/svg%3E\")",
        backgroundPosition: 'right 14px center',
        backgroundSize: '16px 16px',
      }}
    />
  );
}

export function Textarea({ className, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea {...useCampo(props)} {...props} className={cn('lm-input', 'resize-none', className)} />;
}

/** Id del campo para controles que no son Input/Select (p. ej. el número de IdentityInput). */
export function useIdCampo(): string | undefined {
  return useContext(CampoCtx)?.id;
}
