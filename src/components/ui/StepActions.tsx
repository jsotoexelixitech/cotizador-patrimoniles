import { useEffect, useRef, type ReactNode } from 'react';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { Button } from './Button';
import { useWizardStore } from '../../store/wizardStore';
import { useAccionPasoStore } from '../../store/accionPasoStore';

/**
 * Pie de paso: Atrás / Continuar. `onContinue` devuelve false para no avanzar. La acción principal se publica además
 * para el recibo lateral y la barra inferior (misma función). `principal` la sustituye cuando el paso no avanza
 * (resumen: descargar el PDF).
 */
export function StepActions({ continueLabel = 'Continuar', onContinue, extra, principal }: {
  continueLabel?: string; onContinue?: () => boolean; extra?: ReactNode;
  principal?: { etiqueta: string; ejecutar: () => void; ocupada?: boolean; exito?: boolean };
}) {
  const step = useWizardStore((s) => s.step);
  const nextStep = useWizardStore((s) => s.nextStep);
  const prevStep = useWizardStore((s) => s.prevStep);
  const fijar = useAccionPasoStore((s) => s.fijar);

  const continuar = () => {
    if (onContinue && !onContinue()) return;
    nextStep();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  // Siempre el manejador del último render (valida con el estado actual).
  const ref = useRef<() => void>(continuar);
  ref.current = principal ? principal.ejecutar : continuar;
  const etiqueta = principal?.etiqueta ?? continueLabel;
  const ocupada = !!principal?.ocupada;
  const exito = !!principal?.exito;
  useEffect(() => {
    fijar(etiqueta ? { etiqueta, ejecutar: () => ref.current(), ocupada, exito } : null);
    return () => fijar(null);
  }, [etiqueta, ocupada, exito, fijar]);

  return (
    <div className="no-imprimir flex flex-wrap items-center gap-3 pt-3">
      {step > 1 && (
        <Button variant="secondary" size="lg" onClick={() => { prevStep(); window.scrollTo({ top: 0, behavior: 'smooth' }); }}>
          <ArrowLeft size={16} />
          Atrás
        </Button>
      )}
      {extra}
      {continueLabel && (
        <Button variant="primary" size="lg" onClick={continuar} className="sm:ml-auto">
          {continueLabel}
          <ArrowRight size={16} />
        </Button>
      )}
    </div>
  );
}
