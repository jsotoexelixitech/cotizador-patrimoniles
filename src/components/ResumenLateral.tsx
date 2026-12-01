import { CheckCircle2, CircleDashed, Info, ShieldCheck, Sparkles } from 'lucide-react';
import { CifraAnimada } from './carga/CifraAnimada';
import { useCotizacionRc, useCotizacionRcg, useCotizacionStore } from '../store/cotizacionStore';
import { useWizardStore } from '../store/wizardStore';
import { importe } from '../tarifas/comun';
import { MODO_CLIENTE } from '../config/modoCliente';

const NOMBRE_PRODUCTO = { rcg: 'RC General', rc: 'RC Patronal / Empresarial', planes: 'Planes de seguro', combo: 'Combo de coberturas' } as const;

/** Prima en vivo de RC General: la opción elegida (misma cuenta del paso de cotización, solo lectura). */
function PrimaRcgViva() {
  const cot = useCotizacionRcg();
  const rcg = useCotizacionStore((s) => s.rcg);
  const alt = cot.alternativas.find((a) => a.opcion === rcg.opcion) ?? cot.alternativas[0];
  return <PrimaViva texto={alt ? `${rcg.moneda} ${importe(alt.prima)}` : null} detalle={alt ? `Opción ${alt.opcion} · suma ${rcg.moneda} ${importe(alt.limite)}` : 'Indica la suma asegurada para ver tu prima.'} />;
}

/** Prima en vivo de RC Patronal / Empresarial. */
function PrimaRcViva() {
  const cot = useCotizacionRc();
  const ok = cot.errores.length === 0;
  return <PrimaViva texto={ok ? `${cot.simbolo} ${importe(cot.total)}` : null} detalle={ok ? 'Prima total anual' : 'Completa los datos para ver tu prima.'} />;
}

function PrimaViva({ texto, detalle }: { texto: string | null; detalle: string }) {
  return (
    <div className="lm-prima-viva">
      <p className="text-[0.78rem] font-bold uppercase tracking-[0.18em] text-[#C9D3F7] flex items-center gap-2"><Sparkles size={14} /> Tu prima en vivo</p>
      <p className="font-display text-[2rem] font-bold mt-2 leading-tight tabular-nums" aria-live="polite">{texto ? <CifraAnimada texto={texto} /> : '—'}</p>
      <p className="text-[0.9rem] text-[#D5DBF5] mt-1">{detalle}</p>
    </div>
  );
}

/** Panel pegajoso del asistente: prima en vivo, avance del trámite y ayuda. Solo lectura. */
export function ResumenLateral() {
  const producto = useCotizacionStore((s) => s.producto);
  const asegurado = useCotizacionStore((s) => s.comun.asegurado);
  const step = useWizardStore((s) => s.step);
  const items = [
    { ok: !!producto, t: 'Producto', v: producto ? NOMBRE_PRODUCTO[producto] : 'Sin elegir' },
    { ok: step > 2 && !!asegurado.trim(), t: 'Tomador', v: asegurado.trim() || 'Pendiente' },
    { ok: step > 3, t: 'Riesgo', v: step > 3 ? 'Definido' : 'Pendiente' },
    { ok: step > 4, t: 'Cotización', v: step > 4 ? 'Lista' : 'Pendiente' },
  ];
  return (
    <aside className="lm-lateral no-imprimir" aria-label="Resumen de tu cotización">
      {producto === 'rcg' && step >= 3 && <PrimaRcgViva />}
      {producto === 'rc' && step >= 3 && <PrimaRcViva />}
      <div className="lm-panel p-5">
        <h2 className="font-display text-[1.02rem] font-bold text-[#0F1A5A] mb-3">{MODO_CLIENTE ? 'Tu cotización' : 'Resumen'}</h2>
        <ul className="space-y-3">
          {items.map((i) => (
            <li key={i.t} className="flex items-start gap-3">
              {i.ok ? <CheckCircle2 size={20} className="text-[#0E8F5B] mt-0.5 flex-none" /> : <CircleDashed size={20} className="text-[#8A90AB] mt-0.5 flex-none" />}
              <div className="min-w-0">
                <p className="text-[0.8rem] font-bold uppercase tracking-wider text-slate-500">{i.t}</p>
                <p className="text-[0.95rem] font-semibold text-[#091133] break-words">{i.v}</p>
              </div>
            </li>
          ))}
        </ul>
      </div>
      <div className="lm-panel p-5 flex gap-3 text-[0.9rem] text-slate-500 leading-relaxed">
        <ShieldCheck size={20} className="text-[#0E8F5B] flex-none mt-0.5" />
        <p>La cotización no constituye emisión de póliza. {MODO_CLIENTE ? 'Guárdala con tu código y vuelve cuando quieras.' : 'Las actividades restringidas quedan sujetas a la mesa técnica.'}</p>
      </div>
      <div className="flex gap-3 px-2 text-[0.85rem] text-slate-500"><Info size={16} className="flex-none mt-0.5" /><p>¿Dudas? Tu asesor de seguros de La Mundial te acompaña en cada paso.</p></div>
    </aside>
  );
}
