// Consulta del beneficiario final de una empresa J: GET {base}/bf/consulta, ruta propia del servidor del cotizador
// (servidor/consultaBf.ts). El navegador no llega a nest-api. Con la sesión de Sys2000 trae además el nombre del BF
// registrado; en la vista cliente solo si la empresa ya lo tiene. Si falla devuelve null: la pantalla pide el dato igual
// y el servidor lo vuelve a comprobar antes de pagar.
import { cabecerasSso } from '../sso/token';
import { rutaApi } from './base';
import type { ConsultaBf } from '../cotizaciones/beneficiarioFinal';

export async function consultarBf(documento: string, signal?: AbortSignal): Promise<ConsultaBf | null> {
  try {
    const q = new URLSearchParams({ tipo: 'J', documento });
    const res = await fetch(`${rutaApi('/bf/consulta')}?${q}`, { headers: cabecerasSso(), cache: 'no-store', signal });
    if (!res.ok) return null;
    const b = await res.json().catch(() => null) as { success?: boolean; data?: Partial<ConsultaBf> } | null;
    if (!b?.success || typeof b.data?.activo !== 'boolean') return null;
    return { activo: b.data.activo, tieneBf: b.data.tieneBf === true, ...(b.data.bfNombre ? { bfNombre: String(b.data.bfNombre) } : {}) };
  } catch {
    return null;
  }
}
