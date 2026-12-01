import { create } from 'zustand';

/**
 * Estado puramente visual: la acción principal del paso en pantalla (Continuar, Ver resumen, Descargar…). La registra
 * StepActions y la repiten el recibo lateral y la barra inferior del móvil; ejecuta exactamente el mismo manejador.
 */
export interface AccionPaso { etiqueta: string; ejecutar: () => void; ocupada?: boolean; /** Recién lograda: el botón muestra un check un instante. */ exito?: boolean }

export const useAccionPasoStore = create<{ accion: AccionPaso | null; fijar: (a: AccionPaso | null) => void }>((set) => ({
  accion: null,
  fijar: (accion) => set({ accion }),
}));
