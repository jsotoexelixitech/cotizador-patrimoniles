import { useId, type ReactNode } from 'react';
import * as ToggleGroup from '@radix-ui/react-toggle-group';
import { motion } from 'motion/react';
import { cn } from '../../lib/utils';

export interface OpcionSegmento<T extends string> { valor: T; etiqueta: ReactNode; deshabilitada?: boolean; titulo?: string }

/**
 * Control segmentado accesible (Radix ToggleGroup, flechas del teclado) para elegir entre pocas opciones. La pastilla
 * activa se desliza con layoutId. `chips` = variante de filtros (píldoras sueltas).
 */
export function Segmented<T extends string>({ value, onChange, opciones, etiqueta, bloque, chips, className }: {
  value: T | ''; onChange: (v: T) => void; opciones: OpcionSegmento<T>[]; etiqueta: string; bloque?: boolean; chips?: boolean; className?: string;
}) {
  const id = useId();
  return (
    <ToggleGroup.Root type="single" value={value} onValueChange={(v) => { if (v) onChange(v as T); }} aria-label={etiqueta}
      className={cn('sg', bloque && 'sg--bloque', chips && 'sg--chips', className)}>
      {opciones.map((o) => (
        <ToggleGroup.Item key={o.valor} value={o.valor} disabled={o.deshabilitada} title={o.titulo} className="sg__it">
          {value === o.valor && !chips && <motion.span layoutId={`sg-${id}`} className="sg__pastilla" transition={{ type: 'spring', stiffness: 520, damping: 40 }} />}
          {o.etiqueta}
        </ToggleGroup.Item>
      ))}
    </ToggleGroup.Root>
  );
}
