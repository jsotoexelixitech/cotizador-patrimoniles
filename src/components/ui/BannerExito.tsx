import type { ReactNode } from 'react';
import { motion } from 'motion/react';
import { Confeti } from '../Confeti';

/**
 * Pantalla de éxito al emitirse la póliza: sello que se dibuja, estallido de marca, número(s) de póliza en grande,
 * acciones (ver / descargar) y próximos pasos.
 */
export function BannerExito({ titulo, detalle, polizas = [], acciones, pasos = [] }: {
  titulo: string; detalle?: string; polizas?: { etiqueta: string; numero: string }[]; acciones?: ReactNode; pasos?: { titulo: string; texto: string }[];
}) {
  return (
    <div className="no-imprimir">
      <motion.div className="ex" role="status" initial={{ opacity: 0, scale: 0.96, y: 16 }} animate={{ opacity: 1, scale: 1, y: 0 }} transition={{ type: 'spring', stiffness: 220, damping: 24 }}>
        <Confeti />
        <svg className="ex__sello" viewBox="0 0 84 84" fill="none" aria-hidden="true">
          <circle cx="42" cy="42" r="38" stroke="#fff" strokeOpacity=".25" strokeWidth="3" />
          <motion.circle cx="42" cy="42" r="38" stroke="#fff" strokeWidth="3" strokeLinecap="round" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.7, ease: 'easeOut' }} />
          <motion.path d="M26 43.5l11 11 21-23" stroke="#fff" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.4, delay: 0.55, ease: 'easeOut' }} />
        </svg>
        <h2>{titulo}</h2>
        {detalle && <p className="ex__det">{detalle}</p>}
        {polizas.length > 0 && (
          <div className="ex__pols">
            {polizas.map((p, i) => (
              <motion.div key={p.numero} className="ex__pol" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.75 + i * 0.12 }}>
                <small>{p.etiqueta}</small><b>{p.numero}</b>
              </motion.div>
            ))}
          </div>
        )}
        {acciones && <div className="ex__acc">{acciones}</div>}
      </motion.div>
      {pasos.length > 0 && (
        <ol className="ex__pasos">
          {pasos.map((p, i) => (
            <motion.li key={p.titulo} className="ex__paso" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.9 + i * 0.1 }}>
              <i>{i + 1}</i><span><strong>{p.titulo}</strong>{p.texto}</span>
            </motion.li>
          ))}
        </ol>
      )}
    </div>
  );
}
