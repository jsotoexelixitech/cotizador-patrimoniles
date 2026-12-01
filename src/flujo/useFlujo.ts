import { useMemo } from 'react';
import { MODO_CLIENTE } from '../config/modoCliente';
import { useCotizacionStore } from '../store/cotizacionStore';
import { useWizardStore } from '../store/wizardStore';
import { RAMO_RCG } from '../tarifas/planes-rcg';
import { indiceDe, pantallasDe, posicionDe, type EstadoFlujo, type IdPantalla, type Pantalla } from './pantallas';

const estadoFlujo = (s: Pick<ReturnType<typeof useCotizacionStore.getState>, 'producto' | 'rc' | 'ramoSel'>): EstadoFlujo => ({
  producto: s.producto, modo: s.rc.modo, moneda: s.rc.moneda, planRcg: s.ramoSel === RAMO_RCG,
});

/** Pantallas y posición con el estado del momento (fuera de React: para avanzar justo después de elegir algo). */
function flujoActual(): { pantallas: Pantalla[]; indice: number } {
  const pantallas = pantallasDe(estadoFlujo(useCotizacionStore.getState()), MODO_CLIENTE);
  const w = useWizardStore.getState();
  return { pantallas, indice: indiceDe(pantallas, w.step, w.sub) };
}

/** Va a la pantalla `indice` de la lista completa (recortado a sus extremos). Solo cambia la navegación. */
export function irAPantalla(indice: number): void {
  const { pantallas } = flujoActual();
  const { paso, sub } = posicionDe(pantallas, indice);
  useWizardStore.getState().irA(paso, sub);
  window.scrollTo({ top: 0 });
}

export const avanzar = (): void => irAPantalla(flujoActual().indice + 1);
/** Avanza solo si la pantalla en curso sigue siendo `id`: un clic repetido o un auto-avance tardío no saltan pantallas. */
export function avanzarDesde(id: IdPantalla | null): void {
  const f = flujoActual();
  if (id && f.pantallas[f.indice].id !== id) return;
  irAPantalla(f.indice + 1);
}
/** Auto-avance al elegir una tarjeta: deja ver la selección (resorte y check) y sigue; nunca bloquea otro clic. */
export const avanzarTrasElegir = (id: IdPantalla | null, ms = 420): void => { window.setTimeout(() => avanzarDesde(id), ms); };
export const pantallaActual = (): IdPantalla => { const f = flujoActual(); return f.pantallas[f.indice].id; };
export const retroceder = (): void => irAPantalla(flujoActual().indice - 1);

/** Pantallas del flujo para lo elegido y la que está en curso. */
export function useFlujo() {
  const producto = useCotizacionStore((s) => s.producto);
  const modo = useCotizacionStore((s) => s.rc.modo);
  const moneda = useCotizacionStore((s) => s.rc.moneda);
  const planRcg = useCotizacionStore((s) => s.ramoSel === RAMO_RCG);
  const step = useWizardStore((w) => w.step);
  const sub = useWizardStore((w) => w.sub);
  const alcanzado = useWizardStore((w) => w.alcanzado);
  const pantallas = useMemo(() => pantallasDe({ producto, modo, moneda, planRcg }, MODO_CLIENTE), [producto, modo, moneda, planRcg]);
  const indice = indiceDe(pantallas, step, sub);
  /** Se puede saltar a lo ya recorrido: cualquier pantalla anterior y la primera de los pasos ya validados. */
  const puedeIr = (i: number) => i <= indice || pantallas[i].paso < alcanzado || (pantallas[i].paso === alcanzado && pantallas[i - 1]?.paso !== alcanzado);
  return { pantallas, indice, pantalla: pantallas[indice], puedeIr };
}
