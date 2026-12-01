import { useEffect, useMemo, useRef, useState } from 'react';
import { CargaCoberturas, CargaMarca } from '../components/carga/CargaMarca';
import { ArrowRight, BadgeCheck, CalendarClock, Check, CreditCard, FlaskConical, FolderSearch, Puzzle, RefreshCw, Search } from 'lucide-react';
import { AnimatePresence, LayoutGroup, motion } from 'motion/react';
import { Aviso } from '../components/ui/Aviso';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/FormField';
import { Segmented } from '../components/ui/Segmented';
import { IlustraRc, IlustraRcg } from '../components/Ilustraciones';
import { Coreo, useEspera } from '../anim/Coreo';
import { cn } from '../lib/utils';
import { importe } from '../tarifas/comun';
import { detalleRamo, filtrarRamos, RAMO_NO_EXISTE, ramoDeBusqueda, seleccionable, type RamoPatrimonial } from '../tarifas/ramos';
import { useCotizacionStore, type Producto } from '../store/cotizacionStore';
import { useNombreRamo } from '../store/comboHook';
import { usePlanesStore } from '../store/planesStore';
import { useWizardStore } from '../store/wizardStore';
import { planesContenedor } from '../tarifas/combo';
import { toast } from '../store/toastStore';
import type { Modo } from '../tarifas/rcp-rce';
import { MODO_CLIENTE } from '../config/modoCliente';
import { esCodigoOficial } from '../api/cotizaciones';

interface TarjetaProducto { id: Producto; nombre: string; detalle: string; desc: string; descCliente?: string; puntos: string[]; Arte?: () => React.ReactNode; Icon?: typeof Puzzle }

const PRODUCTOS: TarjetaProducto[] = [
  {
    id: 'rcg', nombre: 'Responsabilidad Civil General', detalle: MODO_CLIENTE ? 'Para tu negocio' : 'Tarifa RCG', Arte: IlustraRcg,
    desc: 'Daños a terceros por la actividad del asegurado. Tú defines límite y tasa; tres opciones (I, II y III), con o sin contrato.',
    descCliente: 'Daños a terceros por la actividad de tu negocio. Eliges la suma asegurada y comparas tres opciones (I, II y III).',
    puntos: ['Predios y operaciones', 'Con o sin contrato', '3 opciones de suma'],
  },
  {
    id: 'rc', nombre: 'RC Patronal / Empresarial', detalle: MODO_CLIENTE ? 'Para tu equipo de trabajo' : 'RCP · RCE', Arte: IlustraRc,
    desc: 'Responsabilidad del patrono frente a sus trabajadores (LOPCYMAT), calculada sobre la nómina anual.',
    puntos: ['LOPCYMAT', 'Sobre la nómina anual', 'Patronal y/o Empresarial'],
  },
  {
    id: 'planes', nombre: 'Planes Sis2000', detalle: 'Planes con precio fijo · todos los ramos', Icon: FlaskConical,
    desc: 'Los planes que La Mundial tiene cargados en Sis2000 (combinados, RC General…), con su suma y prima. Los nuevos aparecen solos. Emite en QA.',
    puntos: [],
  },
  {
    id: 'combo', nombre: 'Combo de coberturas', detalle: 'Coberturas de un ramo · a la medida', Icon: Puzzle,
    desc: 'Todas las coberturas vigentes de un ramo de Sis2000: eliges cuáles y con qué suma; el cliente ve la prima total. Solo cotiza: para emitir, el combo debe existir como plan.',
    puntos: [],
  },
];

/**
 * «Planes Sis2000» queda oculto (12-nov-2026): para el usuario es lo mismo que «Combo de coberturas».
 * El código sigue; se vuelve a mostrar con VITE_MOSTRAR_PLANES_SIS2000=1 en .env.local.
 */
const MOSTRAR_PLANES = import.meta.env.VITE_MOSTRAR_PLANES_SIS2000 === '1';
/** «Combo de coberturas» también oculto (13-nov-2026); se muestra con VITE_MOSTRAR_COMBO=1. */
const MOSTRAR_COMBO = import.meta.env.VITE_MOSTRAR_COMBO === '1';
const PRODUCTOS_VISIBLES = PRODUCTOS.filter(
  (p) => (p.id !== 'planes' || MOSTRAR_PLANES) && (p.id !== 'combo' || MOSTRAR_COMBO),
);

const MODOS: [Modo, string][] = [['p', 'Solo Patronal (RCP)'], ['e', 'Solo Empresarial (RCE)'], ['both', 'Patronal + Empresarial']];

const pastilla = (activa: boolean) => cn(
  'min-h-11 px-4 py-2 rounded-full text-[0.92rem] font-semibold border-[1.5px] transition-colors duration-200 disabled:opacity-40 disabled:cursor-not-allowed',
  activa ? 'bg-[#0F1A5A] text-white border-[#0F1A5A]' : 'bg-white text-[#3A3F58] border-[#CDD2E4] hover:border-[#2E6DBF]',
);

/** «Ya tengo un código»: trae una cotización guardada (opciones, pago y póliza) sin salir de la portada. */
export function TraerPorCodigo({ boton = 'Traer cotización' }: { boton?: string }) {
  const abrirConsulta = useWizardStore((w) => w.abrirConsulta);
  const [codigo, setCodigo] = useState('');
  const [intento, setIntento] = useState(false);
  const valido = esCodigoOficial(codigo);
  const error = intento && !valido
    ? (/-P\d{6}$/i.test(codigo.trim()) ? 'Ese número es provisional: esa cotización no quedó guardada y no se puede traer. Pide una cotización nueva.' : 'El código tiene esta forma: RCG-2026-000123-7KQ4.')
    : null;
  const buscar = () => { setIntento(true); if (valido) { abrirConsulta(codigo); window.scrollTo({ top: 0 }); } };
  return (
    <form onSubmit={(e) => { e.preventDefault(); buscar(); }} noValidate>
      <div className="cod__fila">
        <Input value={codigo} maxLength={24} placeholder="RCG-2026-000123-7KQ4" className="uppercase tabular-nums" aria-label="Código de cotización" aria-invalid={!!error || undefined}
          onChange={(e) => setCodigo(e.target.value.toUpperCase().replace(/\s+/g, ''))} />
        <Button variant="secondary" size="lg" type="submit"><Search size={16} /> {boton}</Button>
      </div>
      <AnimatePresence initial={false}>
        {error && (
          <motion.div key="e" className="overflow-hidden" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} transition={{ duration: 0.24 }}>
            <p role="alert" className="lm-error lm-error--entra pt-2">{error}</p>
          </motion.div>
        )}
      </AnimatePresence>
    </form>
  );
}

export function ProductoStep() {
  const producto = useCotizacionStore((s) => s.producto);
  const setProducto = useCotizacionStore((s) => s.setProducto);
  const modo = useCotizacionStore((s) => s.rc.modo);
  const setRc = useCotizacionStore((s) => s.setRc);
  const ramoSel = useCotizacionStore((s) => s.ramoSel);
  const setRamoSel = useCotizacionStore((s) => s.setRamoSel);
  const planSel = useCotizacionStore((s) => s.planSel);
  const setPlanSel = useCotizacionStore((s) => s.setPlanSel);
  const nextStep = useWizardStore((w) => w.nextStep);
  const setVista = useWizardStore((w) => w.setVista);
  const { ramos, cargandoRamos, errorRamos, cargarRamos } = usePlanesStore();

  // El combo consulta su propia lista de ramos (RamoCombo).
  useEffect(() => {
    if (producto === 'planes' && !ramos.length && !cargandoRamos && !errorRamos) void cargarRamos();
  }, [producto]); // eslint-disable-line react-hooks/exhaustive-deps

  const ramo = ramos.find((r) => r.cramo === ramoSel);
  const elegido = PRODUCTOS.find((p) => p.id === producto);

  // Entrada coreografiada (GSAP, chunk aparte): hasta que toma el control, los bloques marcados con data-c esperan ocultos.
  const raiz = useRef<HTMLDivElement>(null);
  const [espera, listo, tarde] = useEspera();
  // Solo visual: la tarjeta recién elegida vuelve a trazar el check de su escudo.
  const [pulso, setPulso] = useState<Producto | null>(null);
  const elegir = (id: Producto) => { setProducto(id); setPulso(id); };

  const continuar = () => {
    if (!producto) { toast.warning('Selecciona un producto', 'Elige RC General, RC Patronal / Empresarial, los planes de Sis2000 o un combo de coberturas.'); return; }
    if (producto === 'planes' && !ramo) { toast.warning('Selecciona un ramo', 'Elige el ramo de Sis2000 que deseas cotizar.'); return; }
    if (producto === 'planes' && !ramo?.planes.some((p) => p.cplan === planSel)) { toast.warning('Selecciona un plan', 'Elige el plan de Sis2000 que deseas cotizar.'); return; }
    if (producto === 'combo' && !comboListo()) return;
    nextStep();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div ref={raiz} className={cn('hero', espera && 'coreo-espera')}>
      {!tarde && <Coreo tipo="portada" alcance={raiz} onListo={listo} />}
      <div className="hero__in">
        <div>
          <p data-c="sobre" className="lm-sobre">Paso 1 de 5 · Responsabilidad Civil</p>
          <h1 data-c="titulo">Cotiza la protección de tu operación, <em>de principio a fin.</em></h1>
          <p data-c="bajada" className="hero__bajada">
            {MODO_CLIENTE
              ? 'Elige el seguro de Responsabilidad Civil que necesitas. En pocos pasos tendrás tu prima anual y un código para volver cuando quieras.'
              : 'Tarifa oficial de La Mundial de Seguros: elige el producto, clasifica el riesgo y entrega la cotización lista para pagar en línea.'}
          </p>
          <ul className="hero__puntos">
            <li data-c="punto"><BadgeCheck size={20} /><span>Hasta tres opciones de suma asegurada con su prima anual.</span></li>
            <li data-c="punto"><CalendarClock size={20} /><span>Código de cotización válido por 15 días continuos.</span></li>
            <li data-c="punto"><CreditCard size={20} /><span>Pago en línea: la póliza se emite al confirmarse el pago.</span></li>
          </ul>
          <div data-c="cod" className="cod">
            <p className="font-semibold text-[#0B1235]">¿Ya tienes un código de cotización?</p>
            <p className="lm-ayuda mt-0.5">Tráela para elegir la opción, pagar y recibir la póliza.</p>
            <TraerPorCodigo />
            {!MODO_CLIENTE && (
              <button type="button" className="lm-enlace mt-3 text-[0.9rem]" onClick={() => { setVista('cotizaciones'); window.scrollTo({ top: 0 }); }}>
                <FolderSearch size={16} /> Buscar en todas las cotizaciones
              </button>
            )}
          </div>
        </div>

        <div>
          <p data-c="sub" className="lm-sub mb-4">¿Qué deseas cotizar?</p>
          <LayoutGroup>
            <div className="prod" role="radiogroup" aria-label="Producto a cotizar">
              {PRODUCTOS_VISIBLES.map((p) => {
                const activa = producto === p.id;
                return (
                  // El envoltorio es de la coreografía de entrada (GSAP); el botón, de la interacción (motion): no comparten transform.
                  <div key={p.id} data-c="tarjeta" className="flex min-w-0">
                  <motion.button type="button" role="radio" aria-checked={activa} data-activa={activa} data-pulso={pulso === p.id && activa} className="prod__t w-full"
                    onClick={() => elegir(p.id)}
                    whileHover={{ y: -6 }} whileTap={{ scale: 0.985 }} transition={{ type: 'spring', stiffness: 420, damping: 30 }}>
                    {activa && <motion.span layoutId="prod-aro" className="prod__aro" transition={{ type: 'spring', stiffness: 380, damping: 32 }} />}
                    <AnimatePresence>
                      {activa && (
                        <motion.span className="prod__sello" initial={{ scale: 0, rotate: -40 }} animate={{ scale: 1, rotate: 0 }} exit={{ scale: 0 }} transition={{ type: 'spring', stiffness: 520, damping: 24 }}>
                          <Check size={18} strokeWidth={3} />
                        </motion.span>
                      )}
                    </AnimatePresence>
                    <div className="prod__arte">
                      {p.Arte ? <p.Arte /> : p.Icon && <span className="absolute inset-0 grid place-items-center text-[#0F1A5A]"><p.Icon size={72} strokeWidth={1.4} /></span>}
                    </div>
                    <div className="prod__cuerpo">
                      <p className="lm-sub !text-[#2E6DBF]">{p.detalle}</p>
                      <p className="prod__nom">{p.nombre}</p>
                      <p className="prod__desc">{MODO_CLIENTE ? p.descCliente ?? p.desc : p.desc}</p>
                      {p.puntos.length > 0 && <div className="prod__lista">{p.puntos.map((x) => <span key={x} className="lm-chip lm-chip--gris">{x}</span>)}</div>}
                      <div className="prod__pie"><span>{activa ? 'Seleccionado' : 'Elegir este producto'}</span><ArrowRight size={18} /></div>
                    </div>
                  </motion.button>
                  </div>
                );
              })}
            </div>
          </LayoutGroup>

          {producto === 'planes' && (
            <div className="lm-panel p-5 mt-5">
              <p className="lm-sub mb-3">Ramo de Sis2000</p>
              {cargandoRamos && <CargaMarca compacto mensaje="Consultando los ramos y planes disponibles…" />}
              {errorRamos && (
                <div className="space-y-3">
                  <Aviso tono="error">{errorRamos}</Aviso>
                  <Button variant="secondary" size="sm" onClick={() => void cargarRamos()}><RefreshCw size={13} /> Reintentar</Button>
                </div>
              )}
              <div className="flex flex-wrap gap-2">
                {ramos.map((r) => {
                  const cotizables = r.planes.filter((p) => p.cotizable).length;
                  return (
                    <button key={r.cramo} type="button" disabled={!cotizables} title={cotizables ? undefined : 'Ningún plan de este ramo tiene tarifa en Sis2000.'}
                      onClick={() => setRamoSel(r.cramo)} className={pastilla(ramoSel === r.cramo)}>
                      {r.xramo} <span className="font-normal opacity-75">· {cotizables} {cotizables === 1 ? 'plan' : 'planes'}</span>
                    </button>
                  );
                })}
              </div>

              {ramo && (
                <div className="mt-4">
                  <p className="lm-sub mb-3">Plan · {ramo.xramo}</p>
                  <div className="grid sm:grid-cols-2 gap-3">
                    {ramo.planes.filter((p) => p.cotizable).map((p) => {
                      const activo = planSel === p.cplan;
                      return (
                        <button key={p.cplan} type="button" onClick={() => setPlanSel(p.cplan)} aria-pressed={activo} data-activa={activo} className="lm-opcion">
                          <div className="flex items-start justify-between gap-2">
                            <p className="font-display font-bold text-[#0F1A5A]">{p.xplan}</p>
                            {activo && <span className="lm-check"><Check size={14} strokeWidth={3} /></span>}
                          </div>
                          <p className="font-display text-xl font-bold text-[#0F1A5A] tabular-nums mt-1">USD {importe(p.mprima)}</p>
                          <p className="text-[0.82rem] text-slate-500 mt-1">
                            Suma {importe(p.msumamax)} · {p.qcoberturas} {p.qcoberturas === 1 ? 'cobertura' : 'coberturas'} · {p.cplan}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                  <p className="lm-ayuda mt-2">Prima anual de referencia de Sis2000; se confirma en línea en el paso de cotización.</p>
                </div>
              )}
            </div>
          )}

          {producto === 'combo' && <div className="lm-panel p-5 mt-5"><RamoCombo /></div>}

          <div data-c="sigue">
          <motion.div layout className="sigue">
            {/* «Has elegido»: al elegir (o cambiar) el producto, el texto entra con resorte. */}
            <div className="min-w-0">
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.div key={elegido?.id ?? 'nada'} initial={{ opacity: 0, y: 16, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -10, transition: { duration: 0.12 } }}
                  transition={{ type: 'spring', stiffness: 460, damping: 26 }} style={{ transformOrigin: '0 50%' }}>
                  <p className="text-[0.78rem] font-bold uppercase tracking-[0.14em] text-[#BFC9F2]">{elegido ? 'Has elegido' : 'Para continuar'}</p>
                  <p className="font-display font-bold text-[1.1rem] leading-snug">{elegido ? elegido.nombre : 'Elige uno de los productos'}</p>
                </motion.div>
              </AnimatePresence>
              <AnimatePresence initial={false}>
                {producto === 'rc' && (
                  <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
                    <div className="pt-3"><Segmented etiqueta="¿Qué deseas cotizar?" value={modo} onChange={(v) => setRc({ modo: v })} opciones={MODOS.map(([valor, etiqueta]) => ({ valor, etiqueta }))} /></div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
            <Button variant="primary" size="lg" onClick={continuar}>Continuar <ArrowRight size={16} /></Button>
          </motion.div>
          </div>
        </div>
      </div>
    </div>
  );
}

/** Paso 1 del combo: ramo elegido y sus coberturas cargadas. */
function comboListo(): boolean {
  const cramo = useCotizacionStore.getState().ramoCombo;
  const cat = cramo == null ? undefined : usePlanesStore.getState().catalogos[cramo];
  if (cramo == null) { toast.warning('Selecciona un ramo', 'Busca y elige el ramo de Sis2000 del combo.'); return false; }
  if (!cat || cat.cargando) { toast.warning('Cargando coberturas', 'Espera las coberturas del ramo.'); return false; }
  if (cat.error) { toast.error('No se pudieron cargar las coberturas', cat.error); return false; }
  if (!cat.coberturas?.length) { toast.warning('Ramo sin coberturas', 'Ese ramo no tiene coberturas con tarifa vigente en Sis2000.'); return false; }
  return true;
}

const plural = (n: number, una: string, varias: string) => `${n} ${n === 1 ? una : varias}`;

type FiltroPlan = 'todos' | 'con' | 'sin';

/**
 * Combo: el ramo se busca por nombre o número y solo se elige de la lista de Sis2000 (riesgos-generales/ramos, o los
 * ramos con planes si ese nest-api aún no tiene la ruta); al elegirlo se consultan todas sus coberturas vigentes.
 */
function RamoCombo() {
  const ramoCombo = useCotizacionStore((s) => s.ramoCombo);
  const setRamoCombo = useCotizacionStore((s) => s.setRamoCombo);
  const lista = usePlanesStore((s) => s.ramosCombo);
  const respaldo = usePlanesStore((s) => s.ramosComboRespaldo);
  const cargandoRamos = usePlanesStore((s) => s.cargandoRamosCombo);
  const errorRamos = usePlanesStore((s) => s.errorRamosCombo);
  const cargarRamos = usePlanesStore((s) => s.cargarRamosCombo);
  const catalogo = usePlanesStore((s) => (ramoCombo == null ? undefined : s.catalogos[ramoCombo]));
  const cargarCatalogo = usePlanesStore((s) => s.cargarCatalogo);
  const xramo = useNombreRamo(ramoCombo);
  const [busqueda, setBusqueda] = useState('');
  const [aviso, setAviso] = useState<string | null>(null);
  // Plan contenedor: sin un plan vigente del ramo en Sis2000 el combo se cotiza pero no se emite.
  const contenedores = usePlanesStore((s) => s.contenedores);
  const cargarContenedores = usePlanesStore((s) => s.cargarContenedores);
  const [filtroPlan, setFiltroPlan] = useState<FiltroPlan>('todos');
  const planesDe = (cramo: number) => (contenedores ? planesContenedor(contenedores, cramo).length : null);
  const ramos = useMemo(() => lista ?? [], [lista]);
  const resultados = useMemo(() => {
    const r = filtrarRamos(ramos, busqueda);
    if (filtroPlan === 'todos' || !contenedores) return r;
    return r.filter((x) => (planesContenedor(contenedores, x.cramo).length > 0) === (filtroPlan === 'con'));
  }, [ramos, busqueda, filtroPlan, contenedores]);
  const conPlan = useMemo(
    () => (contenedores ? ramos.filter((x) => planesContenedor(contenedores, x.cramo).length > 0).length : 0),
    [ramos, contenedores],
  );

  useEffect(() => { void cargarContenedores(); }, [cargarContenedores]);
  // Lo escrito no coincide con ningún ramo de la lista: solo se avisa, no se consulta nada.
  const sinCoincidencias = ramos.length > 0 && busqueda.trim() !== '' && resultados.length === 0;
  const mensaje = sinCoincidencias ? RAMO_NO_EXISTE : aviso;

  useEffect(() => {
    if (lista == null && !cargandoRamos && !errorRamos) void cargarRamos();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (ramoCombo != null) void cargarCatalogo(ramoCombo);
  }, [ramoCombo]); // eslint-disable-line react-hooks/exhaustive-deps

  const elegir = (r: RamoPatrimonial) => {
    if (!seleccionable(r)) return;
    setRamoCombo(r.cramo);
    setAviso(null);
  };
  // Enter: el ramo con ese número o el primero elegible de los resultados; si no hay, solo el aviso.
  const elegirConEnter = () => {
    const r = ramoDeBusqueda(ramos, busqueda);
    if (r.ramo) elegir(r.ramo);
    else setAviso(r.aviso);
  };

  const coberturas = catalogo?.coberturas;
  const obligatorias = coberturas?.filter((c) => c.obligatoria).length ?? 0;

  return (
    <div className="mt-4">
      <p className="text-[0.78rem] font-bold text-slate-600 tracking-wide mb-2">Ramo de Sis2000</p>
      <div className="relative max-w-md">
        <Search size={15} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
        <Input
          type="search"
          value={busqueda}
          onChange={(e) => { setBusqueda(e.target.value); setAviso(null); }}
          onKeyDown={(e) => {
            if (e.key !== 'Enter' || e.nativeEvent.isComposing) return;
            e.preventDefault();
            elegirConEnter();
          }}
          placeholder="Buscar ramo por nombre o número"
          aria-label="Buscar ramo por nombre o número"
          autoComplete="off"
          enterKeyHint="search"
          style={{ paddingLeft: '2.5rem' }}
        />
      </div>
      <p className="mt-1.5 text-[0.72rem] text-slate-500">Escribe parte del nombre o el número del ramo; Enter elige el primero de la lista.</p>
      {contenedores && ramos.length > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {([
            ['todos', `Todos (${ramos.length})`],
            ['con', `Con plan · emiten (${conPlan})`],
            ['sin', `Sin plan · solo cotizan (${ramos.length - conPlan})`],
          ] as [FiltroPlan, string][]).map(([id, txt]) => (
            <button key={id} type="button" aria-pressed={filtroPlan === id} onClick={() => setFiltroPlan(id)}
              className={cn('px-3 py-1 rounded-full text-[0.72rem] font-bold border transition-all',
                filtroPlan === id ? 'bg-slate-800 text-white border-slate-800' : 'bg-white text-slate-600 border-slate-200 hover:border-slate-400')}>
              {txt}
            </button>
          ))}
          <span className="text-[0.7rem] text-slate-500">Para emitir, Sis2000 necesita un plan vigente del ramo (como Condominio, que emite con su único plan y las coberturas elegidas).</span>
        </div>
      )}
      {cargandoRamos && <div className="mt-3"><CargaMarca compacto mensaje="Consultando los ramos disponibles…" /></div>}
      {errorRamos && (
        <div className="mt-3 space-y-3">
          <Aviso tono="error">{errorRamos}</Aviso>
          <Button variant="secondary" size="sm" onClick={() => void cargarRamos()}><RefreshCw size={13} /> Reintentar</Button>
        </div>
      )}
      {respaldo && (
        <p className="mt-2 text-[0.72rem] text-slate-500">Este ambiente aún no tiene la lista completa de ramos: se muestran los ramos con planes en Sis2000.</p>
      )}
      {lista && !lista.length && <div className="mt-3"><Aviso>Sis2000 no devolvió ramos patrimoniales.</Aviso></div>}
      {mensaje && <div className="mt-3"><Aviso>{mensaje}</Aviso></div>}
      {resultados.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-2 max-h-72 overflow-y-auto p-0.5">
          {resultados.map((r) => {
            const elegible = seleccionable(r);
            return (
              <button
                key={r.cramo}
                type="button"
                disabled={!elegible}
                aria-pressed={ramoCombo === r.cramo}
                title={elegible ? undefined : 'Sin coberturas con tarifa vigente en Sis2000.'}
                onClick={() => elegir(r)}
                className={cn(
                  'min-h-11 px-5 py-2 rounded-full text-[0.95rem] font-semibold border-2 transition-all duration-200 disabled:opacity-40 disabled:cursor-not-allowed',
                  ramoCombo === r.cramo ? 'bg-[#0F1A5A] text-white border-[#0F1A5A] shadow-md' : 'bg-white text-[#3F4258] border-[#C9CFE4] hover:border-[#2E6DBF] hover:-translate-y-0.5',
                )}
              >
                {r.xramo} <span className="font-normal opacity-75">· {detalleRamo(r)}</span>
                {planesDe(r.cramo) != null && (
                  <span className={cn('ml-2 rounded-full px-1.5 py-px text-[0.62rem] font-bold uppercase tracking-wide border',
                    ramoCombo === r.cramo ? 'border-white/40 text-white'
                      : planesDe(r.cramo) ? 'border-emerald-300 bg-emerald-50 text-emerald-700' : 'border-slate-300 bg-slate-50 text-slate-500')}>
                    {planesDe(r.cramo) ? plural(planesDe(r.cramo) ?? 0, 'plan', 'planes') : 'sin plan'}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}

      {ramoCombo != null && (
        <div className="mt-4">
          {(!catalogo || catalogo.cargando) && (
            <CargaCoberturas mensaje={`Consultando las coberturas de ${xramo}…`} />
          )}
          {catalogo?.error && (
            <div className="space-y-3">
              <Aviso tono="error">{catalogo.error}</Aviso>
              <Button variant="secondary" size="sm" onClick={() => void cargarCatalogo(ramoCombo)}><RefreshCw size={13} /> Reintentar</Button>
            </div>
          )}
          {coberturas && (coberturas.length ? (
            <p className="text-[0.78rem] text-slate-600">
              <strong>{xramo}</strong>: {plural(coberturas.length, 'cobertura', 'coberturas')} con tarifa vigente
              {obligatorias > 0 && `, ${plural(obligatorias, 'obligatoria', 'obligatorias')}`}. Arma el combo en el paso de cotización.
            </p>
          ) : (
            <Aviso>{xramo} no tiene coberturas con tarifa vigente en Sis2000.</Aviso>
          ))}
        </div>
      )}
    </div>
  );
}
