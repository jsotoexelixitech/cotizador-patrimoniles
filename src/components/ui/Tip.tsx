import type { ReactNode } from 'react';
import * as Tooltip from '@radix-ui/react-tooltip';
import { Info } from 'lucide-react';

/** Ayuda contextual: ícono «i» con tooltip accesible (foco y hover). */
export function Tip({ children, etiqueta = 'Ayuda' }: { children: ReactNode; etiqueta?: string }) {
  return (
    <Tooltip.Root>
      <Tooltip.Trigger asChild>
        <button type="button" className="lm-tip-btn" aria-label={etiqueta}><Info size={15} /></button>
      </Tooltip.Trigger>
      <Tooltip.Portal>
        <Tooltip.Content className="lm-tip" sideOffset={6} collisionPadding={12}>{children}</Tooltip.Content>
      </Tooltip.Portal>
    </Tooltip.Root>
  );
}

/** Tooltip sobre cualquier disparador (botones de ícono). */
export function ConTip({ texto, children }: { texto: string; children: ReactNode }) {
  return (
    <Tooltip.Root>
      <Tooltip.Trigger asChild>{children}</Tooltip.Trigger>
      <Tooltip.Portal><Tooltip.Content className="lm-tip" sideOffset={6} collisionPadding={12}>{texto}</Tooltip.Content></Tooltip.Portal>
    </Tooltip.Root>
  );
}
