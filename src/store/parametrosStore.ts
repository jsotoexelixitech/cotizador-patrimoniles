import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { ParametrosRcg } from '../tarifas/rcg';
import type { ParametrosRc } from '../tarifas/rcp-rce';
import { completarParametros, mismosParametros, parametrosOficiales, type Parametros, type ParametrosVigentes } from '../tarifas/parametrosCompartidos';
import { MODO_CLIENTE } from '../config/modoCliente';
import { rutaApi } from '../api/base';
import { hayRestriccionSso, parametrosPermitidos, suscribirAcceso } from '../sso/accesoParametros';
import { cabecerasSso } from '../sso/token';

export const VERSION_PARAMETROS = 2;

/** Cambios de Técnica aún sin guardar. `base` = versión vigente sobre la que se empezó a editar (solo para avisar). */
export interface Borrador extends Parametros { base: number }

/**
 * Parámetros de tarifa. `rcg` y `rc` son los VIGENTES: los mismos para todos, leídos del servidor del cotizador
 * (servidor/parametros.ts) y con los que se cotiza siempre. Lo que edita Técnica va en `borrador` (en su navegador) y no
 * afecta ninguna cotización hasta «Guardar para todos».
 */
export interface ParametrosState extends ParametrosVigentes {
  borrador: Borrador | null;
  /** No se pudo leer la tarifa del servidor: se está mostrando la del código. */
  errorCarga: boolean;
  /**
   * Perfiles técnicos: muestra la tasa y la prima de cada cobertura. Apagada (por defecto) el cliente solo ve la
   * prima total, también en el PDF. Es de cada navegador, no de la tarifa.
   */
  vistaTecnica: boolean;
  cargar: () => Promise<void>;
  setRcg: (c: Partial<ParametrosRcg>) => void;
  setRc: (c: Partial<ParametrosRc>) => void;
  setVistaTecnica: (v: boolean) => void;
  restaurar: (que: 'rcg' | 'rc' | 'todo') => void;
  importar: (json: unknown) => void;
  descartar: () => void;
  /** Guarda el borrador para todos. Lanza un Error con el motivo si no se pudo (p. ej. otra persona guardó antes). */
  publicar: () => Promise<void>;
}

/** Borrador que deja `p`; null si queda igual a lo vigente. */
const aBorrador = (s: ParametrosState, p: Partial<Parametros>): { borrador: Borrador | null } => ({
  borrador: porGuardar({ rcg: p.rcg ?? s.borrador?.rcg ?? s.rcg, rc: p.rc ?? s.borrador?.rc ?? s.rc, base: s.borrador?.base ?? s.version }, s),
});

/** Un borrador que quedó igual a lo vigente ya no es un cambio. */
const porGuardar = (b: Borrador | null, vigentes: Parametros): Borrador | null => (b && !mismosParametros(b, vigentes) ? b : null);

const vigentesDe = (d: ParametrosVigentes) => ({
  ...completarParametros(d), version: d.version, actualizado: d.actualizado, actualizadoPor: d.actualizadoPor, errorCarga: false,
});

export const useParametrosStore = create<ParametrosState>()(
  persist(
    (set, get) => ({
      ...parametrosOficiales(),
      version: 0,
      actualizado: null,
      actualizadoPor: null,
      borrador: null,
      errorCarga: false,
      vistaTecnica: false,
      cargar: async () => {
        for (let intento = 0; intento < 2; intento += 1) {
          try {
            const res = await fetch(rutaApi('/config/parametros'), { cache: 'no-store', signal: AbortSignal.timeout(5000) });
            const body = await res.json() as { success?: boolean; data?: ParametrosVigentes };
            if (!res.ok || !body.success || !body.data) throw new Error(`HTTP ${res.status}`);
            const d = body.data;
            // Sin cambios no se toca el estado (evita recalcular la cotización en pantalla).
            if (d.version !== get().version || get().errorCarga) set((s) => ({ ...vigentesDe(d), borrador: porGuardar(s.borrador, completarParametros(d)) }));
            return;
          } catch { /* reintenta una vez */ }
        }
        // Si ya había leído la tarifa antes, se queda con esa.
        if (get().version === 0) set({ errorCarga: true });
      },
      setRcg: (c) => set((s) => (!parametrosPermitidos() ? s : aBorrador(s, { rcg: { ...(s.borrador?.rcg ?? s.rcg), ...c } }))),
      setRc: (c) => set((s) => (!parametrosPermitidos() ? s : aBorrador(s, { rc: { ...(s.borrador?.rc ?? s.rc), ...c } }))),
      // Vista cliente: nunca la técnica (ni por localStorage ni por el interruptor).
      setVistaTecnica: (vistaTecnica) => set({ vistaTecnica: vistaTecnica && !MODO_CLIENTE && parametrosPermitidos() }),
      restaurar: (que) => set((s) => {
        if (!parametrosPermitidos()) return s;
        const o = parametrosOficiales();
        return aBorrador(s, { ...(que === 'rc' ? {} : { rcg: o.rcg }), ...(que === 'rcg' ? {} : { rc: o.rc }) });
      }),
      importar: (json) => {
        if (!parametrosPermitidos()) throw new Error('Solo el área Técnica puede importar parámetros.');
        const j = json as { rcg?: Partial<ParametrosRcg>; rc?: Partial<ParametrosRc> };
        if (!j || typeof j !== 'object' || (!j.rcg && !j.rc)) throw new Error('El archivo no contiene parámetros del cotizador.');
        set((s) => aBorrador({ ...s, borrador: null }, completarParametros(j)));
      },
      descartar: () => set({ borrador: null }),
      publicar: async () => {
        const b = get().borrador;
        if (!b || !parametrosPermitidos()) return;
        let res: Response;
        try {
          res = await fetch(rutaApi('/config/parametros'), {
            method: 'POST', headers: { 'content-type': 'application/json', ...cabecerasSso() },
            body: JSON.stringify({ base: get().version, rcg: b.rcg, rc: b.rc }), signal: AbortSignal.timeout(20_000),
          });
        } catch {
          throw new Error('Sin conexión con el servidor del cotizador. Tus cambios siguen aquí: vuelve a intentarlo.');
        }
        const body = await res.json().catch(() => null) as { success?: boolean; data?: ParametrosVigentes; message?: string } | null;
        if (res.ok && body?.success && body.data) { set({ ...vigentesDe(body.data), borrador: null }); return; }
        if (res.status === 409) await get().cargar();
        throw new Error(body?.message || `No se pudieron guardar (HTTP ${res.status}).`);
      },
    }),
    {
      name: 'cotizador-rc.parametros',
      version: VERSION_PARAMETROS,
      // Los vigentes nunca se guardan en el navegador: siempre vienen del servidor.
      partialize: (s) => ({ borrador: s.borrador, vistaTecnica: s.vistaTecnica }),
      // Con SSO sin confirmar como Técnica no se lee ni se escribe localStorage.
      storage: createJSONStorage(() => ({
        getItem: (k: string) => (hayRestriccionSso() ? null : localStorage.getItem(k)),
        setItem: (k: string, v: string) => { if (!hayRestriccionSso()) localStorage.setItem(k, v); },
        removeItem: (k: string) => { if (!hayRestriccionSso()) localStorage.removeItem(k); },
      })),
      // Hasta la versión 1 cada navegador guardaba su propia tarifa: pasa a ser un borrador por guardar (no se pierde).
      migrate: (guardado, version) => {
        const g = (guardado ?? {}) as { rcg?: Partial<ParametrosRcg>; rc?: Partial<ParametrosRc>; vistaTecnica?: boolean };
        if (version >= 2) return guardado as ParametrosState;
        const p = completarParametros(g);
        return { borrador: mismosParametros(p, parametrosOficiales()) ? null : { ...p, base: 0 }, vistaTecnica: g.vistaTecnica === true } as ParametrosState;
      },
      merge: (guardado, actual) => {
        const g = (guardado ?? {}) as Partial<ParametrosState>;
        const b = g.borrador ? { ...completarParametros(g.borrador), base: Number(g.borrador.base) || 0 } : null;
        return {
          ...actual,
          // Antes de leer el servidor (version 0) no se sabe con qué comparar: lo hace cargar().
          borrador: !parametrosPermitidos() ? null : actual.version === 0 ? b : porGuardar(b, actual),
          vistaTecnica: g.vistaTecnica === true && !MODO_CLIENTE,
        };
      },
    },
  ),
);

export const exportarParametros = (s: Parametros) =>
  JSON.stringify({ version: VERSION_PARAMETROS, exportado: new Date().toISOString(), rcg: s.rcg, rc: s.rc }, null, 2);

// SSO: al confirmar el servidor que el usuario es del área Técnica se recuperan sus cambios sin guardar.
suscribirAcceso(() => { if (parametrosPermitidos()) void useParametrosStore.persist.rehydrate(); });
