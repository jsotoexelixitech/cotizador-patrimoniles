import { create } from 'zustand';
import { ErrorCotizacion, guardarCotizacion, type EstadoCotizacion } from '../api/cotizaciones';
import { useParametrosStore } from './parametrosStore';
import { toast } from './toastStore';
import type { DatosCotizacion } from '../cotizaciones/snapshot';

interface GuardadaState {
  /** Huella de lo cotizado que ya se guardó (o se está guardando). */
  huella: string | null;
  /** Código oficial que devolvió Nexus; null = aún no hay o Nexus falló (se sigue con el provisional). */
  codigo: string | null;
  expiraEn: string | null;
  /** Estado con el que Nexus guardó la cotización: en_revision si superó el umbral de revisión técnica. */
  estado: EstadoCotizacion | null;
  /** Nexus no la cotizó porque la suma supera el máximo que se cotiza (no hay número provisional que valga). */
  sobreTope: boolean;
  guardando: boolean;
  error: string | null;
  /** Guarda la cotización una sola vez por huella: volver al resumen sin cambios conserva el código. */
  guardar: (huella: string, armar: () => Promise<DatosCotizacion>) => Promise<void>;
  limpiar: () => void;
}

export const useCotizacionGuardadaStore = create<GuardadaState>((set, get) => ({
  huella: null, codigo: null, expiraEn: null, estado: null, sobreTope: false, guardando: false, error: null,
  guardar: async (huella, armar) => {
    const s = get();
    if (s.huella === huella && (s.guardando || s.codigo)) return;
    set({ huella, codigo: null, expiraEn: null, estado: null, sobreTope: false, guardando: true, error: null });
    try {
      const datos = await armar();
      const r = await guardarCotizacion(datos.producto, datos);
      // Si mientras tanto cambió lo cotizado, este resultado ya no corresponde.
      if (get().huella === huella) set({ codigo: r.codigo, expiraEn: r.expiraEn, estado: r.estado, guardando: false });
    } catch (e) {
      // Rechazada por la prima: puede que Técnica haya guardado otra tarifa con esta pestaña abierta. Al leerla cambia la
      // huella y la cotización se vuelve a guardar con la prima correcta.
      if (e instanceof ErrorCotizacion && e.status === 400) {
        const antes = useParametrosStore.getState().version;
        await useParametrosStore.getState().cargar();
        if (useParametrosStore.getState().version !== antes) toast.info('Prima actualizada', 'La tarifa cambió mientras cotizabas. Revisa la prima antes de continuar.');
      }
      if (get().huella === huella) set({ guardando: false, sobreTope: e instanceof ErrorCotizacion && e.status === 400 && /supera el máximo que se cotiza/.test(e.message), error: e instanceof Error ? e.message : String(e) });
    }
  },
  limpiar: () => set({ huella: null, codigo: null, expiraEn: null, estado: null, sobreTope: false, guardando: false, error: null }),
}));
