import { Segmented } from '../components/ui/Segmented';
import { datosFrecuencia, FRECUENCIAS_PAGO, frecuenciaDe, type FrecuenciaPago } from '../cotizaciones/frecuencia';
import { useCotizacionStore } from '../store/cotizacionStore';

/**
 * «Frecuencia de pago» de RCG, RCP y RCE, con o sin contrato (Anual por defecto). La póliza sigue siendo anual: se
 * emite con la frecuencia elegida y al pagar se cobra la 1.ª cuota. No es la «Vigencia» del contrato de RCP / RCE, que
 * solo describe el contrato en la póliza y en el PDF.
 */
export function FrecuenciaPagoBloque() {
  const frecuencia = useCotizacionStore((s) => frecuenciaDe(s.comun.frecuencia));
  const setComun = useCotizacionStore((s) => s.setComun);
  const f = datosFrecuencia(frecuencia);
  return (
    <div>
      <p className="lm-etiqueta mb-2">Frecuencia de pago</p>
      <Segmented<FrecuenciaPago> etiqueta="Frecuencia de pago" value={frecuencia} onChange={(v) => setComun({ frecuencia: v })}
        opciones={FRECUENCIAS_PAGO.map((x) => ({ valor: x.valor, etiqueta: x.nombre }))} />
      <p className="lm-ayuda mt-2">
        {f.cuotas > 1
          ? `La póliza es anual y se paga en ${f.cuotas} cuotas, una cada ${f.meses === 1 ? 'mes' : `${f.meses} meses`}: al emitir se paga la primera. El monto de la cuota aparece en el resumen.`
          : 'La póliza es anual y se paga completa al emitir.'}
      </p>
    </div>
  );
}
