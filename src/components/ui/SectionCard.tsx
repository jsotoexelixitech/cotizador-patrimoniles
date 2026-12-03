import type { ElementType, ReactNode } from 'react';

/** Bloque de contenido: cabecera sobria (ícono contorneado, título serif, bajada, chip de estado) y cuerpo amplio. */
export function SectionCard({ title, description, Icon, children, statusLabel, statusTone = 'neutral', acciones }: {
  title: string; description?: string; Icon: ElementType; children: ReactNode; statusLabel?: string;
  statusTone?: 'neutral' | 'warning' | 'success'; acciones?: ReactNode;
}) {
  const tono = statusTone === 'warning' ? 'lm-chip--ambar' : statusTone === 'success' ? 'lm-chip--verde' : 'lm-chip--gris';
  return (
    <section className="lm-seccion">
      <div className="lm-seccion__cab">
        <div className="lm-icono"><Icon size={19} strokeWidth={2} /></div>
        <div className="flex-1 min-w-0">
          <h3 className="lm-seccion__titulo">{title}</h3>
          {description && <p className="text-[0.9rem] text-slate-500 mt-1 leading-relaxed">{description}</p>}
        </div>
        {statusLabel && <span className={`lm-chip ${tono}`}>{statusLabel}</span>}
        {acciones}
      </div>
      <div className="lm-seccion__cuerpo">{children}</div>
    </section>
  );
}
