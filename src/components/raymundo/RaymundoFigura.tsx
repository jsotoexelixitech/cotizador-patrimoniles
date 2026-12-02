import { forwardRef, memo } from 'react';

/**
 * Raymundo de cuerpo entero: ilustración plana articulada por piezas (grupos `data-p`) para animarla con GSAP.
 * Cada grupo articulado dibuja sus piezas en coordenadas de reposo; el punto de giro (hombro, codo, cadera, rodilla, cuello)
 * lo fija `animaciones.ts` con svgOrigin. Decorativo: aria-hidden. Viewbox fijo 220×400 (≈3,9 cabezas de alto).
 */
export const VB_ANCHO = 220;
export const VB_ALTO = 400;

const PIEL = '#F2C9A6';
const PIEL_SOMBRA = '#DFAA84';
const PELO = '#6B4226';
const PELO_OSC = '#47281A';
const CHAQ = '#2E6DBF';
const CHAQ_OSC = '#1F4F96';
const CHAQ_LUZ = '#4A86D6';
const PANT = '#0F1A5A';
const PANT_OSC = '#0A1240';
const ZAPATO = '#1A1A28';
const ROJO = '#E84F51';

/** Espeja una x respecto al eje central (110) para dibujar el lado derecho de la figura. */
const m = (s: 1 | -1, x: number) => (s === 1 ? x : 220 - x);

/** Pierna completa (muslo + pierna + zapato). s=1 izquierda de la pantalla, s=-1 derecha. */
function Pierna({ s }: { s: 1 | -1 }) {
  const k = s === 1 ? 'i' : 'd';
  const X = (x: number) => m(s, x);
  return (
    <g data-p={`pierna-${k}`}>
      <path d={`M${X(73)} 226 L${X(111)} 226 L${X(109)} 304 L${X(77)} 304 Z`} fill={PANT} />
      <path d={`M${X(100)} 228 L${X(111)} 228 L${X(109)} 304 L${X(100)} 304 Z`} fill={PANT_OSC} opacity=".55" />
      <g data-p={`rodilla-${k}`}>
        <path d={`M${X(77)} 298 L${X(109)} 298 L${X(105)} 372 L${X(81)} 372 Z`} fill={PANT} />
        <path d={`M${X(98)} 300 L${X(109)} 300 L${X(105)} 372 L${X(98)} 372 Z`} fill={PANT_OSC} opacity=".55" />
        {/* zapato: punta hacia afuera */}
        <path d={`M${X(79)} 368 L${X(107)} 368 L${X(108)} 380 Q${X(110)} 391 ${X(98)} 392 L${X(70)} 392 Q${X(63)} 391 ${X(68)} 383 Q${X(74)} 378 ${X(79)} 376 Z`} fill={ZAPATO} />
        <path d={`M${X(68)} 386 L${X(108)} 386 L${X(109)} 391 Q${X(108)} 393 ${X(99)} 393 L${X(70)} 393 Q${X(64)} 392 ${X(68)} 386 Z`} fill="#0B0B14" />
        <path d={`M${X(82)} 372 Q${X(92)} 369 ${X(104)} 372`} stroke="#3A3A52" strokeWidth="1.6" fill="none" strokeLinecap="round" />
      </g>
    </g>
  );
}

/** Brazo completo (manga, antebrazo, puño, mano). La mano derecha lleva además el dedo índice para señalar. */
function Brazo({ s }: { s: 1 | -1 }) {
  const k = s === 1 ? 'i' : 'd';
  const X = (x: number) => m(s, x);
  const cx = X(70);
  return (
    <g data-p={`brazo-${k}`}>
      {/* manga superior */}
      <rect x={cx - 12} y="130" width="24" height="82" rx="12" fill={CHAQ} />
      <path d={`M${X(76)} 136 Q${X(82)} 170 ${X(79)} 208 L${X(70)} 210 Q${X(74)} 170 ${X(70)} 136 Z`} fill={CHAQ_OSC} opacity=".4" />
      <g data-p={`antebrazo-${k}`}>
        <rect x={cx - 11} y="196" width="22" height="66" rx="10" fill={CHAQ} />
        <path d={`M${X(76)} 200 Q${X(80)} 230 ${X(79)} 258 L${X(72)} 258 Q${X(75)} 230 ${X(72)} 200 Z`} fill={CHAQ_OSC} opacity=".35" />
        {/* puño de la camisa */}
        <rect x={cx - 12} y="254" width="24" height="9" rx="3" fill="#fff" />
        <g data-p={`mano-${k}`}>
          <ellipse cx={cx} cy="274" rx="9" ry="12" fill={PIEL} />
          <ellipse cx={X(63.8)} cy="273" rx="3.4" ry="7.5" fill={PIEL_SOMBRA} />
          {s === -1 && <rect data-p="dedo" x={cx - 3.5} y="278" width="7" height="20" rx="3.5" fill={PIEL} opacity="0" />}
        </g>
      </g>
    </g>
  );
}

function Cabeza() {
  return (
    <g data-p="cabeza">
      {/* orejas */}
      <ellipse cx="73.5" cy="76" rx="6.5" ry="10" fill={PIEL_SOMBRA} />
      <ellipse cx="146.5" cy="76" rx="6.5" ry="10" fill={PIEL_SOMBRA} />
      {/* cara */}
      <path d="M73 66 Q73 28 110 28 Q147 28 147 66 Q147 102 128 113 Q110 123 92 113 Q73 102 73 66 Z" fill={PIEL} />
      <ellipse cx="86" cy="82" rx="8" ry="5.5" fill="#F0A59A" opacity=".28" />
      <ellipse cx="134" cy="82" rx="8" ry="5.5" fill="#F0A59A" opacity=".28" />
      {/* barba corta */}
      <path d="M73 72 Q72 106 92 115 Q110 124 128 115 Q148 106 147 72 Q143 90 133 93 Q123 88 110 90 Q97 88 87 93 Q77 90 73 72 Z" fill={PELO} />
      <path d="M86 108 Q98 118 110 119 Q122 118 134 108" stroke={PELO_OSC} strokeWidth="1.4" fill="none" opacity=".55" strokeLinecap="round" />
      {/* bigote */}
      <path d="M91 92 Q101 85 110 89 Q119 85 129 92 Q120 96 110 94 Q100 96 91 92 Z" fill={PELO} />
      {/* nariz */}
      <path d="M110 66 Q104 78 106 84 Q110 87 114 84 Q116 78 110 66" fill={PIEL_SOMBRA} opacity=".55" />
      {/* boca: cerrada (sonrisa), media y abierta */}
      <g data-p="boca-cerrada">
        <path d="M95 98 Q110 102 125 98 Q122 108 110 108 Q98 108 95 98 Z" fill="#fff" />
        <path d="M95 98 Q110 102 125 98" stroke="#7B2F2A" strokeWidth="1.6" fill="none" strokeLinecap="round" />
        <path d="M100 104 Q110 107 120 104" stroke="#D8D0DA" strokeWidth="1" fill="none" />
      </g>
      <g data-p="boca-media" opacity="0">
        <path d="M97 98 Q110 100 123 98 Q121 111 110 111 Q99 111 97 98 Z" fill="#7B2A2A" />
        <path d="M98 98.5 Q110 100.5 122 98.5 L121 103 Q110 104.5 99 103 Z" fill="#fff" />
        <ellipse cx="110" cy="108" rx="6" ry="2.8" fill="#D9606A" />
      </g>
      <g data-p="boca-abierta" opacity="0">
        <path d="M98 97 Q110 99 122 97 Q122 115 110 115 Q98 115 98 97 Z" fill="#7B2A2A" />
        <path d="M99 97.6 Q110 99.6 121 97.6 L120 102.5 Q110 104 100 102.5 Z" fill="#fff" />
        <ellipse cx="110" cy="110" rx="7" ry="4" fill="#D9606A" />
      </g>
      {/* ojos que parpadean */}
      <g data-p="ojo-i">
        <ellipse cx="94" cy="64" rx="6.6" ry="5.6" fill="#fff" />
        <circle cx="94.5" cy="64.4" r="3.6" fill="#3B2415" />
        <circle cx="95.7" cy="63" r="1.1" fill="#fff" />
      </g>
      <g data-p="ojo-d">
        <ellipse cx="126" cy="64" rx="6.6" ry="5.6" fill="#fff" />
        <circle cx="126.5" cy="64.4" r="3.6" fill="#3B2415" />
        <circle cx="127.7" cy="63" r="1.1" fill="#fff" />
      </g>
      {/* cejas */}
      <g data-p="cejas">
        <path d="M85 53 Q94 47 104 52" stroke={PELO_OSC} strokeWidth="4.2" strokeLinecap="round" fill="none" />
        <path d="M116 52 Q126 47 135 53" stroke={PELO_OSC} strokeWidth="4.2" strokeLinecap="round" fill="none" />
      </g>
      {/* pelo ondulado peinado hacia atrás */}
      <path d="M69 70 Q60 30 98 19 Q134 8 152 36 Q160 54 151 72 Q150 54 140 47 Q131 42 123 45 Q116 38 104 45 Q93 41 86 52 Q76 56 69 70 Z" fill={PELO} />
      <path d="M82 46 Q96 28 120 30 Q138 33 146 48" stroke={PELO_OSC} strokeWidth="2.2" fill="none" strokeLinecap="round" opacity=".7" />
      <path d="M90 40 Q104 26 126 28" stroke="#8A5A38" strokeWidth="2" fill="none" strokeLinecap="round" opacity=".8" />
      <path d="M76 58 Q86 40 100 36" stroke={PELO_OSC} strokeWidth="2" fill="none" strokeLinecap="round" opacity=".6" />
      <path d="M128 36 Q142 40 148 58" stroke={PELO_OSC} strokeWidth="2" fill="none" strokeLinecap="round" opacity=".6" />
    </g>
  );
}

function Torso() {
  return (
    <g data-p="torso">
      {/* cuello */}
      <path d="M97 104 L123 104 L124 132 Q110 140 96 132 Z" fill={PIEL_SOMBRA} />
      {/* chaqueta */}
      <path d="M62 152 Q60 130 84 125 L136 125 Q160 130 158 152 L157 238 Q110 246 63 238 Z" fill={CHAQ} />
      <path d="M128 130 Q152 134 154 156 L153 238 Q140 241 128 242 Z" fill={CHAQ_OSC} opacity=".4" />
      <path d="M66 150 Q68 134 80 130 L84 150 L82 234 L66 233 Z" fill={CHAQ_LUZ} opacity=".25" />
      {/* camisa blanca abierta */}
      <path d="M92 125 L128 125 L110 202 Z" fill="#fff" />
      <path d="M100 140 L110 202 L120 140 Q110 150 100 140 Z" fill="#E4EAF6" opacity=".7" />
      <path d="M96 125 L110 146 L124 125 L118 123 L110 134 L102 123 Z" fill="#fff" />
      {/* solapas */}
      <path d="M84 125 L96 125 L112 186 L100 202 L88 168 Q82 146 84 125 Z" fill={CHAQ_OSC} />
      <path d="M136 125 L124 125 L108 186 L120 202 L132 168 Q138 146 136 125 Z" fill={CHAQ_OSC} />
      <path d="M110 200 L110 244" stroke={CHAQ_OSC} strokeWidth="1.5" opacity=".6" />
      {/* bolsillo del pecho con el isotipo de La Mundial */}
      <path d="M121 170 L149 170 L149 198 Q135 203 121 198 Z" fill={CHAQ_OSC} opacity=".55" />
      <path d="M121 170 L149 170" stroke="#173F7D" strokeWidth="2" strokeLinecap="round" />
      <g data-p="isotipo">
        <path d="M130 181 L136.5 187.5 L130 194 L123.5 187.5 Z" fill="#6E9BE0" />
        <path d="M139 181 L145.5 187.5 L139 194 L132.5 187.5 Z" fill={PANT} />
        <circle cx="135" cy="176" r="3.6" fill={ROJO} />
      </g>
      {/* costura inferior */}
      <path d="M63 238 Q110 247 157 238" stroke="#173F7D" strokeWidth="1.6" fill="none" opacity=".6" />
    </g>
  );
}

export const RaymundoFigura = memo(forwardRef<SVGSVGElement, { className?: string }>(function RaymundoFigura({ className }, ref) {
  return (
    <svg ref={ref} className={className} viewBox={`0 0 ${VB_ANCHO} ${VB_ALTO}`} aria-hidden="true" focusable="false" overflow="visible">
      <ellipse data-p="sombra" cx="110" cy="393" rx="64" ry="7" fill="#0F1A5A" opacity=".18" />
      <g data-p="respira"><g data-p="balanceo"><g data-p="cuerpo">
        <Pierna s={1} />
        <Pierna s={-1} />
        <Torso />
        <Cabeza />
        <Brazo s={1} />
        <Brazo s={-1} />
      </g></g></g>
    </svg>
  );
}));
