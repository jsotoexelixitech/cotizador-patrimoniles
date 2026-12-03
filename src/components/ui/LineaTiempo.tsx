import type { LucideIcon } from 'lucide-react';
import { motion } from 'motion/react';
import { CheckTrazado } from './CheckTrazado';

export interface Hito { titulo: string; estado: 'hecho' | 'actual' | 'pendiente' | 'alerta'; Icon: LucideIcon }

/** Línea de tiempo del trámite (cotizada → pago → emisión → entrega): el hito en curso late; los hechos se marcan. */
export function LineaTiempo({ hitos }: { hitos: Hito[] }) {
  return (
    <ol className="lt" aria-label="Estado del trámite">
      {hitos.map((h, i) => (
        <motion.li key={h.titulo} className="lt__p" data-e={h.estado} aria-current={h.estado === 'actual' ? 'step' : undefined}
          initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.1, duration: 0.36, ease: [0.22, 1, 0.36, 1] }}>
          {/* Tramo desde el hito anterior: se rellena de izquierda a derecha cuando ya se recorrió. */}
          {i > 0 && h.estado !== 'pendiente' && (
            <motion.i className="lt__tramo" aria-hidden="true" initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ delay: i * 0.1, duration: 0.45, ease: [0.22, 1, 0.36, 1] }} />
          )}
          <span className="lt__d">{h.estado === 'hecho' ? <CheckTrazado size={16} retraso={0.12 + i * 0.1} /> : <h.Icon size={15} />}</span>
          <span className="lt__t">{h.titulo}</span>
        </motion.li>
      ))}
    </ol>
  );
}
