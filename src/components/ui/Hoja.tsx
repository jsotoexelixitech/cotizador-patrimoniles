import { useEffect, useRef, useState, type ReactNode } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';

const MOVIL = '(max-width: 767px)';
function useMovil(): boolean {
  const [m, setM] = useState(() => typeof window !== 'undefined' && !!window.matchMedia?.(MOVIL).matches);
  useEffect(() => {
    const mq = window.matchMedia?.(MOVIL);
    if (!mq) return;
    const fn = () => setM(mq.matches);
    mq.addEventListener?.('change', fn);
    return () => mq.removeEventListener?.('change', fn);
  }, []);
  return m;
}

/**
 * Hoja lateral (escritorio) o inferior (móvil) sobre Radix Dialog: foco atrapado, Esc y clic fuera cierran.
 * Entra con resorte (motion) y sale rápido; mientras sale conserva su último contenido para no vaciarse a la vista.
 */
export function Hoja({ abierta, onCerrar, titulo, descripcion, children, pie, lado = 'lado', ancho = 'md' }: {
  abierta: boolean; onCerrar: () => void; titulo: ReactNode; descripcion?: ReactNode; children: ReactNode; pie?: ReactNode; lado?: 'lado' | 'abajo';
  /** lg: hoja ancha para tablas y pestañas (solo escritorio). */
  ancho?: 'md' | 'lg';
}) {
  const movil = useMovil();
  const vista = { titulo, descripcion, children, pie };
  const ultima = useRef(vista);
  if (abierta) ultima.current = vista;
  const v = abierta ? vista : ultima.current;
  const desdeAbajo = lado === 'abajo' || movil;
  const fuera = desdeAbajo ? { y: '100%' } : { x: '100%' };
  return (
    <Dialog.Root open={abierta} onOpenChange={(o) => { if (!o) onCerrar(); }}>
      <AnimatePresence>
        {abierta && (
          <Dialog.Portal forceMount>
            <Dialog.Overlay asChild forceMount>
              <motion.div className="hj-fondo no-imprimir" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }} />
            </Dialog.Overlay>
            <Dialog.Content asChild forceMount aria-describedby={undefined}>
              <motion.div className={`hj hj--${lado} no-imprimir`} data-ancho={ancho} initial={fuera} animate={{ x: 0, y: 0 }} exit={{ ...fuera, transition: { duration: 0.2, ease: 'easeIn' } }}
                transition={{ type: 'spring', stiffness: 340, damping: 34, mass: 0.9 }}>
                <div className="hj__cab">
                  <div className="min-w-0">
                    <Dialog.Title className="font-display font-bold text-[1.25rem] text-[#0F1A5A] leading-snug">{v.titulo}</Dialog.Title>
                    {v.descripcion && <div className="text-[0.9rem] text-slate-500 mt-1">{v.descripcion}</div>}
                  </div>
                  <Dialog.Close className="ap-icono-btn" aria-label="Cerrar"><X size={20} /></Dialog.Close>
                </div>
                <div className="hj__cuerpo">{v.children}</div>
                {v.pie && <div className="hj__pie">{v.pie}</div>}
              </motion.div>
            </Dialog.Content>
          </Dialog.Portal>
        )}
      </AnimatePresence>
    </Dialog.Root>
  );
}
