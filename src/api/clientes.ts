// Autocompletar por RIF/cédula (iTop R-102267): GET {base}/clientes/buscar, ruta propia del servidor del cotizador
// (servidor/clienteBusqueda.ts). Solo responde con la sesión válida de Sys2000 (x-nexus-token); en la vista cliente ni
// siquiera se llama. Cualquier fallo devuelve null: el autocompletado nunca bloquea al usuario.
import { hayTokenSso, cabecerasSso } from '../sso/token';
import { rutaApi } from './base';

export interface ClienteEncontrado {
  tipo: string;
  nombre?: string;
  apellido?: string;
  telefono?: string;
  direccion?: string;
  correo?: string;
}

export async function buscarCliente(tipo: string, documento: string, signal?: AbortSignal): Promise<ClienteEncontrado | null> {
  if (!hayTokenSso()) return null;
  try {
    const q = new URLSearchParams({ tipo, documento });
    const res = await fetch(`${rutaApi('/clientes/buscar')}?${q}`, { headers: cabecerasSso(), cache: 'no-store', signal });
    if (!res.ok) return null;
    const body = await res.json().catch(() => null) as { success?: boolean; data?: { encontrado?: boolean } & ClienteEncontrado } | null;
    return body?.success && body.data?.encontrado ? body.data : null;
  } catch {
    return null;
  }
}
