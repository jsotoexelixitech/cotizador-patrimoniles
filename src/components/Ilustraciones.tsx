/**
 * Ilustraciones propias (SVG plano, geometría del isotipo: rombos y esfera) en los colores del manual de marca.
 * Decorativas: van con aria-hidden; el texto de la tarjeta dice lo mismo.
 * Las piezas llevan clases `il-*`: la entrada de la portada las coreografía con GSAP (toldo que baja, escudo que crece,
 * check que se dibuja) y el CSS les da vida sutil al pasar el cursor o al elegir la tarjeta.
 */
const AZUL = '#0F1A5A';
const AZUL3 = '#2E6DBF';
const ROJO = '#E84F51';
const VIOLETA = '#663AF3';

function Fondo({ id, sinPlano = false }: { id: string; sinPlano?: boolean }) {
  return (
    <>
      <defs>
        <linearGradient id={`${id}-f`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#EEF2FD" /><stop offset="1" stopColor="#DCE4F8" /></linearGradient>
        <linearGradient id={`${id}-a`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor={AZUL3} /><stop offset="1" stopColor={VIOLETA} /></linearGradient>
        <radialGradient id={`${id}-s`} cx=".35" cy=".3" r=".8"><stop offset="0" stopColor="#FF9C9D" /><stop offset=".6" stopColor={ROJO} /><stop offset="1" stopColor="#B4232F" /></radialGradient>
      </defs>
      {!sinPlano && (
        <>
          <rect width="480" height="270" fill={`url(#${id}-f)`} />
          <rect x="352" y="-70" width="190" height="190" rx="30" transform="rotate(45 447 25)" fill="#fff" opacity=".55" />
          <rect x="-70" y="170" width="170" height="170" rx="28" transform="rotate(45 15 255)" fill="#fff" opacity=".45" />
        </>
      )}
    </>
  );
}

/** RC General: un local abierto al público, protegido por un escudo; terceros alrededor. */
export function IlustraRcg({ entera = false }: { entera?: boolean } = {}) {
  return (
    <svg viewBox="0 0 480 270" preserveAspectRatio={entera ? "xMidYMid meet" : "xMidYMid slice"} aria-hidden="true">
      <Fondo id="rcg" sinPlano={entera} />
      <circle className="il-sol" cx="392" cy="62" r="24" fill="url(#rcg-s)" />
      {/* edificios de fondo */}
      <g className="il-edif">
        <rect x="64" y="104" width="62" height="126" rx="6" fill="#C5D0F0" />
        {[0, 1, 2, 3].map((f) => [0, 1].map((c) => <rect key={`${f}${c}`} x={76 + c * 22} y={118 + f * 24} width="14" height="12" rx="2" fill="#fff" opacity=".8" />))}
      </g>
      <g className="il-edif">
        <rect x="338" y="124" width="74" height="106" rx="6" fill="#C5D0F0" />
        {[0, 1, 2].map((f) => [0, 1, 2].map((c) => <rect key={`b${f}${c}`} x={349 + c * 19} y={138 + f * 24} width="12" height="12" rx="2" fill="#fff" opacity=".8" />))}
      </g>
      {/* local */}
      <g className="il-local">
        <rect x="140" y="92" width="184" height="138" rx="10" fill={AZUL} />
        <rect x="158" y="150" width="62" height="52" rx="6" fill="#DCE4F8" />
        <path d="M158 176h62M189 150v52" stroke={AZUL} strokeWidth="3" />
        <rect x="244" y="150" width="56" height="80" rx="6" fill="#fff" />
        <circle cx="289" cy="192" r="4" fill={ROJO} />
      </g>
      <g className="il-toldo">
        <path d="M132 92h200l-14 36a10 10 0 0 1-9 6H155a10 10 0 0 1-9-6z" fill="url(#rcg-a)" />
        {[0, 1, 2, 3, 4].map((i) => <path key={i} d={`M${150 + i * 36} 92h18l-4 42h-18z`} fill="#fff" opacity=".28" />)}
      </g>
      <rect x="40" y="228" width="400" height="6" rx="3" fill={AZUL} opacity=".2" />
      {/* escudo */}
      <g className="il-escudo">
        <path d="M356 150l44 14v36c0 26-18 46-44 56-26-10-44-30-44-56v-36z" fill="#fff" stroke={AZUL} strokeWidth="5" strokeLinejoin="round" />
        <path className="il-check" d="M337 204l14 14 26-30" fill="none" stroke={ROJO} strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" />
      </g>
      {/* terceros */}
      <g className="il-gente" fill={AZUL3}><circle cx="96" cy="196" r="10" /><path d="M78 232a18 18 0 0 1 36 0z" /></g>
      <g className="il-gente" fill={VIOLETA} opacity=".85"><circle cx="124" cy="204" r="8" /><path d="M110 232a14 14 0 0 1 28 0z" /></g>
      <path className="il-arco" d="M100 172c30-40 150-64 232-22" fill="none" stroke={AZUL} strokeWidth="2.5" strokeDasharray="2 9" strokeLinecap="round" opacity=".55" />
    </svg>
  );
}

/** RC Patronal / Empresarial: el equipo de trabajo bajo el casco y el escudo del patrono. */
export function IlustraRc({ entera = false }: { entera?: boolean } = {}) {
  return (
    <svg viewBox="0 0 480 270" preserveAspectRatio={entera ? "xMidYMid meet" : "xMidYMid slice"} aria-hidden="true">
      <Fondo id="rc" sinPlano={entera} />
      <circle className="il-sol" cx="88" cy="64" r="22" fill="url(#rc-s)" />
      {/* casco */}
      <g className="il-casco">
        <path d="M150 128a90 90 0 0 1 180 0v14H150z" fill="url(#rc-a)" />
        <path d="M222 44h36a8 8 0 0 1 8 8v76h-52V52a8 8 0 0 1 8-8z" fill="#fff" opacity=".3" />
        <rect x="130" y="136" width="220" height="20" rx="10" fill={AZUL} />
      </g>
      {/* equipo */}
      <g className="il-gente"><circle cx="170" cy="190" r="16" fill="#C5D0F0" /><path d="M140 250a30 30 0 0 1 60 0z" fill="#C5D0F0" /></g>
      <g className="il-gente"><circle cx="310" cy="190" r="16" fill="#C5D0F0" /><path d="M280 250a30 30 0 0 1 60 0z" fill="#C5D0F0" /></g>
      <g className="il-gente il-gente--frente"><circle cx="240" cy="184" r="20" fill={AZUL} /><path d="M202 252a38 38 0 0 1 76 0z" fill={AZUL} /></g>
      <rect x="40" y="248" width="400" height="6" rx="3" fill={AZUL} opacity=".2" />
      {/* escudo */}
      <g className="il-escudo">
        <path d="M388 150l40 13v32c0 24-16 42-40 51-24-9-40-27-40-51v-32z" fill="#fff" stroke={AZUL} strokeWidth="5" strokeLinejoin="round" />
        <path className="il-check" d="M371 199l12 12 23-27" fill="none" stroke={ROJO} strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" />
      </g>
      {/* engrane */}
      <g transform="translate(92 176)">
        <g className="il-engrane" fill="none" stroke={AZUL3} strokeWidth="6" strokeLinecap="round">
          <circle r="14" /><path d="M0-24v-6M0 24v6M-24 0h-6M24 0h6M-17-17l-4-4M17 17l4 4M-17 17l-4 4M17-17l4-4" />
        </g>
      </g>
    </svg>
  );
}

/** Estado vacío: carpeta sin resultados. */
export function IlustraVacio() {
  return (
    <svg viewBox="0 0 160 120" fill="none" aria-hidden="true">
      <rect x="18" y="34" width="124" height="72" rx="12" fill="#DCE4F8" />
      <path d="M18 46a12 12 0 0 1 12-12h30l10 12h60a12 12 0 0 1 12 12v36a12 12 0 0 1-12 12H30a12 12 0 0 1-12-12z" fill="#fff" stroke={AZUL} strokeWidth="3" />
      <circle cx="74" cy="74" r="15" stroke={AZUL3} strokeWidth="4" /><path d="M85 85l12 12" stroke={AZUL3} strokeWidth="4" strokeLinecap="round" />
      <circle cx="126" cy="26" r="9" fill={ROJO} /><rect x="24" y="10" width="16" height="16" rx="3" transform="rotate(45 32 18)" fill={VIOLETA} opacity=".6" />
    </svg>
  );
}
