import isotipo from '../../assets/isotipo-la-mundial.png';

/** Isotipo oficial de La Mundial con respiración sutil (se detiene con prefers-reduced-motion). Decorativo. */
export function IsotipoCarga({ size = 40 }: { size?: number }) {
  return <img src={isotipo} width={size} height={Math.round(size * 0.58)} alt="" aria-hidden="true" className="lm-iso-carga" style={{ mixBlendMode: 'multiply' }} />;
}
