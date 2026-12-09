/**
 * Logo de La Mundial oculto en la barra superior y en los PDF de la cotización (RCG, RCP/RCE y constancia de recepción).
 * Temporal y solo para QA: se enciende con VITE_OCULTAR_LOGO_LM=1 en el .env.local del 121 y se aplica al compilar.
 * Sin la variable (producción, jsoto) el logo sale como siempre.
 */
export function ocultarLogoLm(): boolean {
  return ['1', 'true', 'si', 'sí'].includes(String(import.meta.env.VITE_OCULTAR_LOGO_LM ?? '').trim().toLowerCase());
}
