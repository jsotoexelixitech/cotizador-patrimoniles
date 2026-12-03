import type { ReactNode } from 'react';
import * as Tooltip from '@radix-ui/react-tooltip';
import { Info } from 'lucide-react';

/** Entrada y salida por clases (tw-animate-css): aparece desde el lado del disparador y se retira sin estorbar. */
const TIP = 'lm-tip animate-in fade-in zoom-in-95 duration-150 data-[side=bottom]:slide-in-from-top-1 data-[side=top]:slide-in-from-bottom-1 data-[side=left]:slide-in-from-right-1 data-[side=right]:slide-in-from-left-1 data-[state=closed]:animate-out data-[state=closed]:fade-out data-[state=closed]:zoom-out-95';

/** Ayuda contextual: ícono «i» con tooltip accesible (foco y hover). */
export function Tip({ children, etiqueta = 'Ayuda' }: { children: ReactNode; etiqueta?: string }) {
  return (
    <Tooltip.Root>
      <Tooltip.Trigger asChild>
        <button type="button" className="lm-tip-btn" aria-label={etiqueta}><Info size={15} /></button>
      </Tooltip.Trigger>
      <Tooltip.Portal>
        <Tooltip.Content className={TIP} sideOffset={6} collisionPadding={12}>{children}</Tooltip.Content>
      </Tooltip.Portal>
    </Tooltip.Root>
  );
}

/** Tooltip sobre cualquier disparador (botones de ícono). */
export function ConTip({ texto, children }: { texto: string; children: ReactNode }) {
  return (
    <Tooltip.Root>
      <Tooltip.Trigger asChild>{children}</Tooltip.Trigger>
      <Tooltip.Portal><Tooltip.Content className={TIP} sideOffset={6} collisionPadding={12}>{texto}</Tooltip.Content></Tooltip.Portal>
    </Tooltip.Root>
  );
}
