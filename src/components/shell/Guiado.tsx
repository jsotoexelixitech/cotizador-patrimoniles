import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowLeft, ArrowRight, Check, ChevronUp, Headset, Lightbulb, ListChecks, ShieldCheck } from 'lucide-react';
import NumberFlow from '@number-flow/react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { latir } from '../../anim/latir';
import { prefiereMenosMovimiento } from '../carga/useReducedMotion';
import { MODULE_META, MODULE_STEPS } from '../../config/module.config';
import { MODO_CLIENTE } from '../../config/modoCliente';
import { rifCompleto, useCotizacionStore } from '../../store/cotizacionStore';
import { aseguradoDe, nombreAsegurado } from '../../cotizaciones/asegurado';
import { useCotizacionGuardadaStore } from '../../store/cotizacionGuardadaStore';
import { useParametrosStore } from '../../store/parametrosStore';
import { useWizardStore } from '../../store/wizardStore';
import { useAccionPasoStore, type AccionPaso } from '../../store/accionPasoStore';
import { irAPantalla, retroceder, useFlujo } from '../../flujo/useFlujo';
import { PantallaCtx } from '../../flujo/contexto';
import type { IdPantalla, Pantalla } from '../../flujo/pantallas';
import { BotonEstado } from '../ui/BotonEstado';
import { Button } from '../ui/Button';
import { CheckTrazado } from '../ui/CheckTrazado';
import { Hoja } from '../ui/Hoja';
import { Monto } from '../ui/Monto';
import { Raymundo, MostrarRaymundo } from './Raymundo';
import { useRaymundoStore } from '../../store/raymundoStore';
import { EscenaCotizacion, useEscritorio } from './EscenaCotizacion';
import { PublicarResumen, textoPrima, type Resumen } from './resumen';
import { useResumenStore } from '../../store/resumenStore';

export const NOMBRE_PRODUCTO = {
  rcg: 'RC General', rc: 'RC Patronal / Empresarial', planes: MODO_CLIENTE ? 'Planes de seguro' : 'Planes Sis2000 (prueba)', combo: 'Combo de coberturas',
} as const;
const MODO_RC = { p: 'Solo Patronal', e: 'Solo Empresarial', both: 'Patronal + Empresarial' } as const;

/** Lo ya elegido en cada paso, para el mini-resumen del recorrido. */
function useMinis(resumen: Resumen): Record<number, string | null> {
  const s = useCotizacionStore();
  const step = useWizardStore((w) => w.step);
  const clases = useParametrosStore((p) => p.rcg.clases);
  const codigo = useCotizacionGuardadaStore((g) => g.codigo);
  const riesgo = s.producto === 'rc'
    ? (s.rc.indole.trim() || null)
    : s.producto === 'rcg' ? [clases[s.rcg.clase]?.etiqueta, s.rcg.indole].filter(Boolean).join(' · ') || null
      : s.rcg.actividadEspecifica.trim() || null;
  return {
    1: s.producto ? `${NOMBRE_PRODUCTO[s.producto]}${s.producto === 'rc' ? ` · ${MODO_RC[s.rc.modo]}` : ''}` : null,
    2: step > 2 && s.comun.asegurado.trim() ? [s.comun.asegurado.trim(), s.comun.documento ? rifCompleto(s.comun) : ''].filter(Boolean).join(' · ') : null,
    3: step > 3 ? riesgo : null,
    4: step > 4 ? textoPrima(resumen) : null,
    5: step === 5 ? codigo : null,
  };
}

/** Recorrido (hoja que abre la franja de progreso): los cinco pasos con lo ya elegido; los validados se pueden tocar para volver. */
function Recorrido({ resumen, alIr }: { resumen: Resumen; alIr?: () => void }) {
  const step = useWizardStore((s) => s.step);
  const goTo = useWizardStore((s) => s.goTo);
  const alcanzado = useWizardStore((s) => s.alcanzado);
  const minis = useMinis(resumen);
  const oculto = useRaymundoStore((s) => s.oculto) && !MODO_CLIENTE;
  return (
    <nav aria-label="Pasos de la cotización" className="gf-rec">
      <p className="gf-rec__sobre">Tu recorrido</p>
      <ol className="sv">
        <span className="sv__riel" aria-hidden="true">
          <motion.i initial={false} animate={{ scaleY: (step - 1) / (MODULE_STEPS.length - 1) }} transition={{ type: 'spring', stiffness: 140, damping: 24, mass: 0.9 }} />
        </span>
        {MODULE_STEPS.map(({ n, label }) => {
          const estado = n < step ? 'hecho' : n === step ? 'actual' : 'pendiente';
          return (
            <li key={n}>
              <button type="button" className="sv__paso" data-estado={estado} disabled={n > alcanzado} aria-current={n === step ? 'step' : undefined}
                onClick={() => { goTo(n); window.scrollTo({ top: 0 }); alIr?.(); }}>
                <span className="sv__punto">
                  <AnimatePresence mode="popLayout" initial={false}>
                    <motion.span key={estado === 'hecho' ? 'ok' : 'n'} className="grid place-items-center"
                      initial={{ scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.4, opacity: 0, transition: { duration: 0.1 } }} transition={{ type: 'spring', stiffness: 520, damping: 26 }}>
                      {estado === 'hecho' ? <CheckTrazado size={18} retraso={0.1} /> : n}
                    </motion.span>
                  </AnimatePresence>
                </span>
                <span className="min-w-0 pt-0.5">
                  <span className="sv__t block">{label}</span>
                  {minis[n] && <motion.span className="sv__mini block" initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.35 }}>{minis[n]}</motion.span>}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
      <p className="gf-rec__nota gf-rec__nota--asesor"><Headset size={15} /><span>¿Dudas? Tu asesor de seguros de La Mundial te acompaña en cada paso.</span></p>
      <p className="gf-rec__nota"><ShieldCheck size={15} /><span>Tarifa oficial {MODULE_META.brandName} · la cotización no constituye emisión de póliza</span></p>
    </nav>
  );
}

/** Detalle de la prima (hoja): lo elegido, coberturas resumidas y la nota de la cotización. */
function Recibo({ r }: { r: Resumen }) {
  const producto = useCotizacionStore((s) => s.producto);
  const asegurado = useCotizacionStore((s) => s.comun.asegurado);
  const otro = useCotizacionStore((s) => { const a = aseguradoDe(s.comun); return a ? nombreAsegurado(a) : ''; });
  const codigo = useCotizacionGuardadaStore((g) => g.codigo);
  const step = useWizardStore((w) => w.step);
  const visibles = r.coberturas.slice(0, 6);
  return (
    <div className="rc">
      <div className="rc__cab">
        <p className="rc__sobre">Prima en vivo</p>
        <p className="rc__prima" aria-live="polite">{r.prima == null ? '—' : <Monto valor={r.prima} moneda={r.moneda} />}</p>
        <p className="rc__det">{r.prima == null ? r.vacio : r.opcion || 'Prima total anual'}</p>
      </div>
      <div className="rc__corte" aria-hidden="true" />
      <div className="rc__cuerpo">
        <dl>
          <div className="rc__fila"><dt>Producto</dt><dd>{producto ? NOMBRE_PRODUCTO[producto] : 'Sin elegir'}</dd></div>
          {asegurado.trim() && <div className="rc__fila"><dt>Tomador</dt><dd>{asegurado.trim()}</dd></div>}
          {otro && <div className="rc__fila"><dt>Asegurado</dt><dd>{otro}</dd></div>}
          {r.filas.map((f) => <div key={f.t} className="rc__fila"><dt>{f.t}</dt><dd>{f.v}</dd></div>)}
          {step === 5 && codigo && <div className="rc__fila"><dt>Código</dt><dd className="tabular-nums">{codigo}</dd></div>}
        </dl>
        {visibles.length > 0 && (
          <div className="rc__cob">
            <p className="lm-sub">{r.coberturas.length} {r.coberturas.length === 1 ? 'cobertura' : 'coberturas'}</p>
            <ul className="mt-2">
              {visibles.map((c, i) => (
                <motion.li key={c} initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.12 + i * 0.05, duration: 0.32, ease: [0.22, 1, 0.36, 1] }}>
                  <Check size={14} strokeWidth={3} /><span>{c}</span>
                </motion.li>
              ))}
              {r.coberturas.length > visibles.length && <li className="!text-[#5B6079] pl-[22px]">y {r.coberturas.length - visibles.length} más</li>}
            </ul>
          </div>
        )}
        <p className="rc__nota"><ShieldCheck size={15} /><span>La cotización no constituye emisión de póliza. {MODO_CLIENTE ? 'Guárdala con tu código y vuelve cuando quieras.' : 'Las actividades restringidas quedan sujetas a la mesa técnica.'}</span></p>
      </div>
    </div>
  );
}

/** Chip de prima siempre visible: importe animado (NumberFlow), destello y latido al cambiar; abre el detalle. */
function ChipPrima({ r }: { r: Resumen }) {
  const [abierta, setAbierta] = useState(false);
  const cifra = useRef<HTMLElement>(null);
  const previa = useRef(r.prima);
  const [cambio, setCambio] = useState(0);
  useEffect(() => {
    const hubo = r.prima != null && previa.current !== r.prima;
    previa.current = r.prima;
    if (!hubo || prefiereMenosMovimiento()) return;
    setCambio((n) => n + 1);
    latir(cifra.current, 1.12, 520);
  }, [r.prima]);
  return (
    <>
      <button type="button" className="gf-prima" data-vacia={r.prima == null} onClick={() => setAbierta(true)} aria-label="Ver el detalle de la prima">
        {cambio > 0 && <motion.span key={cambio} className="gf-prima__destello" aria-hidden="true" initial={{ x: '-130%', opacity: 1 }} animate={{ x: '330%', opacity: 0 }} transition={{ duration: 0.8, ease: 'easeOut' }} />}
        {cambio > 0 && <motion.span key={`a${cambio}`} className="gf-prima__aro" aria-hidden="true" initial={{ opacity: 0.9, scale: 1 }} animate={{ opacity: 0, scale: 1.14 }} transition={{ duration: 0.7, ease: 'easeOut' }} />}
        <span className="min-w-0">
          <small>Prima{r.opcion ? ` · ${r.opcion}` : ''}</small>
          <b ref={cifra} aria-live="polite">{r.prima == null ? '—' : <Monto valor={r.prima} moneda={r.moneda} />}</b>
        </span>
        <ChevronUp size={18} className="gf-prima__flecha" aria-hidden="true" />
      </button>
      <Hoja abierta={abierta} onCerrar={() => setAbierta(false)} titulo="Tu cotización" descripcion="Se actualiza con cada dato que indicas.">
        <Recibo r={r} />
      </Hoja>
    </>
  );
}

/**
 * Coberturas de la opción o cotización en curso (las mismas que ya muestra el detalle de la prima). Al empezar, y en el
 * RC General sin suma aún, es la cobertura básica (1); si no hay dato, null.
 */
export function coberturasIncluidas(r: Resumen, producto: 'rcg' | 'rc' | 'planes' | 'combo' | null): number | null {
  if (r.coberturas.length) return r.coberturas.length;
  return producto == null || producto === 'rcg' ? 1 : null;
}

/** Franja de progreso: «Paso X de N», nombre de la pantalla, un segmento por pantalla y la prima en vivo. */
function Progreso({ r }: { r: Resumen }) {
  const { pantallas, indice, pantalla, puedeIr } = useFlujo();
  const producto = useCotizacionStore((s) => s.producto);
  const cobs = coberturasIncluidas(r, producto);
  return (
    <div className="gf-prog no-imprimir">
      <div className="gf-prog__duo">
        <div className="gf-prog__paso">
          <small>Paso</small>
          <b><NumberFlow value={indice + 1} /><i>/{pantallas.length}</i></b>
        </div>
        <div className="gf-prog__cob">
          <small>Coberturas</small>
          <b aria-label={cobs == null ? 'Coberturas: sin dato' : `Coberturas incluidas: ${cobs}`}>{cobs == null ? '—' : <NumberFlow value={cobs} />}</b>
        </div>
      </div>
      <nav className="gf-prog__centro" aria-label="Progreso de la cotización">
        <p className="gf-prog__nombre" aria-live="polite">
          <span className="sr-only">Paso {indice + 1} de {pantallas.length}: </span>
          <AnimatePresence mode="wait" initial={false}>
            <motion.strong key={pantalla.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8, transition: { duration: 0.1 } }} transition={{ duration: 0.3 }}>{pantalla.nombre}</motion.strong>
          </AnimatePresence>
          <span className="gf-prog__etapa">{MODULE_STEPS.find((p) => p.n === pantalla.paso)?.label}</span>
        </p>
        <ol className="gf-prog__pista">
          {pantallas.map((p, i) => (
            <li key={p.id}>
              <button type="button" className="gf-seg" data-estado={i < indice ? 'hecho' : i === indice ? 'actual' : 'pendiente'} disabled={!puedeIr(i) || i === indice}
                aria-label={`Paso ${i + 1}: ${p.nombre}`} aria-current={i === indice ? 'step' : undefined} onClick={() => irAPantalla(i)}>
                <span><motion.i initial={false} animate={{ scaleX: i <= indice ? 1 : 0 }} transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1], delay: i === indice ? 0.08 : 0 }} /></span>
              </button>
            </li>
          ))}
        </ol>
      </nav>
      <ChipPrima r={r} />
    </div>
  );
}

/** Columna izquierda: la escena animada de lo cotizado y, solapándola, la burbuja grande de Raymundo (o su consejo si se ocultó). */
function ColumnaIzquierda({ r, pantalla }: { r: Resumen; pantalla: Pantalla }) {
  const oculto = useRaymundoStore((s) => s.oculto) && !MODO_CLIENTE;
  const escritorio = useEscritorio();
  return (
    <aside className="gf__izq no-imprimir" data-sin-ray={oculto || undefined}>
      <EscenaCotizacion r={r} pantalla={pantalla} />
      {escritorio && !oculto && <Raymundo variante="escena" />}
      {escritorio && oculto && (
        <div className="gf-consejo" aria-live="polite">
          <span className="gf-consejo__ico"><Lightbulb size={18} /></span>
          <AnimatePresence mode="wait" initial={false}>
            <motion.p key={pantalla.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8, transition: { duration: 0.12 } }} transition={{ duration: 0.36, delay: 0.12 }}>{pantalla.consejo}</motion.p>
          </AnimatePresence>
        </div>
      )}
      {escritorio && oculto && <MostrarRaymundo />}
    </aside>
  );
}

/** Barra de navegación fija: Atrás y la acción principal de la pantalla (la misma función que registra StepActions). */
function Navegacion() {
  const accion = useAccionPasoStore((s) => s.accion);
  const { indice } = useFlujo();
  // Entre una pantalla y la siguiente la acción queda un instante sin dueño: se conserva la etiqueta para no parpadear.
  const ultima = useRef<AccionPaso | null>(accion);
  if (accion) ultima.current = accion;
  const a = accion ?? ultima.current;
  return (
    <div className="gf-nav no-imprimir">
      <div className="gf-nav__in">
        {indice > 0 ? <Button variant="secondary" size="lg" onClick={retroceder}><ArrowLeft size={17} /> Atrás</Button> : <span />}
        {a && (
          <BotonEstado variant="primary" size="lg" className="gf-nav__sig" disabled={!accion} estado={a.ocupada ? 'cargando' : a.exito ? 'exito' : 'reposo'} onClick={() => accion?.ejecutar()}>
            {a.etiqueta}{a.avanza && <ArrowRight size={18} className="gf-nav__flecha" />}
          </BotonEstado>
        )}
      </div>
    </div>
  );
}

/**
 * Flujo guiado: franja de progreso, escena con Raymundo a la izquierda, una pantalla corta a la vez y navegación fija. Cada cambio de
 * pantalla desliza en la dirección del avance (la que sale se va rápido; la que entra llega con sus bloques escalonados).
 * `pantallaDe` pinta la pantalla pedida: la que sale sigue pintando la suya mientras se va.
 */
export function Guiado({ pantallaDe }: { pantallaDe: (id: IdPantalla) => ReactNode }) {
  const { indice, pantalla } = useFlujo();
  const quieto = useReducedMotion();
  const anterior = useRef(indice);
  const dir = indice >= anterior.current ? 1 : -1;
  useEffect(() => { anterior.current = indice; }, [indice]);
  const r = useResumenStore((x) => x.resumen);
  const escritorio = useEscritorio();
  return (
        <div className="gf">
          <PublicarResumen />
          <Progreso r={r} />
          <div className="gf__cuerpo">
            <ColumnaIzquierda r={r} pantalla={pantalla} />
            <div className="gf__centro">
              <AnimatePresence mode="wait" custom={dir} initial={false}>
                <motion.section key={pantalla.id} custom={dir} className="gf-esc" data-pantalla={pantalla.id}
                  variants={quieto ? undefined : {
                    entra: (d: number) => ({ opacity: 0, x: 120 * d }),
                    quieta: { opacity: 1, x: 0, transition: { x: { duration: 0.42, ease: [0.22, 1, 0.36, 1] }, opacity: { duration: 0.3 } } },
                    sale: (d: number) => ({ opacity: 0, x: -90 * d, transition: { duration: 0.17, ease: 'easeIn' } }),
                  }}
                  initial="entra" animate="quieta" exit="sale">
                  <PantallaCtx.Provider value={pantalla.id}>
                    <header className="gf-cab">
                      <h1 className="lm-titulo">{pantalla.titulo}</h1>
                      <p className="lm-bajada">{MODO_CLIENTE ? pantalla.bajadaCliente ?? pantalla.bajada : pantalla.bajada}</p>
                    </header>
                    <div className="gf-cont">{pantallaDe(pantalla.id)}</div>
                  </PantallaCtx.Provider>
                </motion.section>
              </AnimatePresence>
            </div>
          </div>
          {!escritorio && <Raymundo variante="movil" />}
          <Navegacion />
        </div>
  );
}
