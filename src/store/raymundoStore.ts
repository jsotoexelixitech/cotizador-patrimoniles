import { create } from 'zustand';

/** Estado puramente visual de Raymundo: si está oculto (vista técnica), plegado (móvil) y el aviso de dato faltante. */
const CLAVE_OCULTO = 'cotizador:raymundo:oculto';
const CLAVE_PLEGADO = 'cotizador:raymundo:plegado';

const leer = (k: string): boolean => { try { return window.localStorage.getItem(k) === '1'; } catch { return false; } };
const guardar = (k: string, v: boolean) => { try { window.localStorage.setItem(k, v ? '1' : '0'); } catch { /* sin almacenamiento: queda solo en memoria */ } };

interface RaymundoState {
  oculto: boolean;
  plegado: boolean;
  /** Mensaje por un dato faltante (la validación lo dispara con un aviso de error); `n` cambia con cada aviso. */
  aviso: { texto: string; n: number } | null;
  setOculto: (v: boolean) => void;
  setPlegado: (v: boolean) => void;
  avisar: (texto: string) => void;
  limpiarAviso: () => void;
}

export const useRaymundoStore = create<RaymundoState>((set) => ({
  oculto: leer(CLAVE_OCULTO),
  plegado: leer(CLAVE_PLEGADO),
  aviso: null,
  setOculto: (oculto) => { guardar(CLAVE_OCULTO, oculto); set({ oculto }); },
  setPlegado: (plegado) => { guardar(CLAVE_PLEGADO, plegado); set({ plegado }); },
  avisar: (texto) => set((s) => ({ aviso: { texto, n: (s.aviso?.n ?? 0) + 1 } })),
  limpiarAviso: () => set((s) => (s.aviso ? { aviso: null } : {})),
}));
