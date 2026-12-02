import gsap from 'gsap';

/**
 * Animaciones de Raymundo (timelines GSAP reutilizables sobre la figura SVG articulada). Todo se mueve con transform/opacity.
 * Cada gesto es interrumpible: `iniciar` mata el gesto en curso y el nuevo parte de la pose en la que haya quedado.
 * El ciclo de reposo (respira, parpadea, se balancea), el de hablar y el de caminar son capas independientes que se combinan.
 */
const ORIGEN: Record<string, string> = {
  'brazo-i': '70 142', 'antebrazo-i': '70 204', 'brazo-d': '150 142', 'antebrazo-d': '150 204',
  'pierna-i': '92 232', 'rodilla-i': '92 302', 'pierna-d': '128 232', 'rodilla-d': '128 302',
  cabeza: '110 118', torso: '110 232', respira: '110 394', balanceo: '110 394', cuerpo: '110 394', sombra: '110 393',
  'ojo-i': '94 64', 'ojo-d': '126 64', cejas: '110 52', 'mano-d': '150 262', 'mano-i': '70 262',
};

/** Pose de reposo: giros en grados de cada articulación. */
export const POSE_BASE: Record<string, number> = {
  'brazo-i': 5, 'antebrazo-i': -3, 'brazo-d': -5, 'antebrazo-d': 3,
  'pierna-i': 0, 'rodilla-i': 0, 'pierna-d': 0, 'rodilla-d': 0, cabeza: 0, torso: 0, 'mano-i': 0, 'mano-d': 0,
};
const BOCAS = ['boca-cerrada', 'boca-media', 'boca-abierta'] as const;

export interface Actor {
  /** Respiración, balanceo y parpadeo (se mantienen mientras viva). */
  reposo(): void;
  /** Boca que alterna mientras `on`; se cierra al terminar. */
  habla(on: boolean): void;
  /** Ciclo de paso (piernas y brazos opuestos + rebote) mientras `on`. */
  camina(on: boolean): void;
  saludar(): gsap.core.Timeline;
  senalar(lado: 'i' | 'd', grados: number): gsap.core.Timeline;
  celebrar(breve?: boolean): gsap.core.Timeline;
  dudar(): gsap.core.Timeline;
  /** Vuelve suavemente a la pose de reposo. */
  aBase(dur?: number): gsap.core.Timeline;
  /** Pose de reposo inmediata (movimiento reducido). */
  quieto(): void;
  pausar(): void;
  reanudar(): void;
  destruir(): void;
}

export function crearActor(svg: SVGSVGElement): Actor {
  const P: Record<string, SVGElement> = {};
  svg.querySelectorAll<SVGElement>('[data-p]').forEach((el) => { P[el.dataset.p ?? ''] = el; });
  const parte = (n: string) => P[n];
  for (const [n, o] of Object.entries(ORIGEN)) if (P[n]) gsap.set(P[n], { svgOrigin: o });
  gsap.set([P['boca-media'], P['boca-abierta'], P.dedo], { opacity: 0 });

  const vivos = new Set<gsap.core.Animation>();
  const alta = <T extends gsap.core.Animation>(a: T): T => { vivos.add(a); return a; };
  let gesto: gsap.core.Timeline | null = null;
  let paso: gsap.core.Timeline | null = null;
  let boca: gsap.core.Tween | null = null;
  let parpadeo: gsap.core.Tween | null = null;
  let hablando = false;

  const ponerBoca = (i: number) => BOCAS.forEach((b, k) => gsap.set(parte(b), { opacity: k === i ? 1 : 0 }));

  /** Tweens de giro hacia una pose (la de reposo + las articulaciones indicadas). */
  const aPose = (tl: gsap.core.Timeline, over: Record<string, number>, dur: number, pos: number | string = '>', ease = 'power2.inOut') => {
    const pose = { ...POSE_BASE, ...over };
    Object.entries(pose).forEach(([n, v], k) => {
      if (!parte(n)) return;
      // Las piernas también vuelven a su altura de reposo (el paso y el salto las levantan).
      tl.to(parte(n), n.startsWith('pierna') ? { rotation: v, y: 0, duration: dur, ease } : { rotation: v, duration: dur, ease }, k === 0 ? pos : '<');
    });
    return tl;
  };

  const iniciar = (tl: gsap.core.Timeline) => {
    gesto?.kill();
    gesto = alta(tl);
    tl.eventCallback('onComplete', () => { vivos.delete(tl); if (gesto === tl) gesto = null; });
    return tl;
  };

  const cerrarBoca = () => { if (!hablando) ponerBoca(0); };

  return {
    reposo() {
      alta(gsap.to(parte('respira'), { scaleY: 1.012, duration: 2.2, ease: 'sine.inOut', yoyo: true, repeat: -1 }));
      gsap.set(parte('balanceo'), { rotation: -0.7 });
      alta(gsap.to(parte('balanceo'), { rotation: 0.7, duration: 3.3, ease: 'sine.inOut', yoyo: true, repeat: -1 }));
      alta(gsap.to(parte('cabeza'), { y: -1.2, duration: 2.6, ease: 'sine.inOut', yoyo: true, repeat: -1 }));
      const parpadear = () => {
        parpadeo = gsap.delayedCall(gsap.utils.random(3, 5), () => {
          gsap.fromTo([parte('ojo-i'), parte('ojo-d')], { scaleY: 1 }, { scaleY: 0.08, duration: 0.07, yoyo: true, repeat: 1, ease: 'power1.inOut', onComplete: parpadear });
        });
      };
      parpadear();
    },
    habla(on) {
      hablando = on;
      boca?.kill();
      if (!on) { ponerBoca(0); return; }
      const siguiente = (prev: number) => {
        // Alterna formas sin repetir la anterior; la boca nunca se queda cerrada mucho rato.
        const opciones = [0, 1, 2, 1].filter((k) => k !== prev);
        const k = opciones[Math.floor(Math.random() * opciones.length)];
        ponerBoca(k);
        boca = gsap.delayedCall(gsap.utils.random(0.09, 0.19), () => siguiente(k));
      };
      siguiente(0);
    },
    camina(on) {
      paso?.kill();
      paso = null;
      if (!on) return;
      const t = gsap.timeline({ repeat: -1, defaults: { ease: 'sine.inOut' } });
      // Un paso = 0,25 s por pierna: la pierna que se levanta flexiona la rodilla; los brazos van en oposición; el cuerpo rebota.
      t.addLabel('a')
        .to(parte('pierna-i'), { y: -9, rotation: -7, duration: 0.25 }, 'a')
        .to(parte('rodilla-i'), { rotation: 22, duration: 0.25 }, 'a')
        .to(parte('pierna-d'), { y: 0, rotation: 5, duration: 0.25 }, 'a')
        .to(parte('rodilla-d'), { rotation: 0, duration: 0.25 }, 'a')
        .to(parte('brazo-i'), { rotation: -9, duration: 0.25 }, 'a')
        .to(parte('antebrazo-i'), { rotation: -26, duration: 0.25 }, 'a')
        .to(parte('brazo-d'), { rotation: -19, duration: 0.25 }, 'a')
        .to(parte('antebrazo-d'), { rotation: 8, duration: 0.25 }, 'a')
        .to(parte('torso'), { rotation: -2, duration: 0.25 }, 'a')
        .to(parte('cuerpo'), { y: -5, duration: 0.125, yoyo: true, repeat: 1, ease: 'power1.out' }, 'a')
        .addLabel('b')
        .to(parte('pierna-d'), { y: -9, rotation: 7, duration: 0.25 }, 'b')
        .to(parte('rodilla-d'), { rotation: -22, duration: 0.25 }, 'b')
        .to(parte('pierna-i'), { y: 0, rotation: -5, duration: 0.25 }, 'b')
        .to(parte('rodilla-i'), { rotation: 0, duration: 0.25 }, 'b')
        .to(parte('brazo-d'), { rotation: 9, duration: 0.25 }, 'b')
        .to(parte('antebrazo-d'), { rotation: 26, duration: 0.25 }, 'b')
        .to(parte('brazo-i'), { rotation: 19, duration: 0.25 }, 'b')
        .to(parte('antebrazo-i'), { rotation: -8, duration: 0.25 }, 'b')
        .to(parte('torso'), { rotation: 2, duration: 0.25 }, 'b')
        .to(parte('cuerpo'), { y: -5, duration: 0.125, yoyo: true, repeat: 1, ease: 'power1.out' }, 'b');
      paso = alta(t);
    },
    saludar() {
      const tl = gsap.timeline();
      tl.to(parte('cejas'), { y: -2.5, duration: 0.2 }, 0).to(parte('dedo'), { opacity: 0, duration: 0.1 }, 0);
      aPose(tl, { 'brazo-d': -118, 'antebrazo-d': -62, cabeza: -4, 'brazo-i': 4 }, 0.38, 0, 'power2.out');
      for (let i = 0; i < 3; i++) {
        tl.to(parte('antebrazo-d'), { rotation: -100, duration: 0.2, ease: 'sine.inOut' });
        tl.to(parte('antebrazo-d'), { rotation: -26, duration: 0.2, ease: 'sine.inOut' });
      }
      tl.to(parte('antebrazo-d'), { rotation: -62, duration: 0.15 });
      tl.to(parte('cejas'), { y: 0, duration: 0.3 }, '>');
      aPose(tl, {}, 0.4, '>+0.1', 'power2.inOut');
      return iniciar(tl);
    },
    senalar(lado, grados) {
      const k = lado;
      const tl = gsap.timeline();
      const sube: Record<string, number> = { [`brazo-${k}`]: grados, [`antebrazo-${k}`]: lado === 'd' ? -4 : 4, cabeza: lado === 'd' ? 4 : -4, torso: lado === 'd' ? 2 : -2 };
      aPose(tl, sube, 0.45, 0, 'back.out(1.4)');
      if (lado === 'd') tl.to(parte('dedo'), { opacity: 1, duration: 0.1 }, '<0.2');
      // El dedo «toca» el aire dos veces para llamar la atención.
      for (let i = 0; i < 2; i++) {
        tl.to(parte(`antebrazo-${k}`), { rotation: lado === 'd' ? -12 : 12, duration: 0.16, ease: 'sine.inOut' });
        tl.to(parte(`antebrazo-${k}`), { rotation: lado === 'd' ? 2 : -2, duration: 0.16, ease: 'sine.inOut' });
      }
      tl.to({}, { duration: 1.1 });
      if (lado === 'd') tl.to(parte('dedo'), { opacity: 0, duration: 0.15 }, '>');
      aPose(tl, {}, 0.45, '<', 'power2.inOut');
      return iniciar(tl);
    },
    celebrar(breve = false) {
      const tl = gsap.timeline();
      const saltos = breve ? 1 : 2;
      tl.call(() => ponerBoca(2), undefined, 0).to(parte('dedo'), { opacity: 0, duration: 0.1 }, 0);
      tl.to(parte('cuerpo'), { scaleY: 0.95, duration: 0.12, ease: 'power1.in' }, 0);
      aPose(tl, { 'brazo-i': breve ? 135 : 152, 'antebrazo-i': 8, 'brazo-d': breve ? -135 : -152, 'antebrazo-d': -8, cabeza: -5, 'rodilla-i': 9, 'rodilla-d': -9 }, 0.22, 0, 'power2.out');
      for (let i = 0; i < saltos; i++) {
        tl.to(parte('cuerpo'), { scaleY: 1, y: -(breve ? 22 : 34), duration: 0.28, ease: 'power2.out' }, i === 0 ? '>-0.04' : '>')
          .to(parte('pierna-i'), { y: -8, duration: 0.28, ease: 'power2.out' }, '<')
          .to(parte('pierna-d'), { y: -8, duration: 0.28, ease: 'power2.out' }, '<')
          .to(parte('cuerpo'), { y: 0, duration: 0.3, ease: 'power2.in' })
          .to([parte('pierna-i'), parte('pierna-d')], { y: 0, duration: 0.3, ease: 'power2.in' }, '<')
          .to(parte('cuerpo'), { scaleY: 0.95, duration: 0.07 })
          .to(parte('cuerpo'), { scaleY: 1, duration: 0.14, ease: 'back.out(3)' });
      }
      tl.to({}, { duration: breve ? 0.1 : 0.45 });
      aPose(tl, {}, 0.4, '>', 'power2.inOut');
      tl.call(() => cerrarBoca());
      return iniciar(tl);
    },
    dudar() {
      const tl = gsap.timeline();
      tl.to(parte('cejas'), { y: -3, duration: 0.25 }, 0).to(parte('dedo'), { opacity: 0, duration: 0.1 }, 0);
      aPose(tl, { cabeza: 9, 'brazo-i': -35, 'antebrazo-i': -136, 'mano-i': 0, torso: -1.5 }, 0.5, 0, 'power2.out');
      tl.to(parte('cabeza'), { rotation: 5, duration: 0.5, ease: 'sine.inOut', yoyo: true, repeat: 1 }, '>0.2');
      tl.to({}, { duration: 1.0 });
      tl.to(parte('cejas'), { y: 0, duration: 0.3 }, '>');
      aPose(tl, {}, 0.5, '<', 'power2.inOut');
      return iniciar(tl);
    },
    aBase(dur = 0.35) {
      const tl = gsap.timeline();
      aPose(tl, {}, dur, 0);
      tl.to(parte('cuerpo'), { y: 0, scaleY: 1, duration: dur }, 0);
      tl.to(parte('dedo'), { opacity: 0, duration: dur }, 0);
      return iniciar(tl);
    },
    quieto() {
      gesto?.kill();
      paso?.kill();
      Object.entries(POSE_BASE).forEach(([n, v]) => { if (parte(n)) gsap.set(parte(n), { rotation: v }); });
      ponerBoca(0);
    },
    pausar() { vivos.forEach((a) => a.pause()); parpadeo?.pause(); boca?.pause(); },
    reanudar() { vivos.forEach((a) => a.resume()); parpadeo?.resume(); boca?.resume(); },
    destruir() {
      vivos.forEach((a) => a.kill());
      vivos.clear();
      parpadeo?.kill();
      boca?.kill();
      gsap.killTweensOf(Object.values(P));
    },
  };
}
