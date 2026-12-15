import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, CalendarClock, ChevronLeft, ChevronRight, Copy, ExternalLink, FileCheck2, FileText, Layers, Loader2, Plus, Search, X } from 'lucide-react';
import { motion } from 'motion/react';
import NumberFlow from '@number-flow/react';
import { buscarCotizaciones, textoEmitidaPor, traerCotizacion, type CotizacionGuardada, type FiltroCotizaciones } from '../api/cotizaciones';
import { Aviso } from '../components/ui/Aviso';
import { polizasDe } from '../cotizaciones/polizas';
import { ChipEstado } from '../components/ui/ChipEstado';
import { Button } from '../components/ui/Button';
import { Field, Input } from '../components/ui/FormField';
import { Hoja } from '../components/ui/Hoja';
import { Segmented } from '../components/ui/Segmented';
import { IlustraVacio } from '../components/Ilustraciones';
import { BotonEstado } from '../components/ui/BotonEstado';
import { Coreo, useEspera } from '../anim/Coreo';
import { useWizardStore } from '../store/wizardStore';
import { nuevaCotizacion } from '../store/nuevaCotizacion';
import { toast } from '../store/toastStore';
import { importe } from '../tarifas/comun';
import { estadoVisible } from './CotizacionGuardadaView';
import { PanelRevision } from './RevisionTecnica';

const fecha = (v: string) => new Date(v).toLocaleDateString('es-VE', { day: '2-digit', month: '2-digit', year: 'numeric' });

/** Filtro «Estado»: las vencidas no son un estado guardado, salen por vigencia. */
const ESTADOS: { valor: string; etiqueta: string; titulo?: string; filtro: Pick<FiltroCotizaciones, 'estado' | 'vigencia'> }[] = [
  { valor: 'vigentes', etiqueta: 'Vigentes', titulo: 'Vigentes (15 días), pagadas y emitidas', filtro: { vigencia: 'vigentes' } },
  { valor: 'cotizada', etiqueta: 'Cotizadas', filtro: { vigencia: 'vigentes', estado: 'cotizada' } },
  { valor: 'en_revision', etiqueta: 'En revisión', titulo: 'Esperan la aprobación del área Técnica', filtro: { vigencia: 'todas', estado: 'en_revision' } },
  { valor: 'rechazada', etiqueta: 'Rechazadas', filtro: { vigencia: 'todas', estado: 'rechazada' } },
  { valor: 'pendiente_pago', etiqueta: 'Pendientes de pago', filtro: { vigencia: 'vigentes', estado: 'pendiente_pago' } },
  { valor: 'pagada', etiqueta: 'Pagadas', filtro: { vigencia: 'todas', estado: 'pagada' } },
  { valor: 'emitida', etiqueta: 'Emitidas', filtro: { vigencia: 'todas', estado: 'emitida' } },
  { valor: 'vencida', etiqueta: 'Vencidas', filtro: { vigencia: 'vencidas' } },
  { valor: 'todas', etiqueta: 'Todo el historial', filtro: { vigencia: 'todas' } },
];

const POR_PAGINA = 20;
const TRES_DIAS = 3 * 24 * 60 * 60 * 1000;
const polizasTxt = (f: CotizacionGuardada) => polizasDe(f.poliza).map((p) => p.cnpoliza).join(' · ') || '—';

/**
 * KPI: entra con la coreografía de la vista (GSAP + ScrollTrigger); al entrar, la cifra cuenta desde cero (NumberFlow) y
 * la barra inferior se llena hasta su parte del total (CSS, solo transform).
 */
function Kpi({ titulo, valor, detalle, Icon, tono, parte, visto }: { titulo: string; valor: number; detalle: string; Icon: typeof Layers; tono?: 'alerta'; parte: number; visto: boolean }) {
  return (
    <div className="kpi" data-c="kpi" data-tono={tono && valor > 0 ? tono : undefined}>
      <span className="kpi__marca" aria-hidden="true"><Icon size={18} /></span>
      <p className="kpi__t">{titulo}</p>
      <p className="kpi__v"><NumberFlow value={visto ? valor : 0} locales="es-VE" /></p>
      <p className="kpi__d">{detalle}</p>
      <span className="kpi__barra" aria-hidden="true"><i style={{ ['--parte' as string]: visto ? Math.max(0, Math.min(1, parte)) : 0 }} /></span>
    </div>
  );
}

/** Detalle de una cotización en la hoja lateral: datos de la lista + opciones y primas (consulta de solo lectura). */
function Detalle({ fila, onAbrir, onCambio }: { fila: CotizacionGuardada; onAbrir: () => void; onCambio: (c: CotizacionGuardada) => void }) {
  const [completa, setCompleta] = useState<CotizacionGuardada | null>(null);
  const [cargando, setCargando] = useState(true);
  useEffect(() => {
    let vivo = true;
    setCargando(true);
    traerCotizacion(fila.codigo, true).then((c) => { if (vivo) setCompleta(c); }).catch(() => undefined).finally(() => { if (vivo) setCargando(false); });
    return () => { vivo = false; };
  }, [fila.codigo]);
  const d = completa?.datos;
  const polizas = polizasDe(fila.poliza);
  const dato = (t: string, v: React.ReactNode) => <div className="lm-dato"><dt>{t}</dt><dd>{v || '—'}</dd></div>;
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2">
        <ChipEstado estado={estadoVisible(fila)} />
        {d?.nombreProducto && <span className="lm-chip lm-chip--gris">{d.nombreProducto}</span>}
        {fila.origen === 'cliente' && <span className="lm-chip lm-chip--gris">Creada por el cliente</span>}
      </div>
      <PanelRevision cot={fila} onResuelta={onCambio} />
      <dl className="grid grid-cols-2 gap-x-5 gap-y-4">
        <div className="col-span-2">{dato(d?.asegurado ? 'Tomador' : 'Tomador / asegurado', fila.tomador.nombre)}</div>
        {dato('RIF / cédula', fila.tomador.documento)}
        {d?.asegurado && <div className="col-span-2">{dato('Asegurado', `${d.asegurado.nombre} · ${d.asegurado.rif}`)}</div>}
        <div className="col-span-2">{dato('Correo', fila.tomador.correo)}</div>
        {dato('Creada', fecha(fila.creadaEn))}
        {dato(fila.vencida ? 'Venció el' : 'Vence', fecha(fila.expiraEn))}
        <div className="col-span-2">{dato(estadoVisible(fila) === 'emitida' ? 'Emitida por' : 'Cotizada por', textoEmitidaPor(fila.emitidaPor))}</div>
        {fila.pago?.referencia && dato('Referencia de pago', fila.pago.referencia)}
        {fila.opcion && dato('Opción elegida', fila.opcion)}
      </dl>

      <div>
        <p className="lm-sub mb-3">Opciones cotizadas</p>
        {cargando && <div className="space-y-2" aria-hidden="true">{[0, 1, 2].map((k) => <div key={k} className="esq h-14 rounded-xl" />)}</div>}
        {!cargando && !d && <p className="text-[0.9rem] text-slate-500">Abre la cotización para ver sus opciones.</p>}
        {d && (
          <ul className="space-y-2">
            {d.alternativas.map((a) => {
              const elegida = (fila.opcion ?? d.opcionElegida) === a.opcion;
              return (
                <li key={a.opcion} className={`flex items-center justify-between gap-4 rounded-xl border px-4 py-3 ${elegida ? 'border-[#0F1A5A] bg-[#F7F9FF]' : 'border-[#E3E6F0]'}`}>
                  <div className="min-w-0">
                    <p className="font-semibold text-[#0F1A5A]">Opción {a.opcion}{elegida && <span className="lm-chip lm-chip--azul ml-2">Elegida</span>}</p>
                    <p className="text-[0.84rem] text-slate-500 tabular-nums">Suma {d.moneda} {importe(a.limite)}</p>
                  </div>
                  <p className="font-display font-bold text-[1.05rem] text-[#0F1A5A] tabular-nums whitespace-nowrap">{d.moneda} {importe(a.prima)}</p>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {polizas.length > 0 && (
        <div>
          <p className="lm-sub mb-3">{polizas.length > 1 ? 'Pólizas' : 'Póliza'}</p>
          <ul className="space-y-2">
            {polizas.map((p) => (
              <li key={p.cnpoliza} className="flex items-center justify-between gap-3 rounded-xl border border-[#E3E6F0] px-4 py-3">
                <span className="flex items-center gap-2.5 min-w-0"><FileCheck2 size={18} className="text-[#0B7A4E] flex-none" /><span className="font-semibold tabular-nums truncate">{p.cnpoliza}</span></span>
                {p.urlpoliza && <a className="lm-enlace text-[0.9rem] flex-none" href={p.urlpoliza} target="_blank" rel="noreferrer">Ver póliza <ExternalLink size={14} /></a>}
              </li>
            ))}
          </ul>
        </div>
      )}
      {fila.error && <Aviso>{fila.error}</Aviso>}
      <button type="button" className="lm-enlace text-[0.9rem]" onClick={onAbrir}>Abrir la cotización completa <ArrowRight size={15} /></button>
    </div>
  );
}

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
  // Estado solo visual: página de la tabla y fila abierta en la hoja lateral.
  const [pagina, setPagina] = useState(0);
  const [ver, setVer] = useState<CotizacionGuardada | null>(null);
  // Solo visual: entrada de los KPIs y check del botón «Copiar código».
  const cajaKpis = useRef<HTMLDivElement>(null);
  const [espera, listo, tarde] = useEspera();
  const [copiado, setCopiado] = useState(false);

  const buscar = async (f = { codigo, q, desde, hasta }) => {
    setCargando(true);
    setError(null);
    try {
      setFilas(await buscarCotizaciones({ ...f, ...ESTADOS.find((e) => e.valor === estado)?.filtro }));
      setPagina(0);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setCargando(false);
    }
  };
  useEffect(() => { void buscar(); }, [estado]); // eslint-disable-line react-hooks/exhaustive-deps

  const kpis = useMemo(() => {
    const l = filas ?? [];
    const ahora = Date.now();
    return {
      total: l.length,
      cotizadas: l.filter((f) => estadoVisible(f) === 'cotizada').length,
      emitidas: l.filter((f) => f.estado === 'emitida').length,
      vencen: l.filter((f) => !f.vencida && (f.estado === 'cotizada' || f.estado === 'pendiente_pago') && new Date(f.expiraEn).getTime() - ahora <= TRES_DIAS).length,
    };
  }, [filas]);

  const total = filas?.length ?? 0;
  const paginas = Math.max(1, Math.ceil(total / POR_PAGINA));
  const visibles = (filas ?? []).slice(pagina * POR_PAGINA, (pagina + 1) * POR_PAGINA);
  const abrir = (c: string) => { setVer(null); abrirConsulta(c); window.scrollTo({ top: 0 }); };
  const conFiltros = !!(codigo || q || desde || hasta);
  const limpiar = () => { setCodigo(''); setQ(''); setDesde(''); setHasta(''); void buscar({ codigo: '', q: '', desde: '', hasta: '' }); };
  const irA = (p: number) => { setPagina(p); document.getElementById('tabla-cotizaciones')?.scrollTo({ top: 0 }); };

  return (
    <div className="space-y-6">
      <div ref={cajaKpis} className={espera ? 'kpis coreo-espera' : 'kpis'}>
        {!tarde && <Coreo tipo="kpis" alcance={cajaKpis} onListo={listo} />}
        <Kpi visto={!espera} parte={kpis.total ? 1 : 0} titulo="En este resultado" valor={kpis.total} detalle={total >= 200 ? 'Las 200 más recientes' : 'Cotizaciones encontradas'} Icon={Layers} />
        <Kpi visto={!espera} parte={kpis.total ? kpis.cotizadas / kpis.total : 0} titulo="Cotizadas" valor={kpis.cotizadas} detalle="Vigentes, sin pagar" Icon={FileText} />
        <Kpi visto={!espera} parte={kpis.total ? kpis.emitidas / kpis.total : 0} titulo="Emitidas" valor={kpis.emitidas} detalle="Con póliza" Icon={FileCheck2} />
        <Kpi visto={!espera} parte={kpis.total ? kpis.vencen / kpis.total : 0} titulo="Vencen en 3 días o menos" valor={kpis.vencen} detalle="Sin pagar todavía" Icon={CalendarClock} tono="alerta" />
      </div>

      <section className="lm-panel p-5" aria-label="Filtros">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="overflow-x-auto max-w-full -mx-1 px-1 pb-1">
            <Segmented chips etiqueta="Estado" value={estado} onChange={setEstado} className="!flex-nowrap"
              opciones={ESTADOS.map((e) => ({ valor: e.valor, etiqueta: e.etiqueta, titulo: e.titulo }))} />
          </div>
          <Button variant="primary" size="sm" onClick={nuevaCotizacion}><Plus size={16} /> Nueva cotización</Button>
        </div>
        <form className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-[1.1fr_1.4fr_auto_auto_auto] items-end" onSubmit={(e) => { e.preventDefault(); void buscar(); }}>
          <Field label="Código de cotización" tip="Completo o una parte.">
            <Input value={codigo} maxLength={24} placeholder="RCG-2026-000123" className="uppercase" onChange={(e) => setCodigo(e.target.value.toUpperCase())} />
          </Field>
          <Field label="RIF / cédula o nombre del tomador">
            <Input value={q} maxLength={80} onChange={(e) => setQ(e.target.value)} placeholder="J-12345678 o ACME" />
          </Field>
          <Field label="Creada desde"><Input type="date" value={desde} onChange={(e) => setDesde(e.target.value)} /></Field>
          <Field label="Creada hasta"><Input type="date" value={hasta} onChange={(e) => setHasta(e.target.value)} /></Field>
          <div className="flex gap-2">
            <Button variant="secondary" size="lg" type="submit" disabled={cargando}>
              {cargando ? <Loader2 size={16} className="animate-spin" /> : <Search size={16} />} Buscar
            </Button>
            {conFiltros && <Button variant="ghost" size="lg" onClick={limpiar} aria-label="Limpiar filtros"><X size={16} /></Button>}
          </div>
        </form>
        <p className="lm-ayuda mt-3">El cliente puede traer y pagar su cotización durante 15 días; aquí queda todo el historial.</p>
      </section>

      {error && <Aviso tono="error">{error}</Aviso>}

      {!filas && cargando && (
        <div className="lm-panel p-4 space-y-3 animate-in fade-in duration-300" aria-hidden="true">{Array.from({ length: 8 }, (_, k) => <div key={k} className="esq h-11 rounded-lg" />)}</div>
      )}

      {filas && (filas.length === 0 ? (
        <div className="lm-panel vacio animate-in fade-in zoom-in-95 duration-300">
          <IlustraVacio />
          <h3>No hay cotizaciones con esos filtros</h3>
          <p>Prueba con otro estado, amplía las fechas o busca por una parte del código.</p>
        </div>
      ) : (
        <div className="lm-panel overflow-hidden animate-in fade-in duration-300">
          {/* Escritorio: tabla con cabecera fija, columnas que no se parten y fila clicable (abre el detalle). */}
          <div className="hidden md:block tc-marco" id="tabla-cotizaciones">
            <table className="lm-tabla-cot">
              <thead>
                <tr>{['Código', 'Tomador', 'RIF / cédula', 'Creada', 'Vence', 'Estado', 'Póliza', 'Cotizada por', ''].map((c) => <th key={c} scope="col">{c}</th>)}</tr>
              </thead>
              <tbody>
                {visibles.map((f, i) => (
                  <motion.tr key={f.codigo} data-activa={ver?.codigo === f.codigo} onClick={() => setVer(f)}
                    initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i, 14) * 0.028, duration: 0.34, ease: [0.22, 1, 0.36, 1] }}>
                    <td className="font-semibold tabular-nums text-[#0F1A5A]">{f.codigo}</td>
                    <td className="lm-trunca font-medium" title={f.tomador.nombre}>{f.tomador.nombre}</td>
                    <td className="tabular-nums">{f.tomador.documento ?? '—'}</td>
                    <td className="tabular-nums text-slate-500">{fecha(f.creadaEn)}</td>
                    <td className="tabular-nums text-slate-500">{fecha(f.expiraEn)}</td>
                    <td><ChipEstado estado={estadoVisible(f)} /></td>
                    <td className="lm-trunca tabular-nums" title={polizasTxt(f)}>{polizasTxt(f)}</td>
                    <td className="lm-trunca text-slate-500" title={textoEmitidaPor(f.emitidaPor) ?? undefined}>{textoEmitidaPor(f.emitidaPor) ?? '—'}</td>
                    <td className="text-right">
                      <Button variant="ghost" size="sm" onClick={(e) => { e.stopPropagation(); setVer(f); }} aria-label={`Ver ${f.codigo}`}>Ver <ChevronRight size={15} /></Button>
                    </td>
                  </motion.tr>
                ))}
              </tbody>
            </table>
          </div>
          {/* Móvil: tarjetas apiladas. */}
          <div className="md:hidden grid gap-3 p-3">
            {visibles.map((f, i) => (
              <motion.button key={f.codigo} type="button" className="lm-card-cot" onClick={() => setVer(f)}
                initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i, 6) * 0.03, duration: 0.26 }} whileTap={{ scale: 0.985 }}>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <span className="font-semibold tabular-nums text-[#0F1A5A] whitespace-nowrap text-[0.95rem]">{f.codigo}</span>
                  <ChipEstado estado={estadoVisible(f)} />
                </div>
                <p className="mt-2 font-semibold text-[#0B1235]">{f.tomador.nombre}</p>
                <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-2">
                  <div className="lm-dato"><dt>RIF / cédula</dt><dd className="tabular-nums">{f.tomador.documento ?? '—'}</dd></div>
                  <div className="lm-dato"><dt>Vence</dt><dd className="tabular-nums">{fecha(f.expiraEn)}</dd></div>
                  <div className="lm-dato"><dt>Creada</dt><dd className="tabular-nums">{fecha(f.creadaEn)}</dd></div>
                  <div className="lm-dato"><dt>Póliza</dt><dd className="tabular-nums">{polizasTxt(f)}</dd></div>
                </dl>
              </motion.button>
            ))}
          </div>
          <div className="pg">
            <span className="tabular-nums">{pagina * POR_PAGINA + 1}–{Math.min((pagina + 1) * POR_PAGINA, total)} de {total} {total === 1 ? 'cotización' : 'cotizaciones'}{total >= 200 ? ' · se muestran las 200 más recientes: afina los filtros para ver otras' : ''}</span>
            {paginas > 1 && (
              <nav className="pg__nums" aria-label="Paginación">
                <button type="button" className="pg__n" disabled={pagina === 0} onClick={() => irA(pagina - 1)} aria-label="Página anterior"><ChevronLeft size={18} /></button>
                {Array.from({ length: paginas }, (_, p) => (
                  <button key={p} type="button" className="pg__n tabular-nums" aria-current={p === pagina ? 'page' : undefined} onClick={() => irA(p)}>{p + 1}</button>
                ))}
                <button type="button" className="pg__n" disabled={pagina >= paginas - 1} onClick={() => irA(pagina + 1)} aria-label="Página siguiente"><ChevronRight size={18} /></button>
              </nav>
            )}
          </div>
        </div>
      ))}

      <Hoja abierta={!!ver} onCerrar={() => setVer(null)} titulo={<span className="tabular-nums">{ver?.codigo}</span>} descripcion="Detalle de la cotización"
        pie={ver && (
          <>
            <Button variant="primary" size="lg" className="flex-1" onClick={() => abrir(ver.codigo)}>Abrir cotización <ArrowRight size={16} /></Button>
            <BotonEstado variant="secondary" size="lg" estado={copiado ? 'exito' : 'reposo'} icono={<Copy size={16} />}
              onClick={() => { void navigator.clipboard.writeText(ver.codigo).then(() => { toast.success('Código copiado', ver.codigo); setCopiado(true); window.setTimeout(() => setCopiado(false), 1600); }); }}>
              Copiar código
            </BotonEstado>
          </>
        )}>
        {ver && <Detalle fila={ver} onAbrir={() => abrir(ver.codigo)} onCambio={(c) => { setVer(c); void buscar(); }} />}
      </Hoja>
    </div>
  );
}
