import { useEffect, useRef, type ReactNode } from 'react';
import { useAccionPasoStore } from '../../store/accionPasoStore';
import { avanzarDesde, pantallaActual } from '../../flujo/useFlujo';
import { usePantallaPropia } from '../../flujo/contexto';

/**
 * Acción principal de la pantalla en curso. No pinta botones: la publica para la barra de navegación fija del flujo
 * guiado (Atrás / Continuar), que ejecuta exactamente este manejador. `onContinue` devuelve false para no avanzar;
 * `principal` la sustituye cuando la pantalla no avanza (resumen: descargar el PDF). `extra` se pinta en la pantalla.
 */
export function StepActions({ continueLabel = 'Continuar', onContinue, extra, principal }: {
  continueLabel?: string; onContinue?: () => boolean; extra?: ReactNode;
  principal?: { etiqueta: string; ejecutar: () => void; ocupada?: boolean; exito?: boolean; /** Lleva a otra pantalla (flecha). */ avanza?: boolean };
}) {
  const fijar = useAccionPasoStore((s) => s.fijar);
  // La pantalla que sale sigue montada un instante: su acción ya no cuenta (un doble clic no salta pantallas).
  const propia = usePantallaPropia();
  const vigente = () => !propia || pantallaActual() === propia;
  const continuar = () => {
    if (!vigente()) return;
    if (onContinue && !onContinue()) return;
    avanzarDesde(propia);
  };
  // Siempre el manejador del último render (valida con el estado actual).
  const ref = useRef<() => void>(continuar);
  ref.current = principal ? () => { if (vigente()) principal.ejecutar(); } : continuar;
  const etiqueta = principal?.etiqueta ?? continueLabel;
  const ocupada = !!principal?.ocupada;
  const exito = !!principal?.exito;
  const avanza = principal ? !!principal.avanza : true;
  useEffect(() => {
    fijar(etiqueta ? { etiqueta, ejecutar: () => ref.current(), ocupada, exito, avanza } : null);
    return () => fijar(null);
  }, [etiqueta, ocupada, exito, avanza, fijar]);

  return extra ? <div className="no-imprimir flex flex-wrap items-center gap-3 pt-1">{extra}</div> : null;
}
