import { ETIQUETA_ESTADO } from '../../features/CotizacionGuardadaView';

const CLASE: Record<string, string> = {
  cotizada: 'lm-chip--azul', en_revision: 'lm-chip--ambar', rechazada: 'lm-chip--rojo', pendiente_pago: 'lm-chip--ambar', pagada: 'lm-chip--verde', emitida: 'lm-chip--verde', vencida: 'lm-chip--rojo',
};

/** Chip de estado de una cotización: color por estado, con punto y texto (no depende solo del color). */
export function ChipEstado({ estado }: { estado: string }) {
  return <span className={`lm-chip ${CLASE[estado] ?? 'lm-chip--gris'}`}><span className="lm-chip__punto" />{ETIQUETA_ESTADO[estado] ?? estado}</span>;
}
