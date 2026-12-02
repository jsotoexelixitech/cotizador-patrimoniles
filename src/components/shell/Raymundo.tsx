import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, EyeOff, Eye } from 'lucide-react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import { MODO_CLIENTE } from '../../config/modoCliente';
import { useCotizacionStore } from '../../store/cotizacionStore';
import { useCotizacionGuardadaStore } from '../../store/cotizacionGuardadaStore';
import { useRaymundoStore } from '../../store/raymundoStore';
import { usePlanesStore } from '../../store/planesStore';
import { useFlujo } from '../../flujo/useFlujo';
import { mensajeRaymundo, textoFalta, RAYMUNDO_CARGO, RAYMUNDO_NOMBRE, type ContextoRaymundo } from '../../flujo/raymundo';
import { esJuridico } from '../../solicitudes/representante';
import { prefiereMenosMovimiento } from '../carga/useReducedMotion';
import imagen from '../../assets/raymundo.webp';

const MS_POR_CARACTER = 25;

/** El personaje animado (SVG + GSAP) se carga aparte: GSAP no entra al bundle inicial. */
const RaymundoActor = lazy(() => import('../raymundo/RaymundoActor'));

/**
 * Texto que se escribe solo (máquina de escribir con cursor). Un clic lo completa; con movimiento reducido sale entero.
 * El texto completo ocupa su lugar (invisible) para que la burbuja no cambie de alto mientras se escribe.
 */
export function Maquina({ texto, onHabla }: { texto: string; onHabla?: (v: boolean) => void }) {
  const [n, setN] = useState(() => (prefiereMenosMovimiento() ? texto.length : 0));
  useEffect(() => {
    if (prefiereMenosMovimiento()) { setN(texto.length); return; }
    setN(0);
    const t = window.setInterval(() => setN((x) => { if (x >= texto.length) { window.clearInterval(t); return x; } return x + 1; }), MS_POR_CARACTER);
    return () => window.clearInterval(t);
  }, [texto]);
  const completo = n >= texto.length;
  useEffect(() => { onHabla?.(!completo); }, [completo, onHabla]);
  useEffect(() => () => onHabla?.(false), [onHabla]);
  return (
    <>
      {/* Lectores de pantalla: el texto completo, no letra por letra. */}
      <span className="sr-only" aria-live="polite">{texto}</span>
      <span aria-hidden="true" className="gf-ray__texto" onClick={() => setN(texto.length)} title={completo ? undefined : 'Clic para ver el mensaje completo'}>
        <span className="gf-ray__fantasma">{texto}</span>
        <span className="gf-ray__vivo">{texto.slice(0, n)}<i className="gf-ray__cursor" data-fin={completo || undefined} /></span>
      </span>
    </>
  );
}

/** Mensaje de Raymundo para la pantalla en curso (con la reacción a lo elegido o el aviso de dato faltante). */
export function useMensajeRaymundo(): string {
  const { pantalla } = useFlujo();
  const tipoDoc = useCotizacionStore((s) => s.comun.tipoDoc);
  const contrato = useCotizacionStore((s) => s.contrato.esContrato);
  const producto = useCotizacionStore((s) => s.producto);
  const modo = useCotizacionStore((s) => s.rc.modo);
  const opcionRcg = useCotizacionStore((s) => s.rcg.opcion);
  const opcionP = useCotizacionStore((s) => s.rc.p.opcion);
  const opcionE = useCotizacionStore((s) => s.rc.e.opcion);
  const planSel = useCotizacionStore((s) => s.planSel);
  const plan = usePlanesStore((p) => p.planes.find((x) => x.cplan === planSel)?.nombre ?? '');
  const codigo = useCotizacionGuardadaStore((g) => !!g.codigo);
  const aviso = useRaymundoStore((s) => s.aviso);
  const limpiar = useRaymundoStore((s) => s.limpiarAviso);
  const previa = useRef(pantalla.id);
  useEffect(() => { if (previa.current !== pantalla.id) { previa.current = pantalla.id; limpiar(); } }, [pantalla.id, limpiar]);
  // Un aviso se muestra unos segundos; después Raymundo vuelve al mensaje de la pantalla.
  const [verAviso, setVerAviso] = useState(0);
  useEffect(() => {
    if (!aviso) return;
    setVerAviso(aviso.n);
    const t = window.setTimeout(() => setVerAviso(0), 9000);
    return () => window.clearTimeout(t);
  }, [aviso]);
  const ctx: ContextoRaymundo = useMemo(() => ({
    juridico: esJuridico(tipoDoc), contrato, opcionRcg, opcionP, opcionE, modo, producto, plan, codigo,
  }), [tipoDoc, contrato, opcionRcg, opcionP, opcionE, modo, producto, plan, codigo]);
  if (aviso && verAviso === aviso.n) return textoFalta(aviso.texto);
  return mensajeRaymundo(pantalla.id, ctx);
}

function Avatar({ texto, habla }: { texto: string; habla: boolean }) {
  const quieto = useReducedMotion();
  return (
    <motion.span className="gf-ray__avatar" data-habla={habla || undefined} initial={quieto ? false : { scale: 0.4, opacity: 0, y: 24 }} animate={{ scale: 1, opacity: 1, y: 0 }} transition={{ type: 'spring', stiffness: 320, damping: 14 }}>
      {/* Halo que pulsa mientras Raymundo escribe. */}
      <span className="gf-ray__halo" aria-hidden="true" />
      {/* Flota y «respira» todo el tiempo, muy suave (CSS: solo transform). */}
      <span className="gf-ray__idle">
        {/* «Asiente» cada vez que cambia el mensaje. */}
        <motion.span key={texto} className="gf-ray__asiente" initial={{ y: 0, rotate: 0 }} animate={quieto ? undefined : { y: [0, 6, -2, 0], rotate: [0, -4, 3, 0] }} transition={{ duration: 0.6, ease: 'easeInOut' }}>
          <img src={imagen} alt="" width={512} height={512} decoding="async" />
        </motion.span>
      </span>
    </motion.span>
  );
}

interface Props { variante: 'escena' | 'movil' | 'inline'; texto?: string }

/** Raymundo, tu asesor de seguros de La Mundial: burbuja con el mensaje de la pantalla. */
export function Raymundo({ variante, texto: fijo }: Props) {
  if (fijo != null) return <Burbuja variante={variante} texto={fijo} />;
  return <ConPantalla variante={variante} />;
}

function ConPantalla({ variante }: { variante: Props['variante'] }) {
  const plegado = useRaymundoStore((s) => s.plegado);
  // Escritorio y móvil desplegado: Raymundo de cuerpo entero. Plegado en móvil: el botón con su retrato.
  if (variante === 'escena' || (variante === 'movil' && !plegado)) {
    return <Suspense fallback={null}><RaymundoActor modo={variante === 'escena' ? 'escritorio' : 'movil'} /></Suspense>;
  }
  return <ConTexto variante={variante} />;
}

function ConTexto({ variante }: { variante: Props['variante'] }) {
  return <Burbuja variante={variante} texto={useMensajeRaymundo()} />;
}

function Burbuja({ variante, texto }: { variante: Props['variante']; texto: string }) {
  const plegado = useRaymundoStore((s) => s.plegado);
  const setPlegado = useRaymundoStore((s) => s.setPlegado);
  const setOculto = useRaymundoStore((s) => s.setOculto);
  const [habla, setHabla] = useState(false);
  const movil = variante === 'movil';
  const escena = variante === 'escena';
  if (movil && plegado) {
    return (
      <div className="gf-ray gf-ray--movil gf-ray--plegado no-imprimir">
        <button type="button" className="gf-ray__abrir" onClick={() => setPlegado(false)} aria-label={`Abrir a ${RAYMUNDO_NOMBRE}, ${RAYMUNDO_CARGO}`}>
          <Avatar texto="" habla={false} />
        </button>
      </div>
    );
  }
  return (
    <section className={`gf-ray gf-ray--${variante} no-imprimir`} data-tecnica={!MODO_CLIENTE || undefined} aria-label={`${RAYMUNDO_NOMBRE}, ${RAYMUNDO_CARGO}`}>
      <Avatar texto={texto} habla={habla} />
      <div className="gf-ray__cuerpo">
        <p className="gf-ray__quien"><b>{RAYMUNDO_NOMBRE}</b> · {RAYMUNDO_CARGO}</p>
        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={texto} className="gf-ray__msg" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, transition: { duration: 0.08 } }} transition={{ duration: 0.2 }}>
            <Maquina texto={texto} onHabla={setHabla} />
          </motion.div>
        </AnimatePresence>
      </div>
      {movil && <button type="button" className="gf-ray__btn" onClick={() => setPlegado(true)} aria-label="Plegar a Raymundo"><ChevronDown size={18} /></button>}
      {escena && !MODO_CLIENTE && <button type="button" className="gf-ray__btn" onClick={() => setOculto(true)} aria-label="Ocultar a Raymundo" title="Ocultar a Raymundo"><EyeOff size={16} /></button>}
    </section>
  );
}

/** Botón para volver a mostrar a Raymundo (vista técnica). */
export function MostrarRaymundo() {
  const setOculto = useRaymundoStore((s) => s.setOculto);
  return <button type="button" className="gf-ray__mostrar no-imprimir" onClick={() => setOculto(false)}><Eye size={14} /> Mostrar a {RAYMUNDO_NOMBRE}</button>;
}
