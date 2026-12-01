import type { CSSProperties, ElementType, ReactNode } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { CheckTrazado } from './CheckTrazado';

/** Orden de entrada escalonada de un bloque dentro de la pantalla (solo visual; CSS, ver .gf en sistema.css). */
export const entra = (i: number) => ({ 'data-en': '', style: { '--en': i } as CSSProperties });

/** Grupo de tarjetas de elección única (radiogroup): una decisión por pantalla. */
export function Elecciones({ etiqueta, columnas = 2, children }: { etiqueta: string; columnas?: 1 | 2 | 3; children: ReactNode }) {
  return <div className="el" role="radiogroup" aria-label={etiqueta} data-cols={columnas}>{children}</div>;
}

/**
 * Tarjeta grande de elección con ícono. Al elegirla salta con resorte y dibuja su check; quien la usa decide si además
 * avanza sola (el clic nunca espera a la animación).
 */
export function Eleccion({ activa, onElegir, Icon, arte, titulo, detalle, pie, i = 0, disabled }: {
  activa: boolean; onElegir: () => void; Icon?: ElementType; arte?: ReactNode; titulo: ReactNode; detalle?: ReactNode; pie?: ReactNode; i?: number; disabled?: boolean;
}) {
  return (
    <div className="el__c" {...entra(i)}>
      <motion.button type="button" role="radio" aria-checked={activa} data-activa={activa} disabled={disabled} className="el__t" onClick={onElegir}
        whileHover={disabled ? undefined : { y: -4 }} whileTap={disabled ? undefined : { scale: 0.96 }}
        animate={{ scale: activa ? [1, 1.05, 1] : 1 }} transition={{ type: 'spring', stiffness: 460, damping: 26, scale: { duration: 0.42, ease: [0.22, 1, 0.36, 1] } }}>
        {arte && <span className="el__arte" aria-hidden="true">{arte}</span>}
        <span className="el__fila">
          {Icon && <span className="el__ico" aria-hidden="true"><Icon size={24} strokeWidth={1.9} /></span>}
          <span className="min-w-0 flex-1">
            <span className="el__tit">{titulo}</span>
            {detalle && <span className="el__det">{detalle}</span>}
          </span>
          <span className="el__marca" aria-hidden="true">
            <AnimatePresence>
              {activa && (
                <motion.span className="grid place-items-center" initial={{ scale: 0, rotate: -50 }} animate={{ scale: 1, rotate: 0 }} exit={{ scale: 0 }} transition={{ type: 'spring', stiffness: 560, damping: 22 }}>
                  <CheckTrazado size={16} grosor={3.4} retraso={0.1} />
                </motion.span>
              )}
            </AnimatePresence>
          </span>
        </span>
        {pie}
      </motion.button>
    </div>
  );
}
