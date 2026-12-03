import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { Loader2 } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { cn } from '../../lib/utils';
import { CheckTrazado } from './CheckTrazado';

export type EstadoBoton = 'reposo' | 'cargando' | 'exito';

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'success';
  size?: 'sm' | 'md' | 'lg';
  /** reposo → cargando (giro) → exito (check que se dibuja, un instante) → reposo. Solo cambia cómo se pinta. */
  estado?: EstadoBoton;
  icono?: ReactNode;
}

/**
 * Botón de marca con estado: el ícono se releva (acción → giro de carga → check trazado) sin mover el texto.
 * Mientras carga queda deshabilitado, igual que antes; el clic nunca espera a una animación.
 */
export function BotonEstado({ variant = 'primary', size = 'md', estado = 'reposo', icono, className, children, disabled, ...props }: Props) {
  const dibujo = estado === 'cargando' ? <Loader2 size={16} className="animate-spin" /> : estado === 'exito' ? <CheckTrazado size={17} /> : icono;
  return (
    <button {...props} type={props.type ?? 'button'} disabled={disabled || estado === 'cargando'} data-estado={estado} aria-busy={estado === 'cargando' || undefined}
      className={cn('lm-btn', `lm-btn--${variant}`, size === 'sm' && 'lm-btn--sm', className)}>
      <AnimatePresence mode="popLayout" initial={false}>
        {dibujo && (
          <motion.span key={estado} className="inline-flex" aria-hidden="true"
            initial={{ opacity: 0, scale: 0.4 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.4 }} transition={{ type: 'spring', stiffness: 520, damping: 28 }}>
            {dibujo}
          </motion.span>
        )}
      </AnimatePresence>
      {children}
    </button>
  );
}
