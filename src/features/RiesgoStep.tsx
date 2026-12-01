import { useMemo, useState } from 'react';
import { Briefcase, Building2, Factory, GraduationCap, Hotel, Search, Store } from 'lucide-react';
import { Aviso } from '../components/ui/Aviso';
import { Field, Input, Select } from '../components/ui/FormField';
import { StepActions } from '../components/ui/StepActions';
import { Eleccion, Elecciones, entra } from '../components/ui/Eleccion';
import { avanzarTrasElegir } from '../flujo/useFlujo';
import type { IdPantalla } from '../flujo/pantallas';
import * as RadioGroup from '@radix-ui/react-radio-group';
import { motion } from 'motion/react';
import { Segmented } from '../components/ui/Segmented';
import { Monto } from '../components/ui/Monto';
import { porcentaje } from '../tarifas/comun';
import { AVISO_MESA_TECNICA, INDOLE_OTRA, tasaPromedio } from '../tarifas/rcg';
import { useParametrosStore } from '../store/parametrosStore';
import { actividadesDeClase, tasaMedia, type BaseNomina, type MonedaRc } from '../tarifas/rcp-rce';
import { claseRc, useCotizacionRc, useCotizacionRcg, useCotizacionStore, useMesaTecnica } from '../store/cotizacionStore';
import { usePlanesStore } from '../store/planesStore';
import { MODO_CLIENTE } from '../config/modoCliente';
import { toast } from '../store/toastStore';

/** Paso «Riesgo» por pantallas: RCG (clase → actividad), RCP/RCE (clasificación → nómina) o la descripción del bien. */
export function RiesgoStep({ pantalla }: { pantalla: IdPantalla }) {
  if (pantalla === 'riesgo') return <RiesgoPlan />;
  if (pantalla === 'clase-rc' || pantalla === 'nomina') return <RiesgoRc pantalla={pantalla} />;
  return <RiesgoRcg pantalla={pantalla} />;
}

/** Ícono de cada clase del RCG, por su posición en Parámetros (decorativo; si hay más clases, el genérico). */
const ICONOS_CLASE = [Briefcase, Store, Hotel, GraduationCap, Factory];

/** Actividad restringida: ya no bloquea; se avisa aquí y en la cotización, y el resumen y el PDF lo indican. */
export function AvisoMesaTecnica() {
  return <Aviso><strong>{AVISO_MESA_TECNICA}.</strong> Puedes continuar: la cotización quedará sujeta a su aprobación.</Aviso>;
}

const avisarMesaTecnica = () => toast.warning(AVISO_MESA_TECNICA, 'La cotización quedará sujeta a su aprobación.');

const intentoApto = (pide: boolean, apto: string) => (pide && !(Number(apto) > 0) ? 'Indica el número de apartamento o unidad.' : undefined);

/** Ramos de Sis2000 distintos del RCG y combos: no hay tarifa por clase, solo la descripción del riesgo. */
function RiesgoPlan() {
  const rcg = useCotizacionStore((s) => s.rcg);
  const setRcg = useCotizacionStore((s) => s.setRcg);
  const combo = useCotizacionStore((s) => s.producto === 'combo');
  const cramo = useCotizacionStore((s) => (combo ? s.ramoCombo : s.ramoSel));
  const apartamento = useCotizacionStore((s) => s.comun.apartamento);
  const setComun = useCotizacionStore((s) => s.setComun);
  // Hogar (38): Sis2000 identifica la póliza por cédula + plan + apartamento. El combo lo pide al emitir (ramos 28 y 38).
  const pideApto = !combo && cramo === 38;
  const errorApto = intentoApto(pideApto, apartamento);
  const xramo = usePlanesStore((s) => (s.ramos.find((r) => r.cramo === cramo) ?? s.ramosCombo?.find((r) => r.cramo === cramo))?.xramo);
  const mesaTecnica = useMesaTecnica();
  const [intento, setIntento] = useState(false);
  const error = intento && !rcg.actividadEspecifica.trim() ? 'Describe el bien o la actividad asegurada.' : undefined;

  return (
    <div className="gf-bloques">
      <div {...entra(0)}>
        {(xramo || cramo != null) && <p className="lm-sub mb-3">{xramo ? `Ramo ${xramo}` : `Ramo ${cramo}`}</p>}
        <Field label="Bien o actividad asegurada" full error={error}
          hint={combo ? 'Aparece en la cotización como bien o actividad asegurada.' : 'Va en la descripción del bien de la póliza (p. ej. nombre y matrícula de la embarcación, o el inmueble).'}>
          <Input value={rcg.actividadEspecifica} maxLength={250} onChange={(e) => setRcg({ actividadEspecifica: e.target.value })} placeholder="Ej. Apartamento 5-B, Residencias Los Palos Grandes" />
        </Field>
        {pideApto && (
          <div className="grid sm:grid-cols-3 gap-4 mt-4">
            <Field label="N.º de apartamento / unidad" error={intento ? errorApto : undefined} hint="Solo números. Sis2000 identifica la póliza por cédula + plan + unidad.">
              <Input inputMode="numeric" maxLength={6} value={apartamento} onChange={(e) => setComun({ apartamento: e.target.value.replace(/\D/g, '') })} placeholder="Ej. 52" />
            </Field>
          </div>
        )}
      </div>

      {mesaTecnica && <AvisoMesaTecnica />}

      <StepActions onContinue={() => {
        setIntento(true);
        if (!rcg.actividadEspecifica.trim()) { toast.error('Revisa el riesgo', 'Describe el bien o la actividad asegurada.'); return false; }
        if (errorApto) { toast.error('Revisa el riesgo', errorApto); return false; }
        if (mesaTecnica) avisarMesaTecnica();
        return true;
      }} />
    </div>
  );
}

/** Clase de riesgo e índole del RCG (mismo store y reglas). Lo usan la opción RCG y el combo del ramo 28. */
export function CamposClaseRcg({ errorIndole }: { errorIndole?: string }) {
  const prm = useParametrosStore((s) => s.rcg);
  const rcg = useCotizacionStore((s) => s.rcg);
  const setRcg = useCotizacionStore((s) => s.setRcg);
  const clase = prm.clases[rcg.clase] ?? prm.clases[0];
  return (
    <>
          <div className="sm:col-span-2 min-w-0">
            <p className="lm-etiqueta mb-2" id="clase-rcg">Clase de riesgo</p>
            {/* Pocas clases: tarjetas de radio (flechas del teclado) en vez de un desplegable. */}
            <RadioGroup.Root className="rd" aria-labelledby="clase-rcg" value={String(prm.clases[rcg.clase] ? rcg.clase : 0)}
              onValueChange={(v) => { const i = Number(v); setRcg({ clase: i, tasa: String(tasaPromedio(prm.clases[i])) }); }}>
              {prm.clases.map((c, i) => (
                <RadioGroup.Item key={c.nombre} value={String(i)} className="rd__it">
                  <span className="rd__p" aria-hidden="true">
                    <RadioGroup.Indicator forceMount asChild>
                      <motion.i initial={false} animate={{ scale: rcg.clase === i ? 1 : 0 }} transition={{ type: 'spring', stiffness: 600, damping: 28 }} />
                    </RadioGroup.Indicator>
                  </span>
                  <span className="min-w-0">
                    <span className="block font-semibold text-[0.95rem] text-[#0B1235] leading-snug">{c.etiqueta}</span>
                    {!MODO_CLIENTE && <span className="block text-[0.82rem] text-slate-500 tabular-nums mt-0.5">Tasa {c.min.toFixed(2)} % – {c.max.toFixed(2)} %</span>}
                  </span>
                </RadioGroup.Item>
              ))}
            </RadioGroup.Root>
            {!MODO_CLIENTE && <p className="lm-ayuda mt-2">Rango de tasa: {clase.min.toFixed(2)} % – {clase.max.toFixed(2)} %</p>}
          </div>
          <CampoIndoleRcg errorIndole={errorIndole} />
    </>
  );
}

/** Índole específica del RCG: las de la clase elegida, las de industrias y las restringidas (mismo store y reglas). */
export function CampoIndoleRcg({ errorIndole }: { errorIndole?: string }) {
  const prm = useParametrosStore((s) => s.rcg);
  const rcg = useCotizacionStore((s) => s.rcg);
  const setRcg = useCotizacionStore((s) => s.setRcg);
  const clase = prm.clases[rcg.clase] ?? prm.clases[0];
  return (
          <Field label="Índole específica" full error={errorIndole}
            hint={rcg.indole === INDOLE_OTRA ? 'Describe claramente la actividad abajo. Sujeto a revisión de suscripción.' : 'Selección sujeta a revisión de suscripción.'}>
            <Select value={rcg.indole} onChange={(e) => setRcg({ indole: e.target.value })}>
              <option value="">Seleccione una índole específica…</option>
              <optgroup label="Actividades de la clase seleccionada">
                {clase.indoles.map((v) => <option key={v} value={v}>{v}</option>)}
                <option value={INDOLE_OTRA}>{INDOLE_OTRA}</option>
              </optgroup>
              <optgroup label="Clasificación obligatoria: Industrias">
                {prm.industrias.map((v) => <option key={v} value={v}>{v}{!clase.industria ? ' (requiere clase Industrias)' : ''}</option>)}
              </optgroup>
              <optgroup label="Restringidas — sujetas a la mesa técnica">
                {prm.restringidas.map((v) => <option key={v} value={v}>⚠ {v}</option>)}
              </optgroup>
            </Select>
          </Field>
  );
}

/** RCG en dos pantallas: la clase (tarjetas; al elegirla se sigue solo) y la índole con la actividad específica. */
function RiesgoRcg({ pantalla }: { pantalla: IdPantalla }) {
  const prm = useParametrosStore((s) => s.rcg);
  const rcg = useCotizacionStore((s) => s.rcg);
  const setRcg = useCotizacionStore((s) => s.setRcg);
  const cot = useCotizacionRcg();
  const [intento, setIntento] = useState(false);
  const err = (k: 'indole' | 'actividadEspecifica') => (intento || rcg[k] ? cot.errores[k] : undefined);
  const elegida = prm.clases[rcg.clase] ? rcg.clase : 0;

  if (pantalla === 'clase') {
    return (
      <div className="gf-bloques">
        <Elecciones etiqueta="Clase de riesgo" columnas={2}>
          {prm.clases.map((c, i) => (
            <Eleccion key={c.nombre} i={i} Icon={ICONOS_CLASE[i] ?? Building2} titulo={c.etiqueta} activa={elegida === i}
              detalle={MODO_CLIENTE ? undefined : <span className="tabular-nums">Tasa {c.min.toFixed(2)} % – {c.max.toFixed(2)} %</span>}
              // Igual que antes: cambiar de clase propone su tasa promedio; volver a tocar la misma no la pisa.
              onElegir={() => { if (i !== rcg.clase) setRcg({ clase: i, tasa: String(tasaPromedio(prm.clases[i])) }); avanzarTrasElegir('clase'); }} />
          ))}
        </Elecciones>
        <StepActions />
      </div>
    );
  }

  return (
    <div className="gf-bloques">
      <div className="gf-campos" {...entra(0)}>
        <p className="sm:col-span-2 lm-ayuda !mt-0">Clase: <strong className="text-[#0F1A5A]">{(prm.clases[rcg.clase] ?? prm.clases[0]).etiqueta}</strong>{!MODO_CLIENTE && <> · rango de tasa {(prm.clases[rcg.clase] ?? prm.clases[0]).min.toFixed(2)} % – {(prm.clases[rcg.clase] ?? prm.clases[0]).max.toFixed(2)} %</>}</p>
        <CampoIndoleRcg errorIndole={err('indole')} />
        <Field label="Actividad específica" full error={err('actividadEspecifica')}>
          <Input value={rcg.actividadEspecifica} maxLength={180} onChange={(e) => setRcg({ actividadEspecifica: e.target.value })} placeholder="Ej. Venta de medicinas y artículos de cuidado personal" />
        </Field>
      </div>

      {cot.restringida && <AvisoMesaTecnica />}

      <StepActions onContinue={() => {
        setIntento(true);
        const e = cot.errores.indole ?? cot.errores.actividadEspecifica ?? cot.errores.clase;
        if (e) { toast.error('Revisa el riesgo', e); return false; }
        if (cot.restringida) avisarMesaTecnica();
        return true;
      }} />
    </div>
  );
}

/**
 * Clase común y actividad del riesgo de RCP/RCE (mismo store y reglas). Lo usan la opción RC y el combo de los ramos
 * 27 y 37; el combo RCP no pide la actividad (`conActividad` false) porque la tasa patronal no depende de ella.
 */
export function CamposClaseRc({ intento, conActividad = true, conIndole = true }: { intento: boolean; conActividad?: boolean; conIndole?: boolean }) {
  const prmRc = useParametrosStore((s) => s.rc);
  const rc = useCotizacionStore((s) => s.rc);
  const setRc = useCotizacionStore((s) => s.setRc);
  const setRcProducto = useCotizacionStore((s) => s.setRcProducto);
  const [filtro, setFiltro] = useState('');
  const clase = claseRc(rc);
  const actividades = useMemo(() => (clase === null ? [] : actividadesDeClase(clase, prmRc)), [clase, prmRc]);
  const filtradas = actividades.filter((i) => !filtro || prmRc.actividades[i][0].toLowerCase().includes(filtro.toLowerCase()));
  const actividad = rc.actividad === '' ? null : prmRc.actividades[Number(rc.actividad)];

  // Al cambiar clase/actividad se propone la tasa media del rango (igual que el original).
  const aplicarClase = (c: number | null) => {
    setRc({ actividad: '' });
    setRcProducto('p', { tasa: c === null ? '' : String(tasaMedia(prmRc.clases[c])) });
    setRcProducto('e', { tasa: '' });
  };

  return (
    <>
          {conIndole && (
            <Field label="Índole (descripción de la actividad)" full>
              <Input value={rc.indole} onChange={(e) => setRc({ indole: e.target.value })} placeholder="Ej. Venta de repuestos automotrices" />
            </Field>
          )}
          <Field label="Clase común" full hint={clase !== null && !MODO_CLIENTE ? `Patronal: ${porcentaje(prmRc.clases[clase][1])} – ${porcentaje(prmRc.clases[clase][2])}` : undefined}>
            <Select value={rc.claseSel} onChange={(e) => {
              const v = e.target.value;
              setRc({ claseSel: v, claseRelacionada: '' });
              aplicarClase(v === '' || v === 'other' ? null : Number(v));
            }}>
              <option value="">Selecciona una clase</option>
              {prmRc.clases.map((r, i) => <option key={r[0]} value={i}>{i + 1}. {r[0]}</option>)}
              <option value="other">12. Otras (especificar)</option>
            </Select>
          </Field>
          {rc.claseSel === 'other' && (
            <Field label="Clase relacionada" full>
              <Select value={rc.claseRelacionada} onChange={(e) => { setRc({ claseRelacionada: e.target.value }); aplicarClase(e.target.value === '' ? null : Number(e.target.value)); }}>
                <option value="">Selecciona la clase más parecida</option>
                {prmRc.clases.map((r, i) => <option key={r[0]} value={i}>{i + 1}. {r[0]}</option>)}
              </Select>
            </Field>
          )}
          {conActividad && clase !== null && (
            <>
              <Field label="Buscar actividad">
                <div className="relative">
                  <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <Input className="pl-9" type="search" value={filtro} onChange={(e) => setFiltro(e.target.value)} placeholder="Filtrar por nombre…" />
                </div>
              </Field>
              <Field label={`Actividad del riesgo (${filtradas.length})`}
                hint={actividad && !MODO_CLIENTE ? `Empresarial: ${porcentaje(actividad[1])} – ${porcentaje(actividad[2])}` : undefined}
                error={intento && rc.actividad === '' ? 'Selecciona una actividad vinculada a la clase.' : undefined}>
                <Select value={rc.actividad} onChange={(e) => {
                  setRc({ actividad: e.target.value });
                  setRcProducto('e', { tasa: e.target.value === '' ? '' : String(tasaMedia(prmRc.actividades[Number(e.target.value)])) });
                }}>
                  <option value="">Selecciona la actividad</option>
                  {filtradas.map((i) => <option key={i} value={i}>{prmRc.actividades[i][0]}</option>)}
                </Select>
              </Field>
            </>
          )}
    </>
  );
}

/** Moneda y nómina de RCP/RCE (mismo store y reglas). Lo usan la opción RC y el combo de los ramos 27 y 37. */
export function CamposNominaRc() {
  const rc = useCotizacionStore((s) => s.rc);
  const setRc = useCotizacionStore((s) => s.setRc);
  const cot = useCotizacionRc();
  const ves = rc.moneda === 'VES';
  const simbolo = ves ? 'Bs' : rc.moneda;
  return (
    <>
          <div className="min-w-0 sm:col-span-2">
            <p className="lm-etiqueta mb-2">Moneda</p>
            <Segmented<MonedaRc> bloque etiqueta="Moneda" value={rc.moneda} onChange={(v) => setRc({ moneda: v })}
              opciones={[{ valor: 'USD', etiqueta: 'Dólares (USD)' }, { valor: 'EUR', etiqueta: 'Euros (EUR)' }, { valor: 'VES', etiqueta: 'Bolívares (Bs)' }]} />
          </div>
          {ves && (
            <Field label="Tasa BCV del día (1 USD = Bs)" hint="Tasa oficial publicada por el BCV.">
              <Input type="number" min={0} step="0.0001" value={rc.tasaBcv} onChange={(e) => setRc({ tasaBcv: e.target.value })} />
            </Field>
          )}
          <div className="min-w-0 sm:col-span-2">
            <p className="lm-etiqueta mb-2">Base</p>
            <Segmented<BaseNomina> bloque etiqueta="Base" value={rc.base} onChange={(v) => setRc({ base: v })}
              opciones={[{ valor: 'employee', etiqueta: 'Salario anual promedio por empleado' }, { valor: 'total', etiqueta: 'Nómina anual total' }]} />
          </div>
          <Field label={`Monto anual (${simbolo})`} hint={ves ? 'Monto en bolívares.' : `Promedio por empleado mínimo ${simbolo} 1.800.`}>
            <Input type="number" min={0} step="0.01" value={rc.monto} onChange={(e) => setRc({ monto: e.target.value })} />
          </Field>
          <Field label="Cantidad de empleados">
            <Input type="number" min={1} step={1} value={rc.empleados} onChange={(e) => setRc({ empleados: e.target.value })} />
          </Field>
          <div className="sm:col-span-2 rounded-xl bg-[#F1F3FA] border border-[#E3E6F0] px-4 py-2.5 flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
            <p className="lm-sub">Nómina anual total</p>
            <Monto valor={cot.nomina} moneda={simbolo} className="suma-viva !text-[1.4rem]" />
          </div>
    </>
  );
}

/** RCP/RCE en dos pantallas: clasificación (índole, clase común y actividad) y nómina. */
function RiesgoRc({ pantalla }: { pantalla: IdPantalla }) {
  const cot = useCotizacionRc();
  const [intento, setIntento] = useState(false);
  // Mismos errores del motor (paso «riesgo»): la primera pantalla revisa los de la clasificación; la segunda, todos.
  const deClase = (e: string) => /índole|Actividad del Riesgo/i.test(e);
  const errores = pantalla === 'clase-rc' ? cot.erroresPorPaso.riesgo.filter(deClase) : cot.erroresPorPaso.riesgo;

  return (
    <div className="gf-bloques">
      <div className="gf-campos" {...entra(0)}>
        {pantalla === 'clase-rc' ? <CamposClaseRc intento={intento} /> : <CamposNominaRc />}
      </div>

      {intento && errores.map((x) => <Aviso key={x} tono="error">{x}</Aviso>)}

      <StepActions onContinue={() => {
        setIntento(true);
        const e = errores[0];
        if (e) { toast.error('Revisa el riesgo', e); return false; }
        return true;
      }} />
    </div>
  );
}
