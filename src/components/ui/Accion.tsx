import type { ElementType, ReactNode } from 'react';
import { ArrowRight, Loader2 } from 'lucide-react';
import { motion } from 'motion/react';
import { CheckTrazado } from './CheckTrazado';
import { entra } from './Eleccion';

/** Rejilla de acciones grandes (pantalla final, póliza emitida, cotización guardada). */
export function Acciones({ children, compacta, columnas }: {
  children: ReactNode;
  /** Fila de acciones secundarias: más bajas y sin detalle. */
  compacta?: boolean;
  /** Rejilla fija de dos columnas (cuatro acciones: 2 × 2). */
  columnas?: 2;
}) {
  return <div className="ac" data-compacta={compacta || undefined} data-cols={compacta ? undefined : columnas}>{children}</div>;
}

/**
 * Acción grande con ícono, título y una línea de detalle. Es un botón (abre una hoja, descarga, navega) o un enlace
 * (`href`). `estado` solo cambia cómo se pinta el ícono.
 */
export function Accion({ Icon, titulo, detalle, onClick, href, download, principal, estado = 'reposo', disabled, title, i = 0 }: {
  Icon: ElementType; titulo: ReactNode; detalle?: ReactNode; onClick?: () => void; href?: string; download?: string; principal?: boolean;
  estado?: 'reposo' | 'cargando' | 'exito'; disabled?: boolean; title?: string; i?: number;
}) {
  const dentro = (
    <>
      <span className="ac__ico" aria-hidden="true">
        {estado === 'cargando' ? <Loader2 size={22} className="animate-spin" /> : estado === 'exito' ? <CheckTrazado size={22} /> : <Icon size={22} strokeWidth={1.9} />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="ac__tit">{titulo}</span>
        {detalle && <span className="ac__det">{detalle}</span>}
      </span>
      <ArrowRight size={18} className="ac__flecha" aria-hidden="true" />
    </>
  );
  const comun = { className: 'ac__t', 'data-principal': principal || undefined, 'data-estado': estado, title } as const;
  return (
    <div className="ac__c" {...entra(i)}>
      {href ? (
        <motion.a {...comun} href={href} download={download} target={download ? undefined : '_blank'} rel="noreferrer" whileHover={{ y: -4 }} whileTap={{ scale: 0.97 }}
          transition={{ type: 'spring', stiffness: 460, damping: 28 }}>{dentro}</motion.a>
      ) : (
        <motion.button {...comun} type="button" onClick={onClick} disabled={disabled || estado === 'cargando'} aria-busy={estado === 'cargando' || undefined}
          whileHover={disabled ? undefined : { y: -4 }} whileTap={disabled ? undefined : { scale: 0.97 }} transition={{ type: 'spring', stiffness: 460, damping: 28 }}>{dentro}</motion.button>
      )}
    </div>
  );
}
