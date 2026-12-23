import { useEffect } from 'react';
import { Segmented } from '../components/ui/Segmented';
import { AVISO_VIGENCIA_UN_PAGO, datosFrecuencia, fechasVigencia, FRECUENCIAS_PAGO, frecuenciaConVigencia, frecuenciaDe, mesesDePoliza, type FrecuenciaPago } from '../cotizaciones/frecuencia';
import { textoMeses } from '../tarifas/rcp-rce';
import { useCotizacionStore } from '../store/cotizacionStore';

/**
 * «Frecuencia de pago» de RCG, RCP y RCE, con o sin contrato (Anual por defecto), y la vigencia con que sale la póliza.
 * Cada pago compra un periodo de póliza: Anual 12 meses, Semestral 6, Trimestral 3, Mensual 1; la póliza sale con esa
 * vigencia y al emitir se paga la cuota de ese periodo.
 * `meses`: vigencia menor a un año del contrato adjudicado de RCP / RCE; con ella la póliza sale por el contrato y el
 * pago es en una sola cuota.
 */
export function FrecuenciaPagoBloque({ meses }: { meses?: number }) {
  const guardada = useCotizacionStore((s) => frecuenciaDe(s.comun.frecuencia));
  const setComun = useCotizacionStore((s) => s.setComun);
  const frecuencia = frecuenciaConVigencia(guardada, meses);
  // Una frecuencia en cuotas elegida antes de fijar la vigencia no se conserva: queda el pago único, a la vista.
  useEffect(() => { if (guardada !== frecuencia) setComun({ frecuencia }); }, [guardada, frecuencia, setComun]);
  const f = datosFrecuencia(frecuencia);
  const mesesPoliza = mesesDePoliza(frecuencia, meses);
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
            ? `Con pago ${f.nombre.toLowerCase()} la póliza se emite por ${textoMeses(f.meses)} y al emitir se paga la cuota de ese periodo. El monto de la cuota aparece en el resumen.`
            : 'La póliza es anual y se paga completa al emitir.'}
      </p>
      <p className="lm-ayuda mt-1">Vigencia de la póliza: {mesesPoliza ? textoMeses(mesesPoliza) : 'un año'} desde la emisión ({fechasVigencia(mesesPoliza)} si se emite hoy).</p>
    </div>
  );
}
