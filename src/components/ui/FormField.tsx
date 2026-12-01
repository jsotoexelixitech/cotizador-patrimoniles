import { cn } from '../../lib/utils';
import type { InputHTMLAttributes, SelectHTMLAttributes, TextareaHTMLAttributes, ReactNode } from 'react';

export function Field({
  label,
  error,
  hint,
  full,
  children,
  className,
}: {
  label: string;
  error?: string;
  hint?: string;
  full?: boolean;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('flex flex-col gap-1.5', full && 'sm:col-span-2', className)}>
      <label className="lm-etiqueta">{label}</label>
      {children}
      {hint && !error && <p className="text-[0.72rem] text-slate-500">{hint}</p>}
      {error && (
        <p className="text-[0.82rem] text-[#B4232F] font-semibold flex items-center gap-1.5 estado-error">
          <span className="w-1.5 h-1.5 rounded-full bg-[#B4232F]" />
          {error}
        </p>
      )}
    </div>
  );
}

const inputBase = 'lm-input';

export function Input({ className, ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={cn(inputBase, className)} />;
}

export function Select({ className, ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      {...props}
      className={cn(
        inputBase,
        'cursor-pointer appearance-none bg-no-repeat pr-10 overflow-hidden text-ellipsis',
        className,
      )}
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
  return <textarea {...props} className={cn(inputBase, 'resize-none', className)} />;
}
