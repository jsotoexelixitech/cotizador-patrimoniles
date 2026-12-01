import { create } from 'zustand';
import type { Resumen } from '../components/shell/resumen';

/** Estado puramente visual: el resumen (prima, opción, coberturas) que pintan el chip de prima y el recorrido. */
export const RESUMEN_VACIO: Resumen = { prima: null, moneda: '', opcion: '', filas: [], coberturas: [], vacio: 'Elige un producto para empezar.' };

export const useResumenStore = create<{ resumen: Resumen; fijar: (r: Resumen) => void }>((set) => ({
  resumen: RESUMEN_VACIO,
  fijar: (resumen) => set({ resumen }),
}));
