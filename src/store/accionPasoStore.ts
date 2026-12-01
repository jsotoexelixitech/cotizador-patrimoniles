import { create } from 'zustand';

/**
 * Estado puramente visual: la acción principal de la pantalla en curso (Continuar, Ver resumen, Descargar…). La registra
 * StepActions y la pinta la barra de navegación del flujo guiado; ejecuta exactamente el mismo manejador.
 */
export interface AccionPaso {
  etiqueta: string; ejecutar: () => void; ocupada?: boolean;
  /** Recién lograda: el botón muestra un check un instante. */
  exito?: boolean;
  /** La acción lleva a la pantalla siguiente (flecha) o actúa en esta (descargar). */
  avanza?: boolean;
}

export const useAccionPasoStore = create<{ accion: AccionPaso | null; fijar: (a: AccionPaso | null) => void }>((set) => ({
  accion: null,
  fijar: (accion) => set({ accion }),
}));
