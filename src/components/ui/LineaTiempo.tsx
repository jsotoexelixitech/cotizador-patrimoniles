import type { LucideIcon } from 'lucide-react';
import { Check } from 'lucide-react';
import { motion } from 'motion/react';

export interface Hito { titulo: string; estado: 'hecho' | 'actual' | 'pendiente' | 'alerta'; Icon: LucideIcon }

/** Línea de tiempo del trámite (cotizada → pago → emisión → entrega): el hito en curso late; los hechos se marcan. */
export function LineaTiempo({ hitos }: { hitos: Hito[] }) {
  return (
    <ol className="lt" aria-label="Estado del trámite">
      {hitos.map((h, i) => (
        <motion.li key={h.titulo} className="lt__p" data-e={h.estado} aria-current={h.estado === 'actual' ? 'step' : undefined}
          initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.08, duration: 0.4 }}>
          <span className="lt__d">{h.estado === 'hecho' ? <Check size={16} strokeWidth={3} /> : <h.Icon size={15} />}</span>
          <span className="lt__t">{h.titulo}</span>
        </motion.li>
      ))}
    </ol>
  );
}
