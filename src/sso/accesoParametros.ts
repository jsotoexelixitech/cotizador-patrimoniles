// Quién puede usar Parámetros en el navegador. Con nexus_token (SSO) solo el área Técnica, según lo que responda el
// servidor (puedeParametros); mientras no responda, o si falla, está cerrado. Sin token: vista admin local (true) y vista
// cliente (false). El servidor valida la prima igual: esto solo decide qué se muestra y qué se persiste.
import { hayTokenSso } from './token';
import { MODO_CLIENTE } from '../config/modoCliente';

let tecnicaConfirmada = false;
const oyentes = new Set<() => void>();

export const parametrosPermitidos = (): boolean => (hayTokenSso() ? tecnicaConfirmada : !MODO_CLIENTE);
export const hayRestriccionSso = (): boolean => hayTokenSso() && !tecnicaConfirmada;
export function confirmarTecnica(v: boolean) {
  if (tecnicaConfirmada === v) return;
  tecnicaConfirmada = v;
  oyentes.forEach((f) => f());
}
export const suscribirAcceso = (f: () => void) => { oyentes.add(f); return () => { oyentes.delete(f); }; };
