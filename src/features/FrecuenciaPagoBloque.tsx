import { useEffect } from 'react';
import { Segmented } from '../components/ui/Segmented';
import { AVISO_VIGENCIA_UN_PAGO, datosFrecuencia, fechasVigencia, FRECUENCIAS_PAGO, frecuenciaConVigencia, frecuenciaDe, type FrecuenciaPago } from '../cotizaciones/frecuencia';
import { textoMeses } from '../tarifas/rcp-rce';
import { useCotizacionStore } from '../store/cotizacionStore';

/**
 * «Frecuencia de pago» de RCG, RCP y RCE, con o sin contrato (Anual por defecto), y la vigencia con que sale la póliza.
 * `meses`: vigencia menor a un año fijada en la cotización (la del contrato adjudicado de RCP / RCE); sin él, un año.
 * Con 12 meses se ofrecen todas las frecuencias y al pagar se cobra la 1.ª cuota. Con otra vigencia el pago es en una
 * sola cuota: Sis2000 fracciona sobre 12 meses y las cuotas pasarían del fin de la póliza.
 */
export function FrecuenciaPagoBloque({ meses }: { meses?: number }) {
  const guardada = useCotizacionStore((s) => frecuenciaDe(s.comun.frecuencia));
  const setComun = useCotizacionStore((s) => s.setComun);
  const frecuencia = frecuenciaConVigencia(guardada, meses);
  // Una frecuencia en cuotas elegida antes de fijar la vigencia no se conserva: queda el pago único, a la vista.
  useEffect(() => { if (guardada !== frecuencia) setComun({ frecuencia }); }, [guardada, frecuencia, setComun]);
  const f = datosFrecuencia(frecuencia);
  const opciones = FRECUENCIAS_PAGO.filter((x) => !meses || x.valor === 'A');
  return (
    <div>
      <p className="lm-etiqueta mb-2">Frecuencia de pago</p>
      <Segmented<FrecuenciaPago> etiqueta="Frecuencia de pago" value={frecuencia} onChange={(v) => setComun({ frecuencia: frecuenciaConVigencia(v, meses) })}
        opciones={opciones.map((x) => ({ valor: x.valor, etiqueta: meses ? 'Una sola cuota' : x.nombre }))} />
      <p className="lm-ayuda mt-2">
        {meses
          ? `${AVISO_VIGENCIA_UN_PAGO} La póliza se paga completa al emitir.`
          : f.cuotas > 1
            ? `La póliza es anual y se paga en ${f.cuotas} cuotas, una cada ${f.meses === 1 ? 'mes' : `${f.meses} meses`}: al emitir se paga la primera. El monto de la cuota aparece en el resumen.`
            : 'La póliza es anual y se paga completa al emitir.'}
      </p>
      <p className="lm-ayuda mt-1">Vigencia de la póliza: {meses ? textoMeses(meses) : 'un año'} desde la emisión ({fechasVigencia(meses)} si se emite hoy).</p>
    </div>
  );
}
