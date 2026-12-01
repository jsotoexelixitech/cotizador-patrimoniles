/** Isotipo simplificado de La Mundial (tres bloques azules y esfera roja) con pulso sutil. Decorativo. */
export function IsotipoCarga({ size = 40 }: { size?: number }) {
  return (
    <svg width={size} height={size * 0.62} viewBox="0 0 100 62" aria-hidden="true" className="isotipo-carga">
      <defs>
        <linearGradient id="isoAzul" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#7FB8F5" /><stop offset="1" stopColor="#2E6DBF" />
        </linearGradient>
        <radialGradient id="isoEsfera" cx="0.65" cy="0.3" r="0.8">
          <stop offset="0" stopColor="#F6D9A8" /><stop offset="0.35" stopColor="#E84F51" /><stop offset="1" stopColor="#9C1126" />
        </radialGradient>
      </defs>
      <rect className="iso-b iso-b1" x="3" y="22" width="24" height="24" rx="4" transform="rotate(45 15 34)" fill="url(#isoAzul)" />
      <rect className="iso-b iso-b2" x="26" y="12" width="30" height="30" rx="4" transform="rotate(45 41 27)" fill="url(#isoAzul)" />
      <rect className="iso-b iso-b3" x="62" y="20" width="24" height="24" rx="4" transform="rotate(45 74 32)" fill="url(#isoAzul)" />
      <circle className="iso-esfera" cx="57" cy="20" r="16" fill="url(#isoEsfera)" />
    </svg>
  );
}
