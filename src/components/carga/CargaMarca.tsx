import { useEffect, useState } from 'react';
import { IsotipoCarga } from './IsotipoCarga';

/** Porcentaje que avanza y se frena cerca del 95 %: nunca vuelve a 0 ni promete tiempos. */
export function useProgresoFalso(activo: boolean): number {
  const [pct, setPct] = useState(8);
  useEffect(() => {
    if (!activo) return;
    const id = setInterval(() => setPct((p) => Math.min(95, p + Math.max(0.3, (95 - p) * 0.06))), 400);
    return () => clearInterval(id);
  }, [activo]);
  return pct;
}

/**
 * Indicador de progreso de marca. `mensaje` fijo, o `etapas` que avanzan (mensajes honestos, sin tiempos).
 * `compacto` = línea corta para dentro de tarjetas o botones; si no, bloque con isotipo.
 */
export function CargaMarca({ mensaje, etapas, compacto = false }: { mensaje?: string; etapas?: string[]; compacto?: boolean }) {
  const pct = useProgresoFalso(true);
  const [i, setI] = useState(0);
  useEffect(() => {
    if (!etapas || etapas.length < 2) return;
    const id = setInterval(() => setI((n) => Math.min(etapas.length - 1, n + 1)), 2600);
    return () => clearInterval(id);
  }, [etapas]);
  const texto = mensaje ?? etapas?.[i] ?? 'Cargando…';

  return (
    <div role="status" aria-live="polite" className={compacto ? 'carga-marca carga-marca--compacta' : 'carga-marca'}>
      {!compacto && <IsotipoCarga size={44} />}
      <div className="carga-marca__cuerpo">
        <p className="carga-marca__texto">{texto}</p>
        <div className="carga-barra" aria-hidden="true"><div className="carga-barra__relleno" style={{ width: `${pct}%` }} /></div>
      </div>
    </div>
  );
}

/** Esqueleto con shimmer con la forma de las tarjetas de plan. */
export function EsqueletoTarjetas({ n = 3 }: { n?: number }) {
  return (
    <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3" aria-hidden="true">
      {Array.from({ length: n }, (_, k) => (
        <div key={k} className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3 esq-entrada" style={{ animationDelay: `${k * 70}ms` }}>
          <div className="esq h-4 w-2/3 rounded" />
          <div className="esq h-8 w-1/2 rounded" />
          <div className="esq h-3 w-1/3 rounded" />
          <div className="esq h-3 w-5/6 rounded" />
          <div className="esq h-3 w-3/4 rounded" />
        </div>
      ))}
    </div>
  );
}

/** Esqueleto con la forma de la tabla de coberturas (casilla + nombre + suma). */
export function EsqueletoCoberturas({ filas = 5 }: { filas?: number }) {
  return (
    <div className="rounded-xl border border-slate-200 overflow-hidden" aria-hidden="true">
      <div className="bg-slate-50 px-3 py-2 flex justify-between"><div className="esq h-3 w-24 rounded" /><div className="esq h-3 w-28 rounded" /></div>
      {Array.from({ length: filas }, (_, k) => (
        <div key={k} className="border-t border-slate-100 px-3 py-3 flex items-center justify-between gap-4 esq-entrada" style={{ animationDelay: `${k * 60}ms` }}>
          <div className="flex items-center gap-2 flex-1"><div className="esq h-4 w-4 rounded" /><div className="esq h-3 rounded" style={{ width: `${45 + ((k * 17) % 35)}%` }} /></div>
          <div className="esq h-7 w-28 rounded-lg" />
        </div>
      ))}
    </div>
  );
}

/** Bloque de carga de coberturas/planes: barra de marca + esqueleto con la forma real. */
export function CargaCoberturas({ mensaje, variante = 'tabla' }: { mensaje: string; variante?: 'tabla' | 'tarjetas' }) {
  return (
    <div className="space-y-3">
      <CargaMarca mensaje={mensaje} />
      {variante === 'tarjetas' ? <EsqueletoTarjetas /> : <EsqueletoCoberturas />}
    </div>
  );
}
