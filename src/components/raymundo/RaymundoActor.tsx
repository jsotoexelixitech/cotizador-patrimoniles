import { useCallback, useEffect, useLayoutEffect, useRef } from 'react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import { ChevronDown, EyeOff } from 'lucide-react';
import { MODO_CLIENTE } from '../../config/modoCliente';
import { useCotizacionStore } from '../../store/cotizacionStore';
import { useRaymundoStore } from '../../store/raymundoStore';
import { useFlujo } from '../../flujo/useFlujo';
import { RAYMUNDO_CARGO, RAYMUNDO_NOMBRE } from '../../flujo/raymundo';
import {
  accionPara, anguloSenalar, duracionCaminata, entradaFuera, posicionSlot, tamanoFigura, ubicarGlobo,
  type Accion, type Caja, type Evento, type Punto, type Slot,
} from '../../flujo/raymundoEscena';
import { useReducedMotion } from '../carga/useReducedMotion';
import { Maquina, useMensajeRaymundo } from '../shell/Raymundo';
import { RaymundoFigura } from './RaymundoFigura';
import { crearActor, type Actor } from './animaciones';

/** Segundos que tarda la pantalla nueva en estar en su sitio (salida 0,17 + entrada 0,42): hasta entonces no se señala. */
const ESPERA_PANTALLA = 0.75;

const visible = (el: Element) => {
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0;
};
function buscarObjetivo(selectores: string[]): Element | null {
  for (const s of selectores) {
    const el = Array.from(document.querySelectorAll(s)).find(visible);
    if (el) return el;
  }
  return null;
}

/**
 * Raymundo de cuerpo entero. Escritorio: vive sobre la escena de la columna izquierda, camina entre sus posiciones, señala hacia la
 * columna derecha y habla con un globo pegado a su cabeza. Móvil: versión compacta que asoma sobre la barra. Una sola instancia;
 * con movimiento reducido queda quieto en pose de reposo. Solo estado visual: no toca datos ni lógica de negocio.
 */
export default function RaymundoActor({ modo }: { modo: 'escritorio' | 'movil' }) {
  const movil = modo === 'movil';
  const texto = useMensajeRaymundo();
  const { pantalla } = useFlujo();
  const quieto = useReducedMotion();
  const setPlegado = useRaymundoStore((s) => s.setPlegado);
  const setOculto = useRaymundoStore((s) => s.setOculto);
  const avisoN = useRaymundoStore((s) => s.aviso?.n ?? 0);
  // Elecciones del usuario: al cambiar alguna (sin cambiar de pantalla) celebra un poco.
  const eleccion = useCotizacionStore((s) => [s.producto, s.rcg.opcion, s.rc.p.opcion, s.rc.e.opcion, s.planSel, s.rc.modo, s.contrato.esContrato].join('|'));

  const capa = useRef<HTMLElement>(null);
  const caja = useRef<HTMLDivElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  const globo = useRef<HTMLDivElement>(null);
  const actor = useRef<Actor | null>(null);
  const slot = useRef<Slot | null>(null);
  const token = useRef(0);
  const primera = useRef(true);
  const fig = useRef<Caja>(tamanoFigura(typeof window === 'undefined' ? 768 : window.innerHeight, !movil));
  const esperas = useRef<gsap.core.Tween[]>([]);
  const caminata = useRef<gsap.core.Tween | null>(null);

  const escenario = useCallback((): Caja => {
    const r = capa.current?.getBoundingClientRect();
    return { w: r?.width ?? 520, h: r?.height ?? 380 };
  }, []);
  const posActual = useCallback((): Punto => ({ x: Number(gsap.getProperty(caja.current, 'x')) || 0, y: Number(gsap.getProperty(caja.current, 'y')) || 0 }), []);

  /** El globo sigue a la cabeza y se queda dentro del escenario (escritorio). */
  const moverGlobo = useCallback(() => {
    const g = globo.current;
    if (!g || movil) return;
    const p = posActual();
    const u = ubicarGlobo({ ...p, ...fig.current }, { w: g.offsetWidth, h: g.offsetHeight }, escenario());
    gsap.set(g, { x: u.x, y: u.y });
    g.dataset.lado = u.lado;
    g.style.setProperty('--cola', `${Math.round(u.cola)}px`);
  }, [escenario, movil, posActual]);

  const colocar = useCallback((p: Punto) => { gsap.set(caja.current, { x: p.x, y: p.y }); moverGlobo(); }, [moverGlobo]);

  const esperar = useCallback((s: number) => new Promise<void>((res) => { esperas.current.push(gsap.delayedCall(s, res)); }), []);
  const esperaLarga = (a: gsap.core.Animation) => new Promise<void>((res) => { a.eventCallback('onComplete', res); });

  const ejecutar = useCallback(async (a: Accion) => {
    const act = actor.current;
    const tk = ++token.current;
    const t0 = performance.now();
    const vigente = () => tk === token.current;
    esperas.current.forEach((e) => e.kill());
    esperas.current = [];
    caminata.current?.kill();
    if (!act) return;
    act.camina(false);
    const esc = escenario();
    if (!movil) {
      if (a.camina) {
        const destino = posicionSlot(a.camina, esc, fig.current);
        if (a.llegaDeFuera) colocar(entradaFuera(esc, fig.current));
        const desde = posActual();
        slot.current = a.camina;
        if (Math.abs(destino.x - desde.x) > 2) {
          act.camina(true);
          caminata.current = gsap.to(caja.current, { x: destino.x, y: destino.y, duration: duracionCaminata(destino.x - desde.x), ease: 'power1.inOut', onUpdate: moverGlobo });
          await esperaLarga(caminata.current);
          if (!vigente()) return;
          act.camina(false);
          act.aBase(0.25);
        } else colocar(destino);
      }
    } else if (a.llegaDeFuera) {
      // Móvil: un paso corto hacia dentro desde el borde.
      gsap.set(caja.current, { x: -fig.current.w * 0.7 });
      act.camina(true);
      caminata.current = gsap.to(caja.current, { x: 4, duration: 0.9, ease: 'power1.out' });
      await esperaLarga(caminata.current);
      if (!vigente()) return;
      act.camina(false);
      act.aBase(0.2);
    }
    for (const paso of a.pasos) {
      if (!vigente()) return;
      if (paso === 'saludar') { await esperaLarga(act.saludar()); }
      else if (paso === 'celebrar') { await esperaLarga(act.celebrar(false)); }
      else if (paso === 'celebrar-breve') { await esperaLarga(act.celebrar(true)); }
      else if (paso === 'dudar') { await esperaLarga(act.dudar()); }
      else if (paso === 'senalar' && !movil) {
        const falta = ESPERA_PANTALLA - (performance.now() - t0) / 1000;
        if (falta > 0) await esperar(falta);
        if (!vigente()) return;
        const meta = buscarObjetivo(a.objetivo);
        const L = capa.current?.getBoundingClientRect();
        if (!meta || !L) continue;
        const r = meta.getBoundingClientRect();
        const p = posActual();
        const hombroD = { x: p.x + fig.current.w * (150 / 220), y: p.y + fig.current.h * (142 / 400) };
        const objetivo = { x: r.left - L.left + Math.min(24, r.width / 2), y: r.top - L.top + Math.min(r.height / 2, 90) };
        const s = anguloSenalar(hombroD, objetivo);
        await esperaLarga(act.senalar(s.lado, s.grados));
      }
    }
  }, [colocar, escenario, esperar, moverGlobo, movil, posActual]);
  const ejecutarRef = useRef(ejecutar);
  ejecutarRef.current = ejecutar;
  const lanzar = useCallback((ev: Evento) => {
    if (quieto) {
      // Movimiento reducido: sin caminar ni gestos; solo se coloca en la posición de la pantalla.
      if (ev.t === 'pantalla' && !movil) {
        const a = accionPara(ev, slot.current);
        if (a.camina) { slot.current = a.camina; colocar(posicionSlot(a.camina, escenario(), fig.current)); }
      }
      return;
    }
    void ejecutarRef.current(accionPara(ev, slot.current));
  }, [colocar, escenario, movil, quieto]);

  // Creación del actor (una vez): reposo vivo, pausa con la pestaña oculta y limpieza al desmontar.
  useGSAP(() => {
    if (!svg.current) return;
    const a = crearActor(svg.current);
    actor.current = a;
    if (quieto) a.quieto(); else a.reposo();
    if (!movil) colocar(posicionSlot('izq', escenario(), fig.current)); else gsap.set(caja.current, { x: 4 });
    const vis = () => (document.hidden ? a.pausar() : a.reanudar());
    document.addEventListener('visibilitychange', vis);
    if (new URLSearchParams(window.location.search).has('rayDebug')) (window as unknown as { __ray: unknown }).__ray = { gsap, actor: a, lanzar: (ev: Evento) => ejecutarRef.current(accionPara(ev, slot.current)), caja: caja.current };
    return () => {
      document.removeEventListener('visibilitychange', vis);
      token.current++;
      esperas.current.forEach((e) => e.kill());
      caminata.current?.kill();
      a.destruir();
      actor.current = null;
    };
  }, { scope: capa, dependencies: [quieto, movil] });

  // Tamaño de la figura y reajuste al cambiar la ventana o la columna.
  useLayoutEffect(() => {
    const ajusta = () => {
      fig.current = tamanoFigura(window.innerHeight, !movil);
      const c = caja.current;
      if (c) { c.style.width = `${fig.current.w}px`; c.style.height = `${fig.current.h}px`; }
      // Si la columna cambió de tamaño y no está caminando, se vuelve a su posición (si camina, el siguiente evento la corrige).
      if (!movil && slot.current && capa.current && !caminata.current?.isActive()) colocar(posicionSlot(slot.current, escenario(), fig.current));
      moverGlobo();
    };
    ajusta();
    const ro = new ResizeObserver(() => ajusta());
    if (capa.current) ro.observe(capa.current);
    if (globo.current) ro.observe(globo.current);
    return () => ro.disconnect();
  }, [colocar, escenario, movil, moverGlobo]);

  // Eventos del flujo: pantalla nueva (camina + gesto), elección (celebra breve) y dato faltante (duda).
  const idPrev = useRef<string | null>(null);
  useEffect(() => {
    if (idPrev.current === pantalla.id) return;
    idPrev.current = pantalla.id;
    const ev: Evento = { t: 'pantalla', id: pantalla.id, primera: primera.current };
    primera.current = false;
    lanzar(ev);
  }, [pantalla.id, lanzar]);
  const eleccionPrev = useRef(eleccion);
  const idDeEleccion = useRef(pantalla.id);
  useEffect(() => {
    if (eleccionPrev.current === eleccion) return;
    eleccionPrev.current = eleccion;
    // Si cambió de pantalla en el mismo instante (auto-avance), manda la pantalla.
    if (idDeEleccion.current !== pantalla.id) { idDeEleccion.current = pantalla.id; return; }
    lanzar({ t: 'eleccion' });
  }, [eleccion, pantalla.id, lanzar]);
  const avisoPrev = useRef(avisoN);
  useEffect(() => {
    if (avisoPrev.current === avisoN) return;
    avisoPrev.current = avisoN;
    if (avisoN > 0) lanzar({ t: 'falta' });
  }, [avisoN, lanzar]);

  const habla = useCallback((v: boolean) => { if (!quieto) actor.current?.habla(v); }, [quieto]);
  useEffect(() => { moverGlobo(); }, [texto, moverGlobo]);

  return (
    <section ref={capa} className={`gf-ray gf-ray--${movil ? 'movil' : 'escena'} no-imprimir`} data-tecnica={!MODO_CLIENTE || undefined} aria-label={`${RAYMUNDO_NOMBRE}, ${RAYMUNDO_CARGO}`}>
      <div ref={caja} className="gf-ray__fig" aria-hidden="true">
        <RaymundoFigura ref={svg} />
      </div>
      <div ref={globo} className="gf-ray__globo" data-lado="der">
        <span className="gf-ray__cola" aria-hidden="true" />
        <p className="gf-ray__quien"><b>{RAYMUNDO_NOMBRE}</b> · {RAYMUNDO_CARGO}</p>
        <div className="gf-ray__msg"><Maquina texto={texto} onHabla={habla} /></div>
        {movil && <button type="button" className="gf-ray__btn" onClick={() => setPlegado(true)} aria-label="Plegar a Raymundo"><ChevronDown size={18} /></button>}
        {!movil && !MODO_CLIENTE && <button type="button" className="gf-ray__btn" onClick={() => setOculto(true)} aria-label="Ocultar a Raymundo" title="Ocultar a Raymundo"><EyeOff size={16} /></button>}
      </div>
    </section>
  );
}
