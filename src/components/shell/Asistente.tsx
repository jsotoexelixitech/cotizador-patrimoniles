import { useEffect, useRef, useState } from 'react';
import { Check, ChevronUp, Headset, ShieldCheck } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { latir } from '../../anim/latir';
import { prefiereMenosMovimiento } from '../carga/useReducedMotion';
import { MODULE_STEPS } from '../../config/module.config';
import { MODO_CLIENTE } from '../../config/modoCliente';
import { rifCompleto, useCotizacionStore } from '../../store/cotizacionStore';
import { useCotizacionGuardadaStore } from '../../store/cotizacionGuardadaStore';
import { useParametrosStore } from '../../store/parametrosStore';
import { useWizardStore } from '../../store/wizardStore';
import { useAccionPasoStore } from '../../store/accionPasoStore';
import { importe } from '../../tarifas/comun';
import { BotonEstado } from '../ui/BotonEstado';
import { CheckTrazado } from '../ui/CheckTrazado';
import { Hoja } from '../ui/Hoja';
import { Monto } from '../ui/Monto';
import { ConResumen, textoPrima, type Resumen } from './resumen';

export const NOMBRE_PRODUCTO = {
  rcg: 'RC General', rc: 'RC Patronal / Empresarial', planes: MODO_CLIENTE ? 'Planes de seguro' : 'Planes Sis2000 (prueba)', combo: 'Combo de coberturas',
} as const;
const MODO_RC = { p: 'Solo Patronal', e: 'Solo Empresarial', both: 'Patronal + Empresarial' } as const;

/** Lo ya elegido en cada paso, para el mini-resumen del stepper. */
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

/** Stepper vertical: riel con progreso animado, pasos ya validados clicables y mini-resumen de lo elegido. */
function Pasos({ resumen }: { resumen: Resumen }) {
  const step = useWizardStore((s) => s.step);
  const goTo = useWizardStore((s) => s.goTo);
  const alcanzado = useWizardStore((s) => s.alcanzado);
  const minis = useMinis(resumen);
  const pasos = MODULE_STEPS;
  return (
    <nav aria-label="Pasos de la cotización">
      <ol className="sv">
        <span className="sv__riel" aria-hidden="true">
          <motion.i initial={false} animate={{ scaleY: (step - 1) / (pasos.length - 1) }} transition={{ type: 'spring', stiffness: 140, damping: 24, mass: 0.9 }} />
        </span>
        {pasos.map(({ n, label }) => {
          const estado = n < step ? 'hecho' : n === step ? 'actual' : 'pendiente';
          return (
            <li key={n}>
              <button type="button" className="sv__paso" data-estado={estado} disabled={n > alcanzado} aria-current={n === step ? 'step' : undefined}
                onClick={() => { goTo(n); window.scrollTo({ top: 0 }); }}>
                <span className="sv__punto">
                  {/* Al cumplirse el paso, el número deja sitio a un check que se dibuja; el paso en curso suelta un aro. */}
                  <AnimatePresence mode="popLayout" initial={false}>
                    <motion.span key={estado === 'hecho' ? 'ok' : 'n'} className="grid place-items-center"
                      initial={{ scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.4, opacity: 0, transition: { duration: 0.1 } }} transition={{ type: 'spring', stiffness: 520, damping: 26 }}>
                      {estado === 'hecho' ? <CheckTrazado size={18} retraso={0.1} /> : n}
                    </motion.span>
                  </AnimatePresence>
                </span>
                <span className="min-w-0 pt-0.5">
                  <span className="sv__n block">Paso {n}</span>
                  <span className="sv__t block">{label}</span>
                  {minis[n] && <motion.span className="sv__mini block" initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }}>{minis[n]}</motion.span>}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
      <p className="sv-ayuda"><Headset size={18} className="flex-none mt-0.5 text-[#2E6DBF]" /><span>¿Dudas? Tu asesor de seguros de La Mundial te acompaña en cada paso.</span></p>
    </nav>
  );
}

/** Progreso compacto para móvil y tablet: paso actual y cinco segmentos (los ya validados se pueden tocar). */
function ProgresoCompacto() {
  const step = useWizardStore((s) => s.step);
  const goTo = useWizardStore((s) => s.goTo);
  const alcanzado = useWizardStore((s) => s.alcanzado);
  const actual = MODULE_STEPS.find((p) => p.n === step);
  return (
    <nav className="pc no-imprimir" aria-label="Pasos de la cotización">
      <div className="pc__fila"><span>Paso {step} de {MODULE_STEPS.length}</span><strong>{actual?.label}</strong></div>
      <div className="pc__pista">
        {MODULE_STEPS.map((p) => (
          <button key={p.n} type="button" className="pc__seg" disabled={p.n > alcanzado} aria-label={`Paso ${p.n}: ${p.label}`} aria-current={p.n === step ? 'step' : undefined}
            onClick={() => { goTo(p.n); window.scrollTo({ top: 0 }); }}>
            <span><motion.i initial={false} animate={{ scaleX: p.n <= step ? 1 : 0 }} transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }} /></span>
          </button>
        ))}
      </div>
    </nav>
  );
}

function BotonAccion({ bloque = true }: { bloque?: boolean }) {
  const accion = useAccionPasoStore((s) => s.accion);
  if (!accion) return null;
  return (
    <BotonEstado variant="primary" size="lg" className={bloque ? 'lm-btn--bloque' : ''} estado={accion.ocupada ? 'cargando' : accion.exito ? 'exito' : 'reposo'} onClick={accion.ejecutar}>
      {accion.etiqueta}
    </BotonEstado>
  );
}

/** Recibo en vivo: prima animada, lo elegido, coberturas resumidas y la acción principal del paso. */
function Recibo({ r, conAccion = true }: { r: Resumen; conAccion?: boolean }) {
  const producto = useCotizacionStore((s) => s.producto);
  const asegurado = useCotizacionStore((s) => s.comun.asegurado);
  const codigo = useCotizacionGuardadaStore((g) => g.codigo);
  const step = useWizardStore((w) => w.step);
  const visibles = r.coberturas.slice(0, 4);
  // Al cambiar la prima, el importe late una vez y un destello cruza la cabecera (el conteo lo hace NumberFlow).
  const prima = useRef<HTMLParagraphElement>(null);
  const previa = useRef(r.prima);
  const [destello, setDestello] = useState(0);
  useEffect(() => {
    const cambio = previa.current != null && r.prima != null && previa.current !== r.prima;
    previa.current = r.prima;
    if (!cambio || prefiereMenosMovimiento()) return;
    setDestello((n) => n + 1);
    latir(prima.current);
  }, [r.prima]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="rc">
      <div className="rc__cab">
        {destello > 0 && <motion.span key={destello} className="rc__destello" aria-hidden="true" initial={{ x: '-120%', opacity: 0.9 }} animate={{ x: '320%', opacity: 0 }} transition={{ duration: 0.7, ease: 'easeOut' }} />}
        <p className="rc__sobre">Prima en vivo</p>
        <p ref={prima} className="rc__prima" aria-live="polite">{r.prima == null ? '—' : <Monto valor={r.prima} moneda={r.moneda} />}</p>
        <p className="rc__det">{r.prima == null ? r.vacio : r.opcion || 'Prima total anual'}</p>
      </div>
      <div className="rc__corte" aria-hidden="true" />
      <div className="rc__cuerpo">
        <dl>
          <div className="rc__fila"><dt>Producto</dt><dd>{producto ? NOMBRE_PRODUCTO[producto] : 'Sin elegir'}</dd></div>
          {asegurado.trim() && <div className="rc__fila"><dt>Tomador</dt><dd>{asegurado.trim()}</dd></div>}
          {r.filas.map((f) => <div key={f.t} className="rc__fila"><dt>{f.t}</dt><dd>{f.v}</dd></div>)}
          {step === 5 && codigo && <div className="rc__fila"><dt>Código</dt><dd className="tabular-nums">{codigo}</dd></div>}
        </dl>
        {visibles.length > 0 && (
          <div className="rc__cob">
            <p className="lm-sub">{r.coberturas.length} {r.coberturas.length === 1 ? 'cobertura' : 'coberturas'}</p>
            <ul className="mt-2">
              {visibles.map((c, i) => (
                <motion.li key={c} initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.06, duration: 0.32, ease: [0.22, 1, 0.36, 1] }}>
                  <Check size={14} strokeWidth={3} /><span>{c}</span>
                </motion.li>
              ))}
              {r.coberturas.length > visibles.length && <li className="!text-[#5B6079] pl-[22px]">y {r.coberturas.length - visibles.length} más</li>}
            </ul>
          </div>
        )}
        {conAccion && <div className="mt-5"><BotonAccion /></div>}
        <p className="rc__nota"><ShieldCheck size={15} /><span>La cotización no constituye emisión de póliza. {MODO_CLIENTE ? 'Guárdala con tu código y vuelve cuando quieras.' : 'Las actividades restringidas quedan sujetas a la mesa técnica.'}</span></p>
      </div>
    </div>
  );
}

/** Barra inferior del móvil: prima en vivo (abre el recibo en una hoja) y la acción principal del paso. */
function BarraMovil({ r }: { r: Resumen }) {
  const [abierta, setAbierta] = useState(false);
  return (
    <>
      <div className="bm no-imprimir">
        <button type="button" className="bm__res" onClick={() => setAbierta(true)} aria-label="Ver el detalle de la cotización">
          <ChevronUp size={18} className="text-[#5B6079] flex-none" />
          <span className="min-w-0">
            <small>Prima en vivo</small>
            <b>{r.prima == null ? '—' : `${r.moneda} ${importe(r.prima)}`}</b>
          </span>
        </button>
        <BotonAccion bloque={false} />
      </div>
      <Hoja abierta={abierta} onCerrar={() => setAbierta(false)} titulo="Tu cotización" lado="abajo">
        <Recibo r={r} conAccion={false} />
      </Hoja>
    </>
  );
}

/** Asistente en tres zonas: pasos (izquierda), contenido (centro) y recibo en vivo (derecha). */
export function Asistente({ children }: { children: React.ReactNode }) {
  return (
    <ConResumen>
      {(r) => (
        <>
          <div className="as">
            <aside className="as-lado no-imprimir"><Pasos resumen={r} /></aside>
            <div className="as-centro"><ProgresoCompacto />{children}</div>
            <aside className="as-lado no-imprimir" aria-label="Resumen de tu cotización"><Recibo r={r} /></aside>
          </div>
          <BarraMovil r={r} />
        </>
      )}
    </ConResumen>
  );
}
