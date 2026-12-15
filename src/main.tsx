import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { useSesionStore } from './store/sesionStore';
import { useParametrosStore } from './store/parametrosStore';
import { useWizardStore } from './store/wizardStore';
import { precargarCoreografias } from './anim/Coreo';
import './index.css';
import '@fontsource/poppins/400.css';
import '@fontsource/poppins/500.css';
import '@fontsource/poppins/600.css';
import '@fontsource/poppins/700.css';
import '@fontsource/libre-baskerville/400.css';
import '@fontsource/libre-baskerville/400-italic.css';
import '@fontsource/libre-baskerville/700.css';
import './sistema.css';

// Página abierta desde antes de un despliegue que pide un archivo que ya no está: en lugar del error del navegador en inglés,
// el aviso que ya muestra cada pantalla dice qué hacer. (scripts/publicar-build.sh conserva los archivos 30 días.)
window.addEventListener('vite:preloadError', (e) => {
  e.payload.message = 'No se pudo cargar una parte del cotizador. Revisa tu conexión, recarga la página (Ctrl + F5) e inténtalo de nuevo.';
});

// SSO de Sys2000: valida el nexus_token con el servidor del cotizador (sin token es la landing web).
void useSesionStore.getState().cargar();
// Tarifa vigente (la que guarda Técnica para todos). Se vuelve a leer al regresar a la pestaña, salvo con la prima ya en pantalla.
void useParametrosStore.getState().cargar();
document.addEventListener('visibilitychange', () => {
  const { vista, step } = useWizardStore.getState();
  if (document.visibilityState === 'visible' && (vista !== 'cotizador' || step < 4)) void useParametrosStore.getState().cargar();
});
// GSAP va en un chunk aparte: se pide ya, en paralelo, para que la entrada de la portada no espere.
precargarCoreografias();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
