// Revisión técnica por suma asegurada (ver src/cotizaciones/revision.ts): aviso al cliente / intermediario y, solo para
// el área Técnica, los botones Aprobar / Rechazar (con motivo). La decisión la toma el servidor del cotizador (403 si
// la sesión no es de Técnica); aquí el botón se oculta a los demás solo para no mostrar lo que no pueden hacer.
import { useState } from 'react';
import { CheckCircle2, Loader2, XCircle } from 'lucide-react';
import { aprobarRevision, rechazarRevision, type CotizacionGuardada } from '../api/cotizaciones';
import { Aviso } from '../components/ui/Aviso';
import { Button } from '../components/ui/Button';
import { Field, Textarea } from '../components/ui/FormField';
import { MODO_CLIENTE } from '../config/modoCliente';
import { MENSAJE_EN_REVISION } from '../cotizaciones/revision';
import { usePuedeParametros } from '../store/sesionStore';
import { toast } from '../store/toastStore';

const fechaHora = (v: string) => new Date(v).toLocaleString('es-VE', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const miles = (n: number) => n.toLocaleString('es-VE');

export function PanelRevision({ cot, onResuelta }: { cot: Pick<CotizacionGuardada, 'codigo' | 'estado' | 'moneda' | 'revision'>; onResuelta: (c: CotizacionGuardada) => void }) {
  const esTecnica = usePuedeParametros() && !MODO_CLIENTE;
  const [ocupado, setOcupado] = useState<'aprobar' | 'rechazar' | null>(null);
  const [rechazando, setRechazando] = useState(false);
  const [motivo, setMotivo] = useState('');
  const [error, setError] = useState<string | null>(null);
  const rev = cot.revision;
  const r = rev?.resolucion ?? null;
  // En revisión por actividad restringida (mesa técnica); las guardadas antes de la regla no traen revisión requerida.
  const porActividad = rev?.motivo === 'actividad' || !rev?.requerida;

  const resolver = async (accion: 'aprobar' | 'rechazar') => {
    if (accion === 'rechazar' && !motivo.trim()) { setError('Escribe el motivo del rechazo.'); return; }
    setOcupado(accion);
    setError(null);
    try {
      const c = accion === 'aprobar' ? await aprobarRevision(cot.codigo) : await rechazarRevision(cot.codigo, motivo.trim());
      toast.success(accion === 'aprobar' ? 'Cotización aprobada' : 'Cotización rechazada', cot.codigo);
      setRechazando(false);
      setMotivo('');
      onResuelta(c);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setOcupado(null);
    }
  };

  if (cot.estado === 'en_revision') {
    return (
      <div className="space-y-3" data-revision="en_revision">
        <Aviso>
          {MODO_CLIENTE
            ? <>{MENSAJE_EN_REVISION}</>
            : porActividad
              ? <><strong>En revisión técnica.</strong> La actividad es restringida: no se puede pagar ni emitir hasta que la mesa técnica la apruebe. {MENSAJE_EN_REVISION}</>
              : <><strong>En revisión técnica.</strong> La suma asegurada{rev ? ` (${cot.moneda ?? ''} ${miles(rev.suma)})` : ''} supera {rev ? miles(rev.desde) : 'el umbral'}: no se puede pagar ni emitir hasta que el área Técnica la apruebe. {MENSAJE_EN_REVISION}</>}
        </Aviso>
        {esTecnica && (
          <div className="lm-panel p-4 space-y-3">
            <p className="lm-sub">Decisión del área Técnica</p>
            {rechazando && (
              <Field label="Motivo del rechazo" hint="Obligatorio; queda guardado con tu nombre y la fecha.">
                <Textarea value={motivo} maxLength={500} rows={3} onChange={(e) => setMotivo(e.target.value)} placeholder="Ej. Riesgo fuera de apetito: actividad no aceptada." />
              </Field>
            )}
            {error && <Aviso tono="error">{error}</Aviso>}
            <div className="flex flex-wrap gap-2">
              {!rechazando ? (
                <>
                  <Button variant="primary" size="md" disabled={!!ocupado} onClick={() => void resolver('aprobar')}>
                    {ocupado === 'aprobar' ? <Loader2 size={15} className="animate-spin" /> : <CheckCircle2 size={15} />} Aprobar
                  </Button>
                  <Button variant="secondary" size="md" disabled={!!ocupado} onClick={() => setRechazando(true)}><XCircle size={15} /> Rechazar</Button>
                </>
              ) : (
                <>
                  <Button variant="primary" size="md" disabled={!!ocupado || !motivo.trim()} onClick={() => void resolver('rechazar')}>
                    {ocupado === 'rechazar' ? <Loader2 size={15} className="animate-spin" /> : <XCircle size={15} />} Confirmar rechazo
                  </Button>
                  <Button variant="ghost" size="md" disabled={!!ocupado} onClick={() => { setRechazando(false); setError(null); }}>Cancelar</Button>
                </>
              )}
            </div>
          </div>
        )}
      </div>
    );
  }

  if (cot.estado === 'rechazada') {
    return (
      <Aviso tono="error">
        {MODO_CLIENTE
          ? 'El área Técnica de La Mundial no pudo aprobar esta solicitud. Tu asesor de seguros te contactará.'
          : <><strong>Rechazada por el área Técnica</strong>{r ? ` · ${r.por ?? 'Técnica'} · ${fechaHora(r.en)}` : ''}.{r?.motivo ? ` Motivo: ${r.motivo}` : ''}</>}
      </Aviso>
    );
  }

  // Aprobada: sigue el flujo normal; a quien trabaja con la cotización le queda quién y cuándo.
  if (!MODO_CLIENTE && r?.estado === 'aprobada') {
    return <p className="lm-ayuda flex items-center gap-1.5"><CheckCircle2 size={14} className="text-[#0B7A4E]" /> Aprobada por el área Técnica · {r.por ?? 'Técnica'} · {fechaHora(r.en)}</p>;
  }
  return null;
}
