import { useEffect, useState } from 'react';
import { claseRc, useCotizacionStore } from '../../store/cotizacionStore';
import { useParametrosStore } from '../../store/parametrosStore';
import { RAMO_RCG } from '../../tarifas/planes-rcg';
import { numeroONulo } from '../../tarifas/comun';
import { varianteRc, varianteRcg, type VarianteLocal } from '../../flujo/escena';
import type { Pantalla } from '../../flujo/pantallas';
import type { Resumen } from './resumen';
import { Escena } from './Escena';

/** Coincide con el punto de quiebre del diseño en dos columnas. */
const ESCRITORIO = '(min-width: 1024px)';
export function useEscritorio(): boolean {
  const [v, setV] = useState(() => typeof window !== 'undefined' && !!window.matchMedia?.(ESCRITORIO).matches);
  useEffect(() => {
    const mq = window.matchMedia?.(ESCRITORIO);
    if (!mq) return;
    const fn = () => setV(mq.matches);
    mq.addEventListener?.('change', fn);
    return () => mq.removeEventListener?.('change', fn);
  }, []);
  return v;
}

/** La escena del flujo guiado: lee lo elegido (solo lectura) y se lo pasa a la ilustración animada. */
export function EscenaCotizacion({ r, pantalla }: { r: Resumen; pantalla: Pantalla }) {
  const producto = useCotizacionStore((s) => s.producto);
  const claseRcg = useCotizacionStore((s) => s.rcg.clase);
  const limiteRcg = useCotizacionStore((s) => s.rcg.limite);
  const rcClase = useCotizacionStore((s) => claseRc(s.rc));
  const sumaRc = useCotizacionStore((s) => s.rc.sumaDeseada);
  const planRcg = useCotizacionStore((s) => s.ramoSel === RAMO_RCG);
  const limMin = useParametrosStore((p) => p.rcg.limiteMin);
  const limMax = useParametrosStore((p) => p.rcg.limiteMax);
  const escritorio = useEscritorio();
  const esRc = producto === 'rc';
  const esRcg = producto === 'rcg' || (producto === 'planes' && planRcg);
  // Hasta llegar al riesgo (paso 3) el local es genérico; después cambia con la clase elegida.
  const variante: VarianteLocal = pantalla.paso < 3 ? 'general' : esRc ? varianteRc(rcClase) : esRcg ? varianteRcg(claseRcg) : 'general';
  const suma = pantalla.paso < 4 ? null : esRc ? numeroONulo(sumaRc) : esRcg ? numeroONulo(limiteRcg) : null;
  return (
    <Escena tipo={esRc ? 'equipo' : 'negocio'} variante={variante} suma={suma} limites={[limMin, limMax]}
      coberturas={pantalla.paso >= 4 ? r.coberturas : []} celebra={pantalla.id === 'resumen'} compacta={!escritorio} />
  );
}
