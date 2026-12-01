import type { ElementType, ReactNode } from 'react';

/** Sección de formulario: cabecera con ícono de marca y acento degradado, cuerpo amplio. */
export function SectionCard({
  title,
  description,
  Icon,
  children,
  statusLabel,
  statusTone = 'neutral',
}: {
  title: string;
  description?: string;
  Icon: ElementType;
  children: ReactNode;
  statusLabel?: string;
  statusTone?: 'neutral' | 'warning' | 'success';
}) {
  const toneClasses =
    statusTone === 'warning' ? 'lm-chip--ambar' : statusTone === 'success' ? 'lm-chip--verde' : 'lm-chip--gris';

  return (
    <section className="lm-seccion">
      <div className="lm-seccion__cab">
        <div className="lm-icono">
          <Icon size={20} strokeWidth={2.1} />
        </div>
        <div className="flex-1 min-w-0">
          <h3 className="lm-seccion__titulo">{title}</h3>
          {description && <p className="text-[0.9rem] text-slate-500 mt-1 leading-relaxed">{description}</p>}
        </div>
        {statusLabel && <span className={`lm-chip ${toneClasses}`}>{statusLabel}</span>}
      </div>
      <div className="p-4 sm:p-6">{children}</div>
    </section>
  );
}
