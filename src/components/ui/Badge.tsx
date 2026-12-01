import type { ReactNode } from 'react';
import { cn } from '../../lib/utils';

export function Badge({
  children,
  tone = 'indigo',
  className,
}: {
  children: ReactNode;
  tone?: 'indigo' | 'success' | 'warn';
  className?: string;
}) {
  const tones = {
    indigo: 'text-[#14267A] bg-[#E7ECFB] ring-[#C5D0F2]',
    success: 'text-[#0A6040] bg-[#DDF5EA] ring-[#A9E2C8]',
    warn: 'text-[#7A4A00] bg-[#FFF0D1] ring-[#F2D28D]',
  };

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 text-[0.6rem] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full ring-1',
        tones[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}
