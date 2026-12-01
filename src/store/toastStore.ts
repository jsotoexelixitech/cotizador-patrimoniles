import { toast as sonnerToast } from 'sonner';
import { useRaymundoStore } from './raymundoStore';

const DEFAULT_DURATION = 4500;

/** Misma API que los módulos RCV productivos. */
export const toast = {
  success: (title: string, description?: string, duration = DEFAULT_DURATION) =>
    sonnerToast.success(title, { description, duration }),

  error: (title: string, description?: string, duration = DEFAULT_DURATION) => {
    // Solo visual: Raymundo repite el motivo cuando es un dato faltante de la validación.
    if (/^Revisa/.test(title)) useRaymundoStore.getState().avisar(description ?? '');
    return sonnerToast.error(title, { description, duration });
  },

  warning: (title: string, description?: string, duration = DEFAULT_DURATION) =>
    sonnerToast.warning(title, { description, duration }),

  info: (title: string, description?: string, duration = DEFAULT_DURATION) =>
    sonnerToast.info(title, { description, duration }),

  dismiss: (id?: string | number) => sonnerToast.dismiss(id),
};
