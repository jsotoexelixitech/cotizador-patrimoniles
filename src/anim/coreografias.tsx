/**
 * Coreografías GSAP (timelines, ScrollTrigger, SplitText, DrawSVG). Este módulo se carga con import() dinámico desde
 * `Coreo.tsx`: GSAP no entra al bundle inicial. Todo se limpia al desmontar (useGSAP) y respeta prefers-reduced-motion
 * (gsap.matchMedia): con movimiento reducido solo se muestra el contenido, sin animar.
 *
 * Reparto: aquí van las secuencias (entrada de la portada, revelado al hacer scroll, KPIs, celebración). Lo ligado a
 * estado o interacción (pasos, selección, hojas) es de `motion`; las entradas simples, de clases (tw-animate-css).
 */
import { useRef, type RefObject } from 'react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SplitText } from 'gsap/SplitText';
import { DrawSVGPlugin } from 'gsap/DrawSVGPlugin';

gsap.registerPlugin(useGSAP, ScrollTrigger, SplitText, DrawSVGPlugin);

export type TipoCoreo = 'portada' | 'revelado' | 'kpis' | 'exito' | 'escena';

export interface CoreoProps {
  tipo: TipoCoreo;
  /** Raíz sobre la que se buscan los elementos (y a la que se limita la limpieza). */
  alcance: RefObject<HTMLElement | null>;
  /** Se llama en cuanto los estados iniciales están puestos (o no hay nada que animar): ya se puede mostrar el contenido. */
  onListo?: () => void;
  /** Al cambiar, la coreografía se revierte y se vuelve a montar. */
  deps?: unknown[];
}

/** Único medio que re-monta una coreografía: que el usuario cambie su preferencia de movimiento. */
const CON_MOVIMIENTO = '(prefers-reduced-motion: no-preference)';
const esMovil = () => window.matchMedia('(max-width: 767px)').matches;
type Cond = { movil: boolean };
type Rutina = (raiz: HTMLElement, c: Cond) => void | (() => void);

const todos = (sel: string, raiz: HTMLElement) => gsap.utils.toArray<HTMLElement>(sel, raiz);
/** Deja el elemento como lo pinta el CSS: sin restos en línea de la animación. */
const limpiar = (els: gsap.TweenTarget) => gsap.set(els, { clearProps: 'opacity,visibility,transform,translate,scale,rotate' });
/** Una secuencia nunca dura más que su presupuesto: se comprime, no se corta. */
const tope = (tl: gsap.core.Timeline, seg: number) => { if (tl.duration() > seg) tl.duration(seg); return tl; };

/* ---------- Portada: titular por palabras, beneficios, caja de código, tarjetas e ilustraciones (≤ 1,2 s) ---------- */
const portada: Rutina = (raiz, { movil }) => {
  const sube = (sel: string, y: number, dur: number, en: number, paso = 0) => {
    const els = todos(sel, raiz);
    if (els.length) tl.fromTo(els, { opacity: 0, y }, { opacity: 1, y: 0, duration: dur, stagger: paso }, en);
  };
  const partidos: SplitText[] = [];
  // Al terminar: sin restos en línea y con la «vida» de las ilustraciones (CSS) habilitada; nunca antes, para que las
  // transiciones del CSS no persigan a la entrada.
  const cierre = () => {
    partidos.forEach((p) => p.revert());
    limpiar(todos('[data-c]', raiz));
    gsap.set(todos('[class^="il-"], [class*=" il-"]', raiz), { clearProps: 'all' });
    raiz.setAttribute('data-vivo', '');
  };
  const tl = gsap.timeline({ defaults: { ease: 'power3.out' }, onComplete: cierre });

  if (movil) {
    // Móvil: una sola subida corta y escalonada, sin partir el titular ni animar el interior de las ilustraciones.
    sube('[data-c]', 14, 0.36, 0, 0.045);
    tope(tl, 0.75);
    return () => raiz.removeAttribute('data-vivo');
  }

  sube('[data-c="sobre"]', 10, 0.3, 0);
  const h1 = raiz.querySelector<HTMLElement>('[data-c="titulo"]');
  if (h1) {
    const partes = SplitText.create(h1, { type: 'words', mask: 'words' });
    tl.set(h1, { opacity: 1 }, 0)
      .from(partes.words, { yPercent: 115, duration: 0.55, stagger: 0.026, ease: 'power4.out' }, 0.04);
    partidos.push(partes);
  }
  sube('[data-c="bajada"]', 14, 0.4, 0.26);
  sube('[data-c="punto"]', 12, 0.36, 0.38, 0.06);
  sube('[data-c="cod"]', 16, 0.42, 0.56);
  sube('[data-c="sub"]', 8, 0.3, 0.12);
  const tarjetas = todos('[data-c="tarjeta"]', raiz);
  if (tarjetas.length) tl.fromTo(tarjetas, { opacity: 0, y: 34, scale: 0.97 }, { opacity: 1, y: 0, scale: 1, duration: 0.55, stagger: 0.09 }, 0.14);
  sube('[data-c="sigue"]', 18, 0.42, 0.5);
  sube('[data-c="nota"]', 8, 0.3, 0.62);

  // Ilustraciones: cada pieza entra desde su sitio natural (los atributos del SVG son el estado final).
  tarjetas.forEach((t, i) => {
    const en = 0.3 + i * 0.09;
    const de = (sel: string, desde: gsap.TweenVars, pos: number) => {
      const els = todos(sel, t);
      if (els.length) tl.from(els, { duration: 0.45, ...desde }, en + pos);
    };
    de('.il-edif', { y: 26, opacity: 0, stagger: 0.07 }, 0);
    de('.il-local', { scaleY: 0, transformOrigin: '50% 100%', duration: 0.42 }, 0.04);
    de('.il-toldo', { scaleY: 0, transformOrigin: '50% 0%', ease: 'back.out(1.6)' }, 0.26);
    de('.il-casco', { y: -46, opacity: 0, ease: 'back.out(1.5)' }, 0.06);
    de('.il-gente', { y: 22, opacity: 0, stagger: 0.06 }, 0.2);
    de('.il-sol', { scale: 0, transformOrigin: '50% 50%', ease: 'back.out(2.2)' }, 0.18);
    de('.il-engrane', { scale: 0, rotation: -140, transformOrigin: '50% 50%', ease: 'back.out(1.6)' }, 0.3);
    de('.il-arco', { opacity: 0 }, 0.42);
    de('.il-escudo', { scale: 0, transformOrigin: '50% 60%', ease: 'back.out(1.9)' }, 0.36);
    de('.il-check', { drawSVG: '0%', duration: 0.34, ease: 'power2.out' }, 0.58);
  });
  // Presupuesto de 1,2 s contando la llegada del chunk: la línea de tiempo se queda en 1,05 s.
  tope(tl, 1.05);
  return () => raiz.removeAttribute('data-vivo');
};

/* ---------- Revelado al hacer scroll: bloques y filas que quedan bajo el pliegue (ScrollTrigger) ---------- */
const revelado: Rutina = (raiz, { movil }) => {
  const bajoPliegue = (el: HTMLElement) => el.getBoundingClientRect().top > window.innerHeight * 0.96;
  const preparar = (els: HTMLElement[], y: number) => { els.forEach((e) => e.setAttribute('data-rv', '')); gsap.set(els, { opacity: 0, y }); };
  const mostrar = (dur: number, paso: number) => (lote: Element[]) => {
    gsap.to(lote, {
      opacity: 1, y: 0, duration: dur, stagger: paso, ease: 'power3.out', overwrite: true,
      onComplete: () => { limpiar(lote); lote.forEach((e) => e.removeAttribute('data-rv')); },
    });
  };
  // Cada elemento se evalúa una sola vez. Lo que ya se ve no se toca (llega con la transición del paso); solo lo que
  // está bajo el pliegue espera oculto a que el scroll lo descubra. Vale también para lo que el paso añade después
  // (opciones y coberturas que aparecen al indicar la suma).
  const vistos = new WeakSet<HTMLElement>();
  const nuevos = (sel: string) => todos(sel, raiz).filter((e) => { if (vistos.has(e)) return false; vistos.add(e); return bajoPliegue(e); });
  const disparadores: ScrollTrigger[] = [];
  const escanear = () => {
    const bloques = nuevos('.lm-seccion, .ac__it, .tk, .lm-prima-viva');
    const filas = nuevos('.cb tbody tr, tr.fila-entra');
    if (bloques.length) { preparar(bloques, movil ? 14 : 26); disparadores.push(...ScrollTrigger.batch(bloques, { start: 'top 94%', once: true, onEnter: mostrar(movil ? 0.38 : 0.55, 0.08) })); }
    if (filas.length) { preparar(filas, movil ? 6 : 10); disparadores.push(...ScrollTrigger.batch(filas, { start: 'top 97%', once: true, onEnter: mostrar(0.34, movil ? 0.02 : 0.035) })); }
  };
  escanear();

  // El contenido cambia (bloques que llegan, acordeones, coberturas): se vuelve a mirar y se recalculan los disparadores
  // para que nada quede oculto.
  let t = 0;
  const alDia = () => { window.clearTimeout(t); t = window.setTimeout(() => { escanear(); ScrollTrigger.refresh(); }, 140); };
  const ro = new ResizeObserver(alDia);
  ro.observe(raiz);
  const mo = new MutationObserver(alDia);
  mo.observe(raiz, { childList: true, subtree: true });
  return () => {
    window.clearTimeout(t);
    ro.disconnect();
    mo.disconnect();
    disparadores.forEach((d) => d.kill());
    const pendientes = todos('[data-rv]', raiz);
    gsap.killTweensOf(pendientes);
    limpiar(pendientes);
    pendientes.forEach((e) => e.removeAttribute('data-rv'));
  };
};

/* ---------- KPIs: entran escalonados al llegar a la vista; el conteo lo dispara onListo (NumberFlow) ---------- */
const kpis: Rutina = (raiz, { movil }) => {
  const tarjetas = todos('[data-c]', raiz);
  if (!tarjetas.length) return;
  gsap.set(tarjetas, { opacity: 0, y: movil ? 10 : 18 });
  const tl = gsap.timeline({ paused: true, defaults: { ease: 'power3.out' }, onComplete: () => { limpiar(tarjetas); limpiar(todos('.kpi__marca', raiz)); } });
  tl.to(tarjetas, { opacity: 1, y: 0, duration: 0.45, stagger: movil ? 0.04 : 0.07 }, 0);
  if (!movil) tl.from(todos('.kpi__marca', raiz), { scale: 0, rotation: -30, duration: 0.5, stagger: 0.07, ease: 'back.out(2)' }, 0.12);
  ScrollTrigger.create({ trigger: raiz, start: 'top 92%', once: true, onEnter: () => tl.play() });
};

/* ---------- Póliza emitida: sello que se dibuja, número que se revela y confeti de marca (≤ 2,5 s) ---------- */
const COLORES = ['#FFFFFF', '#2E6DBF', '#E84F51', '#663AF3', '#BFC9F2', '#F6D9A8'];

function confeti(caja: HTMLElement, tl: gsap.core.Timeline, en: number, cantidad: number) {
  const al = gsap.utils.random;
  for (let k = 0; k < cantidad; k++) {
    const p = document.createElement('i');
    const forma = k % 4; // 0 rombo (isotipo) · 1 círculo · 2 cinta · 3 aro
    const tam = al(6, 13);
    const color = COLORES[k % COLORES.length];
    Object.assign(p.style, {
      width: `${forma === 2 ? tam * 0.42 : tam}px`, height: `${forma === 2 ? tam * 1.9 : tam}px`,
      background: forma === 3 ? 'transparent' : color, border: forma === 3 ? `2px solid ${color}` : '0',
      borderRadius: forma === 1 || forma === 3 ? '50%' : '2px', opacity: '0',
    });
    caja.appendChild(p);
    // Dos oleadas: estallido radial desde el sello y, medio compás después, una lluvia más abierta.
    const oleada = k % 3 === 0 ? 0.16 : 0;
    const ang = al(0, Math.PI * 2);
    const dist = al(110, oleada ? 420 : 300);
    const x = Math.cos(ang) * dist;
    const y = Math.sin(ang) * dist * 0.6 - al(20, 70);
    const giro = al(-540, 540);
    const inicio = en + oleada + al(0, 0.08);
    tl.fromTo(p, { x: 0, y: 0, scale: 0.2, opacity: 1, rotation: forma === 0 ? 45 : 0 },
      { x, y, scale: 1, rotation: giro * 0.4, duration: 0.5, ease: 'power3.out' }, inicio)
      .to(p, { y: y + al(120, 240), x: x + al(-46, 46), rotation: giro, rotationX: forma === 2 ? al(360, 900) : 0, duration: al(0.8, 1.05), ease: 'power1.in' }, inicio + 0.42)
      .to(p, { opacity: 0, duration: 0.3, ease: 'none' }, '>-0.3');
  }
}

const exito: Rutina = (raiz, { movil }) => {
  const q = (sel: string) => todos(sel, raiz);
  const tarjeta = q('.ex')[0];
  if (!tarjeta) return;
  const caja = q('.lm-confeti')[0];
  const partidos: SplitText[] = [];
  const tl = gsap.timeline({
    defaults: { ease: 'power3.out' },
    onComplete: () => { partidos.forEach((p) => p.revert()); limpiar([...q('[data-c]'), ...q('.ex__sello')]); caja?.replaceChildren(); },
  });
  const sube = (sel: string, y: number, dur: number, en: number, paso = 0) => {
    if (q(sel).length) tl.fromTo(q(sel), { opacity: 0, y }, { opacity: 1, y: 0, duration: dur, stagger: paso }, en);
  };

  tl.fromTo(tarjeta, { opacity: 0, scale: 0.95, y: 18 }, { opacity: 1, scale: 1, y: 0, duration: 0.45, ease: 'back.out(1.5)' }, 0)
    .fromTo(q('.ex__aro'), { drawSVG: '0%' }, { drawSVG: '100%', duration: 0.55, ease: 'power2.inOut' }, 0.12)
    .fromTo(q('.ex__check'), { drawSVG: '0%' }, { drawSVG: '100%', duration: 0.32, ease: 'power2.out' }, 0.56)
    // Golpe de sello: se asienta con un rebote corto y suelta un halo.
    .fromTo(q('.ex__sello'), { scale: 1.22 }, { scale: 1, duration: 0.5, ease: 'elastic.out(1, 0.55)' }, 0.62)
    .fromTo(q('.ex__halo'), { scale: 0.8, opacity: 0.55, transformOrigin: '50% 50%' }, { scale: 1.9, opacity: 0, duration: 0.7, ease: 'power2.out' }, 0.66);
  if (caja) confeti(caja, tl, 0.68, movil ? 34 : 78);

  const h2 = q('[data-c="titulo"]')[0];
  if (h2 && !movil) {
    const partes = SplitText.create(h2, { type: 'words', mask: 'words' });
    tl.set(h2, { opacity: 1 }, 0).from(partes.words, { yPercent: 115, duration: 0.5, stagger: 0.05, ease: 'power4.out' }, 0.5);
    partidos.push(partes);
  } else sube('[data-c="titulo"]', 12, 0.4, 0.5);
  sube('[data-c="detalle"]', 10, 0.35, 0.72);

  // Número de póliza: la placa entra y los caracteres se descubren uno a uno.
  sube('[data-c="poliza"]', 14, 0.4, 0.86, 0.1);
  q('[data-c="poliza"] b').forEach((b, i) => {
    const partes = SplitText.create(b, { type: 'chars' });
    tl.from(partes.chars, { opacity: 0, yPercent: 60, duration: 0.3, stagger: Math.min(0.03, 0.5 / partes.chars.length), ease: 'back.out(1.7)' }, 0.96 + i * 0.1);
    partidos.push(partes);
  });
  sube('[data-c="acciones"]', 10, 0.35, 1.05);
  sube('[data-c="paso"]', 14, 0.4, 1.25, 0.08);
  tope(tl, 2.5);
  return () => caja?.replaceChildren();
};

/* ---------- Escena del asistente: el local y el equipo llegan armándose cada vez que cambia el tipo de local (≤ 0,9 s) ---------- */
const escena: Rutina = (raiz, { movil }) => {
  const capas = todos('.es-capa', raiz);
  const capa = capas[capas.length - 1];
  if (!capa) return;
  const q = (sel: string) => todos(sel, capa);
  const tl = gsap.timeline({ defaults: { duration: 0.5, ease: 'power3.out' } });
  const de = (sel: string, vars: gsap.TweenVars, en: number) => { const els = q(sel); if (els.length) tl.from(els, vars, en); };
  de('.es-pieza', { y: 34, opacity: 0, stagger: 0.09, ease: 'back.out(1.4)' }, 0);
  de('.es-toldo', { scaleY: 0, transformOrigin: '50% 0%', ease: 'back.out(1.7)' }, 0.22);
  de('.es-vent', { opacity: 0, duration: 0.4 }, 0.3);
  de('.es-trab', { y: 40, opacity: 0, stagger: movil ? 0.05 : 0.1, ease: 'back.out(1.5)' }, 0.1);
  de('.es-fondo', { opacity: 0, duration: 0.4 }, 0);
  de('.es-cruz', { scale: 0, transformOrigin: '50% 50%', ease: 'back.out(2.2)' }, 0.4);
  de('.es-engrane', { scale: 0, rotation: -140, transformOrigin: '50% 50%', ease: 'back.out(1.6)' }, 0.35);
  de('.es-sol', { scale: 0, transformOrigin: '50% 50%', ease: 'back.out(2.2)' }, 0.15);
  tope(tl, 0.9);
};

const RUTINAS: Record<TipoCoreo, Rutina> = { portada, revelado, kpis, exito, escena };

/** Componente sin interfaz (solo un ancla oculta): monta la coreografía sobre su contenedor y la revierte al desmontar. */
export default function Coreografia({ tipo, alcance, onListo, deps = [] }: CoreoProps) {
  const listo = useRef(onListo);
  listo.current = onListo;
  // La raíz es el padre del ancla: cuando el chunk ya está en memoria, este componente monta en el mismo commit que su
  // contenedor y el ref de `alcance` todavía no está asignado al correr el efecto (los hijos van primero).
  const ancla = useRef<HTMLElement>(null);
  useGSAP(() => {
    const raiz = alcance.current ?? ancla.current?.parentElement;
    if (!raiz) { listo.current?.(); return; }
    // Con prefers-reduced-motion la rutina no corre: el contenido queda tal cual, sin animar. En móvil va la versión ligera.
    gsap.matchMedia().add(CON_MOVIMIENTO, () => {
      const salir = RUTINAS[tipo](raiz, { movil: esMovil() });
      return () => { if (typeof salir === 'function') salir(); };
    });
    // Los estados iniciales ya están puestos en línea: se puede quitar el ocultado por CSS sin parpadeo.
    listo.current?.();
  }, { dependencies: [tipo, ...deps], revertOnUpdate: true });
  return <i ref={ancla} hidden data-coreo={tipo} />;
}
