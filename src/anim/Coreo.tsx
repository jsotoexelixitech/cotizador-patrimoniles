import { Suspense, lazy, useCallback, useEffect, useState, type ComponentType } from 'react';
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
 * parpadee). La coreografía llama a `listo` al tomar el control; si no llega a tiempo, el plazo muestra el contenido.
 */
export function useEspera(plazoMs = 900): [boolean, () => void] {
  const [espera, setEspera] = useState(true);
  const listo = useCallback(() => setEspera(false), []);
  useEffect(() => {
    const t = window.setTimeout(listo, plazoMs);
    return () => window.clearTimeout(t);
  }, [listo, plazoMs]);
  return [espera, listo];
}
