import { createContext, useContext } from 'react';
import type { IdPantalla } from './pantallas';

/** Pantalla a la que pertenece lo que se pinta (la que sale conserva la suya mientras se va). */
export const PantallaCtx = createContext<IdPantalla | null>(null);
export const usePantallaPropia = (): IdPantalla | null => useContext(PantallaCtx);
