import { useEffect, useState } from 'react';
import { Eye, Loader2, Search } from 'lucide-react';
import { buscarCotizaciones, textoEmitidaPor, type CotizacionGuardada, type FiltroCotizaciones } from '../api/cotizaciones';
import { Aviso } from '../components/ui/Aviso';
import { polizasDe } from '../cotizaciones/polizas';
import { ChipEstado } from '../components/ui/ChipEstado';
import { Button } from '../components/ui/Button';
import { Field, Input, Select } from '../components/ui/FormField';
import { SectionCard } from '../components/ui/SectionCard';
import { useWizardStore } from '../store/wizardStore';
import { estadoVisible } from './CotizacionGuardadaView';

const fecha = (v: string) => new Date(v).toLocaleDateString('es-VE', { day: '2-digit', month: '2-digit', year: 'numeric' });

/** Filtro «Estado»: las vencidas no son un estado guardado, salen por vigencia. */
const ESTADOS: { valor: string; etiqueta: string; filtro: Pick<FiltroCotizaciones, 'estado' | 'vigencia'> }[] = [
  { valor: 'vigentes', etiqueta: 'Vigentes (15 días), pagadas y emitidas', filtro: { vigencia: 'vigentes' } },
  { valor: 'cotizada', etiqueta: 'Cotizadas', filtro: { vigencia: 'vigentes', estado: 'cotizada' } },
  { valor: 'pendiente_pago', etiqueta: 'Pendientes de pago', filtro: { vigencia: 'vigentes', estado: 'pendiente_pago' } },
  { valor: 'pagada', etiqueta: 'Pagadas', filtro: { vigencia: 'todas', estado: 'pagada' } },
  { valor: 'emitida', etiqueta: 'Emitidas', filtro: { vigencia: 'todas', estado: 'emitida' } },
  { valor: 'vencida', etiqueta: 'Vencidas', filtro: { vigencia: 'vencidas' } },
  { valor: 'todas', etiqueta: 'Todo el historial', filtro: { vigencia: 'todas' } },
];

/** Búsqueda de cotizaciones guardadas en Nexus (admin): por código, tomador, fecha y estado, con el historial completo. */
export function CotizacionesView() {
  const abrirConsulta = useWizardStore((w) => w.abrirConsulta);
  const [codigo, setCodigo] = useState('');
  const [q, setQ] = useState('');
  const [estado, setEstado] = useState('vigentes');
  const [desde, setDesde] = useState('');
  const [hasta, setHasta] = useState('');
  const [filas, setFilas] = useState<CotizacionGuardada[] | null>(null);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const buscar = async () => {
    setCargando(true);
    setError(null);
    try {
      setFilas(await buscarCotizaciones({ codigo, q, desde, hasta, ...ESTADOS.find((e) => e.valor === estado)?.filtro }));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setCargando(false);
    }
  };
  useEffect(() => { void buscar(); }, [estado]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="space-y-5">
      <SectionCard title="Buscar cotizaciones" description="El cliente puede traer y pagar su cotización durante 15 días; aquí queda todo el historial." Icon={Search}>
        <form className="lm-filtros" onSubmit={(e) => { e.preventDefault(); void buscar(); }}>
          <Field label="Código de cotización" hint="Completo o una parte.">
            <Input value={codigo} maxLength={24} placeholder="RCG-2026-000123" className="uppercase" onChange={(e) => setCodigo(e.target.value.toUpperCase())} />
          </Field>
          <Field label="RIF / cédula o nombre del tomador">
            <Input value={q} maxLength={80} onChange={(e) => setQ(e.target.value)} placeholder="J-12345678 o ACME" />
          </Field>
          <Field label="Estado">
            <Select value={estado} onChange={(e) => setEstado(e.target.value)}>
              {ESTADOS.map((e) => <option key={e.valor} value={e.valor}>{e.etiqueta}</option>)}
            </Select>
          </Field>
          <Field label="Creada desde"><Input type="date" value={desde} onChange={(e) => setDesde(e.target.value)} /></Field>
          <Field label="Creada hasta"><Input type="date" value={hasta} onChange={(e) => setHasta(e.target.value)} /></Field>
          <div>
            <Button variant="primary" size="lg" disabled={cargando} onClick={() => void buscar()}>
              {cargando ? <Loader2 size={15} className="animate-spin" /> : <Search size={15} />} Buscar
            </Button>
          </div>
        </form>
      </SectionCard>

      {error && <Aviso tono="error">{error}</Aviso>}

      {filas && (
        filas.length === 0
          ? <p className="text-base text-slate-500">No hay cotizaciones con esos filtros.</p>
          : (
            <>
              <p className="text-[0.9rem] text-slate-500 font-medium">{filas.length} {filas.length === 1 ? 'cotización' : 'cotizaciones'}</p>
              {/* Escritorio: tabla ancha, columnas que no se parten y fila clicable. */}
              <div className="hidden md:block overflow-x-auto lm-panel">
                <table className="lm-tabla-cot">
                  <thead>
                    <tr>
                      {['Código', 'Tomador', 'RIF / cédula', 'Creada', 'Emitida por', 'Vence', 'Estado', 'Póliza', ''].map((c) => <th key={c}>{c}</th>)}
                    </tr>
                  </thead>
                  <tbody>
                    {filas.map((f, i) => {
                      const visible = estadoVisible(f);
                      const abrir = () => { abrirConsulta(f.codigo); window.scrollTo({ top: 0 }); };
                      return (
                        <tr key={f.codigo} className="fila-entra" style={{ animationDelay: `${Math.min(i, 12) * 25}ms` }} onClick={abrir}>
                          <td className="font-bold tabular-nums text-[#0F1A5A]">{f.codigo}</td>
                          <td className="lm-ancha font-medium">{f.tomador.nombre}</td>
                          <td className="tabular-nums">{f.tomador.documento ?? '—'}</td>
                          <td className="tabular-nums">{fecha(f.creadaEn)}</td>
                          <td className="lm-ancha text-slate-500">{textoEmitidaPor(f.emitidaPor) ?? '—'}</td>
                          <td className="tabular-nums">{fecha(f.expiraEn)}</td>
                          <td><ChipEstado estado={visible} /></td>
                          <td className="lm-ancha tabular-nums">{polizasDe(f.poliza).map((p) => p.cnpoliza).join(" · ") || "—"}</td>
                          <td className="text-right">
                            <Button variant="ghost" size="sm" onClick={(e) => { e.stopPropagation(); abrir(); }}><Eye size={15} /> Ver</Button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              {/* Móvil: tarjetas apiladas. */}
              <div className="md:hidden grid gap-3">
                {filas.map((f, i) => {
                  const visible = estadoVisible(f);
                  return (
                    <button key={f.codigo} type="button" className="lm-card-cot fila-entra" style={{ animationDelay: `${Math.min(i, 8) * 30}ms` }}
                      onClick={() => { abrirConsulta(f.codigo); window.scrollTo({ top: 0 }); }}>
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <span className="font-bold tabular-nums text-[#0F1A5A] whitespace-nowrap">{f.codigo}</span>
                        <ChipEstado estado={visible} />
                      </div>
                      <p className="mt-2 font-semibold text-[#091133]">{f.tomador.nombre}</p>
                      <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-[0.9rem] text-slate-500">
                        <div><dt className="text-[0.8rem] uppercase tracking-wider">RIF / cédula</dt><dd className="text-[#3F4258] tabular-nums">{f.tomador.documento ?? '—'}</dd></div>
                        <div><dt className="text-[0.8rem] uppercase tracking-wider">Vence</dt><dd className="text-[#3F4258] tabular-nums">{fecha(f.expiraEn)}</dd></div>
                        <div><dt className="text-[0.8rem] uppercase tracking-wider">Creada</dt><dd className="text-[#3F4258] tabular-nums">{fecha(f.creadaEn)}</dd></div>
                        <div><dt className="text-[0.8rem] uppercase tracking-wider">Póliza</dt><dd className="text-[#3F4258] tabular-nums break-all">{polizasDe(f.poliza).map((p) => p.cnpoliza).join(' · ') || '—'}</dd></div>
                      </dl>
                      <p className="mt-2 text-[0.85rem] text-slate-500">{textoEmitidaPor(f.emitidaPor) ?? ''}</p>
                    </button>
                  );
                })}
              </div>
              {filas.length >= 200 && <p className="text-[0.9rem] text-slate-500 px-1">Se muestran las 200 más recientes: afina los filtros para ver otras.</p>}
            </>
          )
      )}
    </div>
  );
}
