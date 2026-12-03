import { Suspense, lazy, useCallback, useEffect, useRef, useState, type ComponentType } from 'react';
import type { CoreoProps } from './coreografias';

/** GSAP y sus plugins viven en un chunk aparte: se piden en paralelo al arranque, sin bloquear el primer pintado. */
const cargar = () => import('./coreografias');
export const precargarCoreografias = () => { void cargar().catch(() => undefined); };

// Si el chunk no llega (red caída), la aplicación sigue igual: el contenido se muestra sin coreografía.
const Perezosa = lazy<ComponentType<CoreoProps>>(() => cargar().catch(() => ({ default: () => null })));

/** Coreografía GSAP sobre el DOM de `alcance`; va como hijo directo de ese contenedor. No pinta nada visible. */
export function Coreo(props: CoreoProps) {
  return <Suspense fallback={null}><Perezosa {...props} /></Suspense>;
}

/**
 * Mientras `espera` es true, la raíz lleva la clase `coreo-espera` (oculta los `[data-c]` para que la entrada no
 * parpadee). La coreografía llama a `listo` al tomar el control; si no llega a tiempo, el plazo muestra el contenido
 * y `tarde` indica que ya no debe montarse.
 */
export function useEspera(plazoMs = 900): [espera: boolean, listo: () => void, tarde: boolean] {
  const [espera, setEspera] = useState(true);
  // `tarde`: el plazo venció antes de que la coreografía tomara el control. El contenido ya se mostró, así que la
  // coreografía no debe montarse después (lo ocultaría para volver a animarlo).
  const [tarde, setTarde] = useState(false);
  const tomado = useRef(false);
  const listo = useCallback(() => { tomado.current = true; setEspera(false); }, []);
  useEffect(() => {
    const t = window.setTimeout(() => { if (!tomado.current) { setTarde(true); setEspera(false); } }, plazoMs);
    return () => window.clearTimeout(t);
  }, [plazoMs]);
  return [espera, listo, tarde];
}
