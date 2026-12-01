import { Check, ChevronLeft, ChevronRight } from 'lucide-react';
import { MODULE_STEPS } from '../config/module.config';
import { useWizardStore } from '../store/wizardStore';

/**
 * Stepper de marca: tarjeta con pista de progreso animada, estados hecho / actual / pendiente y flechas.
 * Solo permite saltar a pasos ya validados (misma navegación de siempre).
 */
export function TopStepper() {
  const step = useWizardStore((s) => s.step);
  const goTo = useWizardStore((s) => s.goTo);
  const alcanzado = useWizardStore((s) => s.alcanzado);
  const steps = MODULE_STEPS.filter((s) => s.n <= 5);

  const canPrev = step > 1 && step <= 5;
  const canNext = step < alcanzado;
  const pct = ((Math.min(step, steps.length) - 1) / (steps.length - 1)) * 100;

  return (
    <div className="lm-stepper" role="navigation" aria-label="Progreso de suscripción">
      <div className="flex items-center gap-3">
        <button type="button" onClick={() => canPrev && goTo(step - 1)} disabled={!canPrev} className="lm-flecha" aria-label="Paso anterior">
          <ChevronLeft size={22} strokeWidth={2.5} />
        </button>

        <ol className="flex-1 min-w-0 grid grid-cols-5 gap-1">
          {steps.map(({ n, label, Icon }) => {
            const estado = n < step ? 'hecho' : n === step ? 'actual' : 'pendiente';
            return (
              <li key={n} className="min-w-0 flex justify-center">
                <button
                  type="button"
                  onClick={() => goTo(n)}
                  disabled={n > alcanzado}
                  aria-current={n === step ? 'step' : undefined}
                  className={`lm-step lm-step--${estado} flex-col sm:flex-row !px-1 sm:!px-2.5 w-full sm:w-auto justify-center sm:justify-start`}
                >
                  <span className="lm-step__dot">
                    {estado === 'hecho' ? <Check size={22} strokeWidth={3} /> : <Icon size={20} strokeWidth={2} />}
                  </span>
                  <span className="min-w-0 text-center sm:text-left">
                    <span className="lm-step__n block">Paso 0{n}</span>
                    <span className={`lm-step__t block truncate ${n === step ? '' : 'max-sm:hidden'}`}>{label}</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ol>

        <button type="button" onClick={() => canNext && goTo(step + 1)} disabled={!canNext} className="lm-flecha" aria-label="Paso siguiente">
          <ChevronRight size={22} strokeWidth={2.5} />
        </button>
      </div>
      <p className="lm-paso-actual">Paso {step} de {steps.length} · {steps.find((x) => x.n === step)?.label}</p>
      <div className="lm-stepper__pista mt-4" aria-hidden="true">
        <div className="lm-stepper__relleno" style={{ width: `${Math.max(pct, 4)}%` }} />
      </div>
    </div>
  );
}
