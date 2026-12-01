import { CheckCircle2 } from 'lucide-react';
import { Confeti } from '../Confeti';

/** Celebración de marca al emitirse la póliza: banner con check animado y confeti único (se omite con reduced-motion). */
export function BannerExito({ titulo, detalle }: { titulo: string; detalle?: string }) {
  return (
    <div className="lm-celebra relative overflow-hidden rounded-[var(--lm-radio)] text-white p-6 sm:p-7 flex items-center gap-5 no-imprimir"
      style={{ background: 'linear-gradient(120deg, #0B7048 0%, #0E8F5B 55%, #2E6DBF 140%)', boxShadow: 'var(--lm-sombra-alta)' }} role="status">
      <Confeti />
      <span className="lm-check !w-14 !h-14 !bg-white !text-[#0B7048] flex-none"><CheckCircle2 size={34} strokeWidth={2.4} /></span>
      <div className="min-w-0">
        <p className="font-display text-[1.35rem] font-bold leading-snug">{titulo}</p>
        {detalle && <p className="text-[0.95rem] text-[#DDF5EA] mt-1">{detalle}</p>}
      </div>
    </div>
  );
}
