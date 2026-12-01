import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, EyeOff, Eye } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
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

/** Texto que se escribe solo (máquina de escribir con cursor). Un clic lo completa; con movimiento reducido sale entero. */
function Maquina({ texto }: { texto: string }) {
  const [n, setN] = useState(() => (prefiereMenosMovimiento() ? texto.length : 0));
  useEffect(() => {
    if (prefiereMenosMovimiento()) { setN(texto.length); return; }
    setN(0);
    const t = window.setInterval(() => setN((x) => { if (x >= texto.length) { window.clearInterval(t); return x; } return x + 1; }), MS_POR_CARACTER);
    return () => window.clearInterval(t);
  }, [texto]);
  const completo = n >= texto.length;
  return (
    <>
      {/* Lectores de pantalla: el texto completo, no letra por letra. */}
      <span className="sr-only" aria-live="polite">{texto}</span>
      <span aria-hidden="true" className="gf-ray__texto" onClick={() => setN(texto.length)} title={completo ? undefined : 'Clic para ver el mensaje completo'}>
        {texto.slice(0, n)}
        <i className="gf-ray__cursor" data-fin={completo || undefined} />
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

function Avatar({ texto }: { texto: string }) {
  return (
    <motion.span className="gf-ray__avatar" initial={{ scale: 0.5, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 380, damping: 18 }}>
      {/* «Asiente» cada vez que cambia el mensaje. */}
      <motion.span key={texto} className="gf-ray__asiente" initial={{ y: 0, rotate: 0 }} animate={{ y: [0, 3, -1, 0], rotate: [0, -3, 2, 0] }} transition={{ duration: 0.55, ease: 'easeInOut' }}>
        <img src={imagen} alt="" width={160} height={160} decoding="async" />
      </motion.span>
    </motion.span>
  );
}

interface Props { variante: 'lateral' | 'movil' | 'inline'; texto?: string }

/** Raymundo, tu asesor de seguros de La Mundial: burbuja con el mensaje de la pantalla. */
export function Raymundo({ variante, texto: fijo }: Props) {
  return fijo == null ? <ConPantalla variante={variante} /> : <Burbuja variante={variante} texto={fijo} />;
}

function ConPantalla({ variante }: { variante: Props['variante'] }) {
  return <Burbuja variante={variante} texto={useMensajeRaymundo()} />;
}

function Burbuja({ variante, texto }: { variante: Props['variante']; texto: string }) {
  const plegado = useRaymundoStore((s) => s.plegado);
  const setPlegado = useRaymundoStore((s) => s.setPlegado);
  const setOculto = useRaymundoStore((s) => s.setOculto);
  const movil = variante === 'movil';
  if (movil && plegado) {
    return (
      <div className="gf-ray gf-ray--movil gf-ray--plegado no-imprimir">
        <button type="button" className="gf-ray__abrir" onClick={() => setPlegado(false)} aria-label={`Abrir a ${RAYMUNDO_NOMBRE}, ${RAYMUNDO_CARGO}`}>
          <Avatar texto="" />
        </button>
      </div>
    );
  }
  return (
    <section className={`gf-ray gf-ray--${variante} no-imprimir`} data-tecnica={!MODO_CLIENTE || undefined} aria-label={`${RAYMUNDO_NOMBRE}, ${RAYMUNDO_CARGO}`}>
      <Avatar texto={texto} />
      <div className="gf-ray__cuerpo">
        <p className="gf-ray__quien"><b>{RAYMUNDO_NOMBRE}</b> · {RAYMUNDO_CARGO}</p>
        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={texto} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.08 } }} transition={{ duration: 0.2 }}>
            <Maquina texto={texto} />
          </motion.div>
        </AnimatePresence>
      </div>
      {movil && <button type="button" className="gf-ray__btn" onClick={() => setPlegado(true)} aria-label="Plegar a Raymundo"><ChevronDown size={18} /></button>}
      {variante === 'lateral' && !MODO_CLIENTE && <button type="button" className="gf-ray__btn" onClick={() => setOculto(true)} aria-label="Ocultar a Raymundo" title="Ocultar a Raymundo"><EyeOff size={16} /></button>}
    </section>
  );
}

/** Botón para volver a mostrar a Raymundo (vista técnica). */
export function MostrarRaymundo() {
  const setOculto = useRaymundoStore((s) => s.setOculto);
  return <button type="button" className="gf-ray__mostrar no-imprimir" onClick={() => setOculto(false)}><Eye size={14} /> Mostrar a {RAYMUNDO_NOMBRE}</button>;
}
