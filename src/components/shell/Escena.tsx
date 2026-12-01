import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ArrowUpDown, Banknote, Building2, Car, Droplets, FileSignature, Flame, HardHat, HeartPulse, House, Leaf, PartyPopper, Repeat, Scale, ShieldCheck, Signpost, UserCheck, Users, Utensils, type LucideIcon } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Coreo } from '../../anim/Coreo';
import { escalaEscudo, glifoDe, MAX_ICONOS, posicionesIconos, type Glifo, type TipoEscena, type VarianteLocal } from '../../flujo/escena';

/**
 * Escena animada de lo que se cotiza (SVG propio, colores de marca; sin fotos). Es solo presentación: recibe el tipo
 * (negocio o equipo de trabajo), el tipo de local según la clase elegida, la escala del escudo según la suma y las
 * coberturas incluidas, que van entrando como íconos alrededor del escudo. Anima solo transform y opacity.
 */
const AZUL = '#0F1A5A', AZUL3 = '#2E6DBF', VIOLETA = '#663AF3', ROJO = '#E84F51', PLATA = '#ACACAC', CLARO = '#DCE4F8', MEDIO = '#C5D0F0';

const ICONOS: Record<Glifo, LucideIcon> = {
  persona: Users, medica: HeartPulse, predio: Building2, defensa: Scale, auto: Car, fuego: Flame, contrato: FileSignature, dinero: Banknote, escudo: ShieldCheck,
  vecinos: House, agua: Droplets, vigilante: UserCheck, evento: PartyPopper, alimentos: Utensils, ambiente: Leaf, ascensor: ArrowUpDown, aviso: Signpost, contratista: HardHat, cruzada: Repeat,
};
const TINTAS = [AZUL3, VIOLETA, ROJO, AZUL];

/** Ventanas en cuadrícula. */
function Ventanas({ x, y, cols, filas, w = 14, h = 12, dx = 24, dy = 22, fill = CLARO }: { x: number | string; y: number | string; cols: number; filas: number; w?: number; h?: number; dx?: number; dy?: number; fill?: string }) {
  return (
    <g className="es-vent" fill={fill}>
      {Array.from({ length: filas }).flatMap((_, f) => Array.from({ length: cols }).map((__, c) => (
        <rect key={`${f}-${c}`} x={Number(x) + c * dx} y={Number(y) + f * dy} width={w} height={h} rx="2" opacity={(f * 3 + c * 5) % 7 === 0 ? 1 : 0.62} />
      )))}
    </g>
  );
}

/** Un local por tipo de riesgo. Todos apoyan en y=200 y ocupan de x≈70 a x≈290. */
function Local({ v }: { v: VarianteLocal }) {
  switch (v) {
    case 'oficina': return (
      <g>
        <g className="es-pieza"><rect x="216" y="112" width="68" height="88" rx="6" fill={AZUL3} /><Ventanas x="228" y="126" cols={2} filas={3} w={16} dx={26} fill="#fff" /></g>
        <g className="es-pieza"><rect x="106" y="50" width="118" height="150" rx="7" fill={AZUL} /><rect x="163" y="34" width="4" height="18" fill={PLATA} /><circle cx="165" cy="32" r="4" fill={ROJO} />
          <Ventanas x="120" y="66" cols={4} filas={5} /><rect x="152" y="172" width="30" height="28" rx="4" fill="#fff" /><path d="M167 172v28" stroke={AZUL} strokeWidth="2" /></g>
      </g>
    );
    case 'comercio': return (
      <g>
        <g className="es-pieza"><rect x="92" y="108" width="196" height="92" rx="8" fill={AZUL} />
          <rect x="108" y="134" width="100" height="50" rx="6" fill={CLARO} />
          <rect x="116" y="164" width="16" height="20" rx="2" fill={ROJO} /><rect x="138" y="156" width="16" height="28" rx="2" fill={AZUL3} /><rect x="160" y="168" width="16" height="16" rx="2" fill={VIOLETA} /><circle cx="190" cy="176" r="8" fill={ROJO} opacity=".85" />
          <rect x="228" y="134" width="40" height="66" rx="5" fill="#fff" /><circle cx="260" cy="170" r="3.4" fill={ROJO} /></g>
        <g className="es-toldo">
          <path d="M84 108h212l-12-28H96z" fill="#fff" />
          {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => <path key={i} d={`M${96 + i * 25.4} 80h12.7l-3 28h-12.7z`} fill={i % 2 ? AZUL3 : ROJO} />)}
          <rect x="84" y="108" width="212" height="8" rx="4" fill={VIOLETA} opacity=".4" />
        </g>
        <g className="es-pieza"><rect x="124" y="58" width="132" height="18" rx="9" fill="#fff" stroke={AZUL} strokeWidth="2.5" /><rect x="138" y="64" width="60" height="6" rx="3" fill={AZUL3} /><circle cx="236" cy="67" r="4" fill={ROJO} /></g>
      </g>
    );
    case 'servicios': return (
      <g>
        <g className="es-pieza"><rect x="100" y="78" width="180" height="122" rx="8" fill={AZUL} /><Ventanas x="116" y="94" cols={5} filas={3} w={18} dx={32} dy={26} h={14} />
          <rect x="164" y="156" width="52" height="44" rx="5" fill="#fff" /><path d="M190 156v44" stroke={AZUL} strokeWidth="2" /></g>
        <g className="es-toldo"><path d="M152 156h76l-6-16h-64z" fill={VIOLETA} /><path d="M152 156h76v5h-76z" fill={AZUL3} /></g>
        <g className="es-pieza"><circle cx="190" cy="56" r="24" fill={ROJO} /><circle cx="190" cy="56" r="19" fill="none" stroke="#fff" strokeWidth="2" />
          <path d="M181 44v10a4 4 0 0 0 4 4v10M177 44v10M185 44v10" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" fill="none" /><path d="M199 68V44c-5 3-6 9-6 14h6" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" fill="none" /></g>
      </g>
    );
    case 'salud': return (
      <g>
        <g className="es-pieza"><rect x="96" y="108" width="190" height="92" rx="8" fill="#fff" stroke={AZUL} strokeWidth="4" /><Ventanas x="110" y="124" cols={2} filas={2} w={20} h={14} dx={32} dy={26} fill={MEDIO} /><Ventanas x="226" y="124" cols={2} filas={2} w={20} h={14} dx={32} dy={26} fill={MEDIO} /></g>
        <g className="es-pieza"><rect x="156" y="66" width="70" height="134" rx="8" fill={AZUL} /><Ventanas x="170" y="104" cols={2} filas={3} w={16} h={12} dx={26} dy={22} /><rect x="174" y="168" width="34" height="32" rx="5" fill="#fff" /></g>
        <g className="es-cruz"><circle className="es-pulso" cx="191" cy="84" r="24" fill={ROJO} opacity=".16" /><circle cx="191" cy="84" r="20" fill="#fff" /><path d="M185 74h12v7h7v12h-7v7h-12v-7h-7V81h7z" fill={ROJO} transform="translate(0 -3)" /></g>
      </g>
    );
    case 'industria': return (
      <g>
        <g className="es-pieza"><rect x="246" y="64" width="28" height="86" rx="3" fill={AZUL3} /><rect x="246" y="64" width="28" height="12" fill={ROJO} /><rect x="246" y="86" width="28" height="8" fill={ROJO} opacity=".85" />
          <g className="es-humo" fill={PLATA}><circle cx="262" cy="52" r="9" opacity=".55" /><circle cx="272" cy="36" r="12" opacity=".4" /><circle cx="284" cy="18" r="14" opacity=".28" /></g></g>
        <g className="es-pieza"><path d="M84 200V128l44-22v22l44-22v22l44-22v22l44-22v116z" fill={AZUL} />
          <rect x="106" y="150" width="34" height="50" rx="4" fill={CLARO} /><path d="M106 162h34M106 174h34M106 186h34" stroke={AZUL} strokeWidth="2" />
          <Ventanas x="158" y="146" cols={4} filas={1} w={16} h={14} dx={24} fill="#fff" /><rect x="172" y="172" width="64" height="28" rx="3" fill={AZUL3} /></g>
        <g transform="translate(70 126)"><g className="es-engrane"><g className="es-gira" fill="none" stroke={VIOLETA} strokeWidth="5" strokeLinecap="round"><circle r="11" /><path d="M0-19v-5M0 19v5M-19 0h-5M19 0h5M-13-13l-4-4M13 13l4 4M-13 13l-4 4M13-13l4-4" /></g></g></g>
      </g>
    );
    default: return (
      <g className="es-pieza">
        <path d="M96 200v-92l94-44 94 44v92z" fill="#fff" fillOpacity=".7" stroke={AZUL3} strokeWidth="3.5" strokeDasharray="3 9" strokeLinecap="round" strokeLinejoin="round" />
        <rect x="156" y="146" width="68" height="54" rx="4" fill={CLARO} opacity=".8" /><circle cx="190" cy="112" r="14" fill={VIOLETA} opacity=".35" />
        <path d="M190 104v16M182 112h16" stroke="#fff" strokeWidth="3.4" strokeLinecap="round" />
      </g>
    );
  }
}

/** Equipo de trabajo bajo el casco (RC patronal y empresarial). */
function Equipo() {
  const trabajador = (cx: number, color: string, frente = false) => (
    <g className={`es-trab${frente ? ' es-trab--frente' : ''}`}>
      <path d={`M${cx - 30} 200a30 34 0 0 1 60 0z`} fill={frente ? AZUL : MEDIO} />
      <path d={`M${cx - 26} 200v-7h52v7z`} fill={ROJO} opacity={frente ? 0.9 : 0.55} />
      <circle cx={cx} cy="146" r="15" fill={frente ? '#F4D6C0' : '#E7E3F2'} />
      <path d={`M${cx - 19} 144a19 19 0 0 1 38 0z`} fill={color} /><rect x={cx - 23} y="142" width="46" height="6" rx="3" fill={color} /><path d={`M${cx - 6} 128h12v14h-12z`} fill="#fff" opacity=".35" />
    </g>
  );
  return <g transform="translate(174 200) scale(1.42) translate(-174 -200)">{trabajador(112, AZUL3)}{trabajador(236, VIOLETA)}{trabajador(174, ROJO, true)}</g>;
}

function Capa({ tipo, variante, compacta }: { tipo: TipoEscena; variante: VarianteLocal; compacta: boolean }) {
  const id = `esc-${tipo}-${variante}`;
  return (
    <svg viewBox="0 0 480 270" preserveAspectRatio={compacta ? "xMidYMid slice" : "xMidYMax slice"} aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={`${id}-f`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#F3F6FE" /><stop offset="1" stopColor="#DCE4F8" /></linearGradient>
        <radialGradient id={`${id}-s`} cx=".35" cy=".3" r=".8"><stop offset="0" stopColor="#FF9C9D" /><stop offset=".6" stopColor={ROJO} /><stop offset="1" stopColor="#B4232F" /></radialGradient>
      </defs>
      <rect width="480" height="270" fill={`url(#${id}-f)`} />
      <rect x="350" y="-60" width="190" height="190" rx="30" transform="rotate(45 445 35)" fill="#fff" opacity=".55" />
      <rect x="-70" y="150" width="170" height="170" rx="28" transform="rotate(45 15 235)" fill="#fff" opacity=".45" />
      <circle className="es-sol" cx="52" cy="46" r="20" fill={`url(#${id}-s)`} />
      <g className="es-nube" fill="#fff" opacity=".85"><rect x="196" y="30" width="62" height="14" rx="7" /><rect x="214" y="22" width="34" height="14" rx="7" /></g>
      <g className="es-nube es-nube--b" fill="#fff" opacity=".7"><rect x="318" y="62" width="44" height="11" rx="5.5" /><rect x="330" y="55" width="24" height="11" rx="5.5" /></g>
      <rect x="0" y="200" width="480" height="70" fill={MEDIO} opacity=".55" /><rect x="30" y="198" width="420" height="6" rx="3" fill={AZUL} opacity=".18" />
      {tipo === 'equipo' ? (
        <>
          <g opacity=".92" transform="translate(190 22) scale(.68)" className="es-fondo"><Local v={variante} /></g>
          <Equipo />
        </>
      ) : <Local v={variante} />}
    </svg>
  );
}

const CHISPAS: [number, number][] = [[-60, -52], [62, -44], [-70, 10], [72, 18], [0, -82], [40, 58]];

/** El escudo: crece con la suma asegurada; en el resumen celebra con check, anillo y destellos. */
function Escudo({ escala, celebra, quieto }: { escala: number; celebra: boolean; quieto: boolean }) {
  return (
    <motion.div className="es-escudo" initial={quieto ? false : { scale: 0, rotate: -12 }} animate={{ scale: escala, rotate: 0 }} transition={quieto ? { duration: 0 } : { type: 'spring', stiffness: 170, damping: 11, mass: 0.9 }}>
      <span className="es-escudo__vida" data-celebra={celebra || undefined}>
        {celebra && !quieto && [0, 1].map((i) => <motion.span key={i} className="es-escudo__aro" aria-hidden="true" initial={{ scale: 0.7, opacity: 0.7 }} animate={{ scale: 1.9, opacity: 0 }} transition={{ duration: 1.6, repeat: Infinity, delay: i * 0.8, ease: 'easeOut' }} />)}
        <svg viewBox="0 0 100 112" aria-hidden="true" focusable="false">
          <defs><linearGradient id="es-esc-g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor={AZUL3} /><stop offset="1" stopColor={VIOLETA} /></linearGradient></defs>
          <path d="M50 4l42 14v32c0 30-17 50-42 58C25 100 8 80 8 50V18z" fill={celebra ? 'url(#es-esc-g)' : '#fff'} stroke={AZUL} strokeWidth="5" strokeLinejoin="round" />
          <path d="M50 16l30 10v24c0 22-12 38-30 44" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" opacity={celebra ? 0.35 : 0} />
          <motion.path d="M30 56l14 14 28-32" fill="none" stroke={celebra ? '#fff' : ROJO} strokeWidth="8" strokeLinecap="round" strokeLinejoin="round"
            initial={quieto ? false : { pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.5, delay: 0.35, ease: 'easeOut' }} />
        </svg>
      </span>
      {celebra && !quieto && CHISPAS.map(([x, y], i) => (
        <motion.i key={i} className="es-chispa" data-t={i % 3} aria-hidden="true" initial={{ x: 0, y: 0, scale: 0, opacity: 0 }}
          animate={{ x: [0, x, x], y: [0, y, y], scale: [0, 1.2, 0], opacity: [0, 1, 0] }} transition={{ duration: 1.8, delay: 0.3 + i * 0.12, repeat: Infinity, repeatDelay: 1.2, ease: 'easeOut' }} />
      ))}
    </motion.div>
  );
}

interface Props {
  tipo: TipoEscena;
  variante: VarianteLocal;
  /** Suma asegurada (para el tamaño del escudo) y sus límites; sin suma, el escudo queda en su tamaño normal. */
  suma: number | null;
  limites?: [number, number];
  coberturas: string[];
  celebra?: boolean;
  compacta?: boolean;
  /** Elemento extra dentro de la escena (p. ej. el botón de ocultar). */
  children?: ReactNode;
}

export function Escena({ tipo, variante, suma, limites, coberturas, celebra = false, compacta = false, children }: Props) {
  const quieto = !!useReducedMotion();
  const caja = useRef<HTMLDivElement>(null);
  const [medida, setMedida] = useState<{ w: number; h: number }>({ w: 0, h: 0 });
  useEffect(() => {
    const el = caja.current;
    if (!el) return;
    const medir = () => setMedida({ w: el.clientWidth, h: el.clientHeight });
    medir();
    const ro = new ResizeObserver(medir);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const escala = escalaEscudo(suma, limites?.[0], limites?.[1]);
  const maxVisibles = compacta ? 5 : MAX_ICONOS;
  const unicas = useMemo(() => Array.from(new Set(coberturas)), [coberturas]);
  const visibles = unicas.slice(0, maxVisibles);
  const resto = unicas.length - visibles.length;
  const pos = posicionesIconos(visibles.length + (resto > 0 ? 1 : 0), compacta ? 0.9 : escala);
  const tam = compacta ? 30 : 40;
  const descripcion = `${tipo === 'equipo' ? 'Equipo de trabajo' : 'Negocio'} protegido por un escudo${unicas.length ? `, con ${unicas.length} coberturas` : ''}`;
  const origen = { x: medida.w * 0.74 - tam / 2, y: medida.h * 0.48 - tam / 2 };
  return (
    <div ref={caja} className="es" data-compacta={compacta || undefined} data-tipo={tipo} data-variante={variante} data-celebra={celebra || undefined} role="img" aria-label={descripcion}>
      <AnimatePresence initial={false}>
        <motion.div key={`${tipo}-${variante}`} className="es-capa" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.35 } }} transition={{ duration: 0.4 }}>
          <Capa tipo={tipo} variante={variante} compacta={compacta} />
        </motion.div>
      </AnimatePresence>
      <Coreo tipo="escena" alcance={caja} deps={[tipo, variante]} />
      <div className="es-icos" aria-hidden="true" style={{ ['--es-ico' as string]: `${tam}px` }}>
        <div className="es-ancla"><Escudo escala={escala} celebra={celebra} quieto={quieto} /></div>
        <AnimatePresence>
          {visibles.map((c, i) => {
            const Ico = ICONOS[glifoDe(c)];
            const p = pos[i];
            return (
              <motion.span key={c} className="es-ico" title={c} style={{ color: TINTAS[i % TINTAS.length] }}
                initial={{ ...origen, scale: 0, opacity: 0 }}
                animate={{ x: (medida.w * p.x) / 100 - tam / 2, y: (medida.h * p.y) / 100 - tam / 2, scale: 1, opacity: 1 }}
                exit={{ scale: 0, opacity: 0, transition: { duration: 0.15 } }}
                transition={quieto ? { duration: 0 } : { type: 'spring', stiffness: 230, damping: 15, delay: Math.min(i, 8) * 0.06 }}>
                <Ico size={compacta ? 16 : 20} strokeWidth={2.2} />
              </motion.span>
            );
          })}
          {resto > 0 && pos[visibles.length] && (
            <motion.span key="mas" className="es-ico es-ico--mas"
              initial={{ ...origen, scale: 0, opacity: 0 }}
              animate={{ x: (medida.w * pos[visibles.length].x) / 100 - tam / 2, y: (medida.h * pos[visibles.length].y) / 100 - tam / 2, scale: 1, opacity: 1 }}
              transition={quieto ? { duration: 0 } : { type: 'spring', stiffness: 230, damping: 15 }}>+{resto}</motion.span>
          )}
        </AnimatePresence>
      </div>
      {children}
    </div>
  );
}
