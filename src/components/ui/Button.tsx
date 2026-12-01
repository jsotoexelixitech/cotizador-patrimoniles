import type { ButtonHTMLAttributes } from 'react';
import { cn } from '../../lib/utils';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'success';
  size?: 'sm' | 'md' | 'lg';
}

/** Botón de marca La Mundial: alto mínimo 44–48 px, brillo al pasar el cursor y pulsación con rebote. */
export function Button({
  variant = 'primary',
  size = 'md',
  className,
  children,
  ...props
}: ButtonProps) {
  return (
    <button
      {...props}
      type={props.type ?? 'button'}
      className={cn('lm-btn', `lm-btn--${variant}`, size === 'sm' && 'lm-btn--sm', className)}
    >
      {children}
    </button>
  );
}
