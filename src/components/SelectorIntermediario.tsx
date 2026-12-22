import { useEffect, useId, useRef, useState, useSyncExternalStore } from 'react';
import { Check, ChevronDown, Loader2, Search, UserCog } from 'lucide-react';
import { rutaApi } from '../api/base';
import { cn } from '../lib/utils';
import { elegirIntermediario, intermediarioElegido, suscribirElegido } from '../sso/elegido';
import { cabecerasSso } from '../sso/token';
import { useSesionStore } from '../store/sesionStore';

interface Opcion { cproductor: number; nombre: string; estatus: string; activo: boolean }
type Estado = { tipo: 'inactivo' } | { tipo: 'buscando' } | { tipo: 'listo'; opciones: Opcion[] } | { tipo: 'error'; mensaje: string };

const MIN = 2;
const ESPERA_MS = 300;

/**
 * Intermediario de la emisión, para el área Técnica y para quien entra por el SSO sin productor en el token (la sesión lo
 * informa con `puedeElegirProductor`; el servidor lo vuelve a comprobar en la búsqueda, al guardar y al emitir). Por defecto es el productor de la sesión; al elegir otro,
 * se manda como `productor_elegido` y el servidor lo valida (existe y activo). Combobox con búsqueda por código o nombre.
 */
export function SelectorIntermediario() {
  const { cargando, sesion, error } = useSesionStore();
  const elegido = useSyncExternalStore(suscribirElegido, intermediarioElegido);
  const [abierto, setAbierto] = useState(false);
  const [q, setQ] = useState('');
  const [estado, setEstado] = useState<Estado>({ tipo: 'inactivo' });
  const [activa, setActiva] = useState(-1);
  const id = useId();
  const raiz = useRef<HTMLDivElement>(null);
  const entrada = useRef<HTMLInputElement>(null);
  const ultima = useRef(0);
  const control = useRef<AbortController | null>(null);

  const tecnico = !cargando && !error && sesion.modo === 'intermediario' && sesion.puedeElegirProductor === true;
  // Sin productor propio no hay «mi productor» al que volver: la elección es obligatoria.
  const obligatorio = sesion.requiereProductor === true;

  // Búsqueda con espera; una respuesta vieja (otra consulta posterior) se descarta.
  useEffect(() => {
    control.current?.abort();
    const texto = q.trim();
    if (!abierto || texto.length < MIN) { setEstado({ tipo: 'inactivo' }); setActiva(-1); return; }
    const numero = ++ultima.current;
    const ctl = new AbortController();
    control.current = ctl;
    setEstado({ tipo: 'buscando' });
    const t = window.setTimeout(async () => {
      try {
        const res = await fetch(rutaApi(`/sso/intermediarios?q=${encodeURIComponent(texto)}`), { headers: cabecerasSso(), cache: 'no-store', signal: ctl.signal });
        const body = await res.json().catch(() => null) as { success?: boolean; data?: Opcion[]; message?: string } | null;
        if (numero !== ultima.current) return;
        if (res.ok && body?.success && Array.isArray(body.data)) { setEstado({ tipo: 'listo', opciones: body.data }); setActiva(-1); }
        else setEstado({ tipo: 'error', mensaje: body?.message || `No se pudo buscar (HTTP ${res.status}).` });
      } catch (e) {
        if (numero === ultima.current && (e as Error).name !== 'AbortError') setEstado({ tipo: 'error', mensaje: 'Sin conexión con el servidor del cotizador.' });
      }
    }, ESPERA_MS);
    return () => { window.clearTimeout(t); ctl.abort(); };
  }, [q, abierto]);

  // Cierra al hacer clic fuera.
  useEffect(() => {
    if (!abierto) return;
    const fuera = (e: MouseEvent) => { if (raiz.current && !raiz.current.contains(e.target as Node)) setAbierto(false); };
    document.addEventListener('mousedown', fuera);
    return () => document.removeEventListener('mousedown', fuera);
  }, [abierto]);

  if (!tecnico) return null;

  const opciones = estado.tipo === 'listo' ? estado.opciones : [];
  const idOpcion = (i: number) => `${id}-o${i}`;
  const cerrar = () => { setAbierto(false); setQ(''); };
  const elegir = (o: Opcion) => {
    if (!o.activo) return;
    elegirIntermediario(!obligatorio && o.cproductor === sesion.productor ? null : { cproductor: o.cproductor, nombre: o.nombre });
    cerrar();
  };
  const alTeclear = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') { e.preventDefault(); cerrar(); }
    else if (e.key === 'ArrowDown' && opciones.length) { e.preventDefault(); setActiva((i) => (i + 1) % opciones.length); }
    else if (e.key === 'ArrowUp' && opciones.length) { e.preventDefault(); setActiva((i) => (i <= 0 ? opciones.length - 1 : i - 1)); }
    else if (e.key === 'Enter' && activa >= 0 && opciones[activa]) { e.preventDefault(); elegir(opciones[activa]); }
  };
  const etiqueta = elegido ? `${elegido.cproductor} · ${elegido.nombre}` : obligatorio ? 'elige el productor' : `Productor ${sesion.productor}`;

  return (
    <div ref={raiz} className="relative">
      <button type="button" className="lm-btn lm-btn--secondary lm-btn--sm" aria-haspopup="listbox" aria-expanded={abierto} aria-controls={`${id}-panel`}
        onClick={() => { setAbierto((a) => !a); window.setTimeout(() => entrada.current?.focus(), 0); }}>
        <UserCog size={15} /> <span className="max-w-[16rem] truncate">Intermediario: {etiqueta}</span> <ChevronDown size={14} />
      </button>
      {abierto && (
        <div id={`${id}-panel`} className="absolute right-0 top-full z-50 mt-2 w-[min(26rem,90vw)] rounded-xl bg-white p-3 shadow-xl ring-1 ring-[#C5D0F2]">
          <label htmlFor={`${id}-q`} className="lm-etiqueta mb-2">Intermediario de la emisión</label>
          <div className="relative">
            <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#6B7399]" aria-hidden="true" />
            <input id={`${id}-q`} ref={entrada} className="lm-input pl-9" style={{ minHeight: 44 }} role="combobox" autoComplete="off" placeholder="Código o nombre (mín. 2 caracteres)"
              aria-expanded={opciones.length > 0} aria-controls={`${id}-lista`} aria-autocomplete="list" aria-activedescendant={activa >= 0 ? idOpcion(activa) : undefined}
              value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={alTeclear} />
          </div>
          <div className="mt-2 text-sm" aria-live="polite">
            {estado.tipo === 'buscando' && <p className="flex items-center gap-2 px-1 py-2 text-[#4A5280]"><Loader2 size={14} className="animate-spin" /> Buscando…</p>}
            {estado.tipo === 'error' && <p role="alert" className="px-1 py-2 text-[#B4232F]">{estado.mensaje}</p>}
            {estado.tipo === 'listo' && opciones.length === 0 && <p className="px-1 py-2 text-[#4A5280]">Sin resultados para «{q.trim()}».</p>}
            {estado.tipo === 'inactivo' && <p className="px-1 py-2 text-[#4A5280]">Escribe el código o el nombre del intermediario.</p>}
          </div>
          <ul id={`${id}-lista`} role="listbox" aria-label="Intermediarios" className="max-h-64 overflow-auto">
            {opciones.map((o, i) => (
              <li key={o.cproductor} id={idOpcion(i)} role="option" aria-selected={elegido?.cproductor === o.cproductor} aria-disabled={!o.activo}
                className={cn('flex cursor-pointer items-center justify-between gap-2 rounded-lg px-3 py-2', i === activa && 'bg-[#E7ECFB]', !o.activo && 'cursor-not-allowed opacity-50')}
                onMouseEnter={() => setActiva(i)} onMouseDown={(e) => e.preventDefault()} onClick={() => elegir(o)}>
                <span className="min-w-0 truncate"><strong>{o.cproductor}</strong> · {o.nombre || 'Sin nombre'}</span>
                {!o.activo ? <span className="text-xs">Inactivo</span> : elegido?.cproductor === o.cproductor ? <Check size={14} aria-hidden="true" /> : null}
              </li>
            ))}
          </ul>
          {elegido && !obligatorio && (
            <button type="button" className="lm-btn lm-btn--secondary lm-btn--sm mt-2" onClick={() => { elegirIntermediario(null); cerrar(); }}>
              Volver a mi productor ({sesion.productor})
            </button>
          )}
        </div>
      )}
    </div>
  );
}
