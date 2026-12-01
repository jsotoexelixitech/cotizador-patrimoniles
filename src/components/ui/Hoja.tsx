import type { ReactNode } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { X } from 'lucide-react';

/** Hoja lateral (escritorio) o inferior (móvil) sobre Radix Dialog: foco atrapado, Esc y clic fuera cierran. */
export function Hoja({ abierta, onCerrar, titulo, descripcion, children, pie, lado = 'lado' }: {
  abierta: boolean; onCerrar: () => void; titulo: ReactNode; descripcion?: ReactNode; children: ReactNode; pie?: ReactNode; lado?: 'lado' | 'abajo';
}) {
  return (
    <Dialog.Root open={abierta} onOpenChange={(o) => { if (!o) onCerrar(); }}>
      <Dialog.Portal>
        <Dialog.Overlay className="hj-fondo no-imprimir" />
        <Dialog.Content className={`hj hj--${lado} no-imprimir`} aria-describedby={undefined}>
          <div className="hj__cab">
            <div className="min-w-0">
              <Dialog.Title className="font-display font-bold text-[1.25rem] text-[#0F1A5A] leading-snug">{titulo}</Dialog.Title>
              {descripcion && <div className="text-[0.9rem] text-slate-500 mt-1">{descripcion}</div>}
            </div>
            <Dialog.Close className="ap-icono-btn" aria-label="Cerrar"><X size={20} /></Dialog.Close>
          </div>
          <div className="hj__cuerpo">{children}</div>
          {pie && <div className="hj__pie">{pie}</div>}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
