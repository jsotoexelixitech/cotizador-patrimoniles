import { useEffect, type ReactNode } from 'react';
import { useResumenStore } from '../../store/resumenStore';
import { useCotizacionRc, useCotizacionRcg, useCotizacionStore } from '../../store/cotizacionStore';
import { usePlanesStore } from '../../store/planesStore';
import { useCotizacionCoberturas } from '../../store/coberturasHook';
import { useCotizacionCombo } from '../../store/comboHook';
import { importe } from '../../tarifas/comun';
import { NOMBRES } from '../../tarifas/rcp-rce';

/** Lo que el recibo y el stepper muestran de la cotización en curso. Solo lectura: mismas cuentas del paso de cotización. */
export interface Resumen {
  prima: number | null;
  moneda: string;
  /** «Opción II», «Plan X»… */
  opcion: string;
  filas: { t: string; v: string }[];
  coberturas: string[];
  /** Texto cuando aún no hay prima. */
  vacio: string;
}

const VACIO: Resumen = { prima: null, moneda: '', opcion: '', filas: [], coberturas: [], vacio: 'Elige un producto para empezar.' };

export const textoPrima = (r: Resumen) => (r.prima == null ? null : `${r.opcion ? `${r.opcion} · ` : ''}${r.moneda} ${importe(r.prima)}`);

type Hijo = (r: Resumen) => ReactNode;

function Rcg({ children }: { children: Hijo }) {
  const cot = useCotizacionRcg();
  const rcg = useCotizacionStore((s) => s.rcg);
  const alt = cot.alternativas.find((a) => a.opcion === rcg.opcion) ?? cot.alternativas[0];
  if (!alt) return <>{children({ ...VACIO, moneda: rcg.moneda, vacio: 'Indica la suma asegurada para ver tu prima.' })}</>;
  return <>{children({
    prima: alt.prima, moneda: rcg.moneda, opcion: `Opción ${alt.opcion}`,
    filas: [{ t: 'Suma asegurada', v: `${rcg.moneda} ${importe(alt.limite)}` }, ...(alt.primaMinimaAplicada ? [{ t: 'Prima', v: 'Mínima aplicada' }] : [])],
    coberturas: ['Cobertura básica: R.C. Predios y Operaciones', ...cot.coberturas.map((c) => c.nombre)],
    vacio: '',
  })}</>;
}

function Rc({ children }: { children: Hijo }) {
  const cot = useCotizacionRc();
  const ok = cot.errores.length === 0;
  if (!ok) return <>{children({ ...VACIO, moneda: cot.simbolo, vacio: 'Completa los datos para ver tu prima.' })}</>;
  return <>{children({
    prima: cot.total, moneda: cot.simbolo, opcion: '',
    filas: cot.resultados.map((r) => ({ t: r.k === 'p' ? 'Patronal' : 'Empresarial', v: r.opcion ? `Opción ${r.opcion}` : 'Incluida' })),
    coberturas: cot.resultados.map((r) => NOMBRES[r.k]),
    vacio: '',
  })}</>;
}

function Planes({ children }: { children: Hijo }) {
  const planSel = useCotizacionStore((s) => s.planSel);
  const plan = usePlanesStore((p) => p.planes.find((x) => x.cplan === planSel));
  const cob = useCotizacionCoberturas();
  if (!plan) return <>{children({ ...VACIO, moneda: 'USD', vacio: 'Elige un plan para ver su prima.' })}</>;
  return <>{children({
    prima: cob ? cob.cot.prima_total : plan.prima, moneda: 'USD', opcion: plan.nombre,
    filas: [{ t: 'Suma asegurada', v: `USD ${importe(cob ? cob.cot.suma_asegurada : plan.suma)}` }],
    coberturas: (cob ? cob.cot.coberturas : plan.coberturas).map((c) => c.nombre),
    vacio: '',
  })}</>;
}

function Combo({ children }: { children: Hijo }) {
  const r = useCotizacionCombo();
  if (!r || !(r.cot.prima_total > 0)) return <>{children({ ...VACIO, moneda: r?.moneda ?? '', vacio: 'Marca las coberturas y sus sumas para ver la prima.' })}</>;
  return <>{children({
    prima: r.cot.prima_total, moneda: r.moneda, opcion: '',
    filas: [{ t: 'Suma asegurada', v: `${r.moneda} ${importe(r.cot.suma_asegurada)}` }],
    coberturas: r.cot.coberturas.map((c) => c.nombre),
    vacio: '',
  })}</>;
}

/** Calcula el resumen del producto elegido (cada producto con sus propios hooks) y lo pasa a quien lo pinta. */
export function ConResumen({ children }: { children: Hijo }) {
  const producto = useCotizacionStore((s) => s.producto);
  if (producto === 'rcg') return <Rcg>{children}</Rcg>;
  if (producto === 'rc') return <Rc>{children}</Rc>;
  if (producto === 'planes') return <Planes>{children}</Planes>;
  if (producto === 'combo') return <Combo>{children}</Combo>;
  return <>{children(VACIO)}</>;
}

/** Publica el resumen para el chip de prima y el recorrido sin envolver el flujo (cambiar de producto no lo remonta). */
export function PublicarResumen() {
  return <ConResumen>{(r) => <Publica r={r} />}</ConResumen>;
}

function Publica({ r }: { r: Resumen }) {
  const fijar = useResumenStore((s) => s.fijar);
  const huella = JSON.stringify(r);
  useEffect(() => { fijar(r); }, [huella]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}
