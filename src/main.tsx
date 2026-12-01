import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { useSesionStore } from './store/sesionStore';
import './index.css';
import '@fontsource/poppins/400.css';
import '@fontsource/poppins/500.css';
import '@fontsource/poppins/600.css';
import '@fontsource/poppins/700.css';
import '@fontsource/libre-baskerville/400.css';
import '@fontsource/libre-baskerville/400-italic.css';
import '@fontsource/libre-baskerville/700.css';
import './sistema.css';

// SSO de Sys2000: valida el nexus_token con el servidor del cotizador (sin token es la landing web).
void useSesionStore.getState().cargar();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
