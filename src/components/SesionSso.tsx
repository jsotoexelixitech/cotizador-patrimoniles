import { Globe, Loader2, TriangleAlert, UserCheck } from 'lucide-react';
import { useSyncExternalStore } from 'react';
import { nombreActor, textoEmitidoPor } from '../sso/actor';
import { intermediarioElegido, suscribirElegido } from '../sso/elegido';
import { useSesionStore } from '../store/sesionStore';
import { Badge } from './ui/Badge';

/**
 * Quién cotiza, según la sesión que validó el servidor: el intermediario que entró desde Sys2000 (SSO de Nexus) o la
 * web de La Mundial (link público, sin token).
 */
export function SesionSso() {
  const { cargando, sesion, error } = useSesionStore();
  if (cargando) return <Badge><Loader2 size={10} className="animate-spin" /> Validando sesión de Sys2000…</Badge>;
  if (error) return <Badge tone="warn" className="normal-case tracking-normal"><TriangleAlert size={10} /> {error}</Badge>;
  if (sesion.modo === 'intermediario' && sesion.actor) {
    return (
      <Badge tone="success" className="normal-case tracking-normal">
        <UserCheck size={10} /> Cotizando como: {nombreActor(sesion.actor)} · Productor {sesion.productor}
      </Badge>
    );
  }
  return <Badge><Globe size={10} /> Cotización web</Badge>;
}

/** «Emitido por …» en la pantalla final: el usuario de Sys2000 de la sesión y, si un técnico eligió otro, el intermediario. Sin sesión SSO no muestra nada. */
export function EmitidoPor() {
  const { sesion } = useSesionStore();
  const elegido = useSyncExternalStore(suscribirElegido, intermediarioElegido);
  if (sesion.modo !== 'intermediario' || !sesion.actor) return null;
  return (
    <p className="text-center text-sm text-[#4A5280]" data-testid="emitido-por">
      Emitido por {textoEmitidoPor(sesion.actor)}{elegido ? ` · Intermediario ${elegido.cproductor} - ${elegido.nombre}` : ''}
    </p>
  );
}
