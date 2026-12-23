import { useEffect, useId, useRef, useState, type ElementType, type ReactNode } from 'react';
import * as Accordion from '@radix-ui/react-accordion';
import { AnimatePresence, LayoutGroup, motion } from 'motion/react';
import { latir } from '../anim/latir';
import { prefiereMenosMovimiento } from '../components/carga/useReducedMotion';
import { CargaCoberturas } from '../components/carga/CargaMarca';
import { CifraAnimada } from '../components/carga/CifraAnimada';
import { ArrowRight, Calculator, Check, ChevronDown, Layers, ListChecks, Lock, RefreshCw, Scale, Shield, ShieldCheck, Stamp } from 'lucide-react';
import { Casilla } from '../components/ui/Casilla';
import { Monto } from '../components/ui/Monto';
import { CheckTrazado } from '../components/ui/CheckTrazado';
import { Segmented } from '../components/ui/Segmented';
import { FrecuenciaPagoBloque } from './FrecuenciaPagoBloque';
import { SectionCard } from '../components/ui/SectionCard';
import { Field, Input, Select } from '../components/ui/FormField';
import { StepActions } from '../components/ui/StepActions';
import { Aviso } from '../components/ui/Aviso';
import { Button } from '../components/ui/Button';
import { cn } from '../lib/utils';
import { importe, numeroONulo, porcentaje } from '../tarifas/comun';
import { descripcionOpcionesRcg, errorSumaRcg, MONEDAS_RCG, type MonedaRcg } from '../tarifas/rcg';
import {
  COBERTURAS_BASICAS, mesesDeVigencia, NOMBRES, OPCIONES, opcionalesDe, sumaDeseadaMaxima, validarSumaDeseada, type IdOpcion, type ParametrosRc,
} from '../tarifas/rcp-rce';
import { useParametrosStore } from '../store/parametrosStore';
import { useCotizacionPlanesRcg, useCotizacionRc, useCotizacionRcg, useCotizacionStore, useMesaTecnica, type K } from '../store/cotizacionStore';
import { usePlanesStore } from '../store/planesStore';
import { RAMO_RCG, primasTarifaRcg } from '../tarifas/planes-rcg';
import { sumaDe } from '../tarifas/coberturas';
import { esRamoCoberturas, useCotizacionCoberturas } from '../store/coberturasHook';
import { useCotizacionCombo, useNombreRamo } from '../store/comboHook';
import { coberturasOtraMoneda, coberturasSinTarifa, monedaBaseCombo, monedaCobertura, sinTarifa, type PrimaTecnica } from '../tarifas/combo';
import { NOMBRE_COTIZADOR, type TarifaOficial } from '../tarifas/combo-rc';
import { toast } from '../store/toastStore';
import { AvisoMesaTecnica, CamposClaseRc, CamposClaseRcg, CamposNominaRc } from './RiesgoStep';
import { SliderSuma } from '../components/ui/SliderSuma';
import { Hoja } from '../components/ui/Hoja';
import { entra } from '../components/ui/Eleccion';
import type { IdPantalla } from '../flujo/pantallas';
import { MODO_CLIENTE } from '../config/modoCliente';

/** Paso «Cotización» por pantallas: RCG (suma → opción), RCP/RCE (suma por trabajador → una pantalla por producto), planes o combo. */
export function CotizacionStep({ pantalla }: { pantalla: IdPantalla }) {
  const mesaTecnica = useMesaTecnica();
  const vista = pantalla === 'planes' ? <CotizacionPlanes />
    : pantalla === 'combo' ? <CotizacionCombo />
    : pantalla === 'suma' || pantalla === 'opcion' ? <CotizacionRcg pantalla={pantalla} /> : <CotizacionRc pantalla={pantalla} />;
  // Actividad restringida: se sigue cotizando, con el mismo aviso del paso de riesgo.
  return <div className="gf-bloques">{mesaTecnica && <AvisoMesaTecnica />}{vista}</div>;
}

/** Botón-resumen que abre una hoja con el detalle (coberturas, condiciones, adicionales): nada de tablas largas en línea. */
export function VerMas({ Icon, titulo, detalle, accion = 'Ver todas', onClick, i = 0 }: {
  Icon: ElementType; titulo: ReactNode; detalle?: ReactNode; accion?: string; onClick: () => void; i?: number;
}) {
  return (
    <motion.button type="button" className="vm" onClick={onClick} whileHover={{ y: -3 }} whileTap={{ scale: 0.98 }} transition={{ type: 'spring', stiffness: 460, damping: 28 }} {...entra(i)}>
      <span className="vm__ico" aria-hidden="true"><Icon size={19} /></span>
      <span className="min-w-0 flex-1">
        <span className="vm__tit">{titulo}</span>
        {detalle && <span className="vm__det">{detalle}</span>}
      </span>
      <span className="vm__acc">{accion} <ArrowRight size={15} /></span>
    </motion.button>
  );
}


/** Topes de suma de una cobertura para mostrar bajo el campo; 0 = sin tope. */
const topes = (min: number, max: number) =>
  min > 0 || max > 0 ? [min > 0 && `mín. ${importe(min)}`, max > 0 && `máx. ${importe(max)}`].filter(Boolean).join(' · ') : '';

/** Tarjeta de opción seleccionable, mismo patrón que las tarjetas de plan de RCV. */
/**
 * Comparador de opciones (tabla de precios): la elegida se llena de azul con un fondo que se desliza entre columnas
 * (layoutId), se ensancha y despliega su detalle. `valor` + `moneda` animan la prima dígito a dígito.
 */
export function Comparador({ children, pesos }: { children: ReactNode; pesos: boolean[] }) {
  return (
    <LayoutGroup id={useId()}>
      <div className="cmp" style={{ ['--cols' as string]: pesos.map((p) => (p ? '1.28fr' : '1fr')).join(' ') }}>{children}</div>
    </LayoutGroup>
  );
}

export function TarjetaOpcion({ titulo, activa, onClick, prima, valor, moneda, children, resumen, etiqueta, destacada, disabled }: {
  titulo: string; activa: boolean; onClick: () => void; prima: string; valor?: number; moneda?: string; children?: ReactNode;
  /** Línea que se ve siempre; `children` es el detalle que despliega la opción elegida. */
  resumen?: ReactNode; etiqueta?: string; destacada?: boolean; disabled?: boolean;
}) {
  // Al recalcularse la prima (cambió la suma), la opción elegida late una vez; las cifras cuentan solas (NumberFlow).
  const previo = useRef(valor);
  const [latido, setLatido] = useState(0);
  const cifra = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    const cambio = previo.current != null && valor != null && previo.current !== valor;
    previo.current = valor;
    if (!cambio || !activa || prefiereMenosMovimiento()) return;
    setLatido((n) => n + 1);
    latir(cifra.current, 1.06);
  }, [valor]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <motion.button layout type="button" onClick={onClick} disabled={disabled} aria-pressed={activa} data-activa={activa} className="cmp__op"
      transition={{ type: 'spring', stiffness: 360, damping: 34 }} whileTap={disabled ? undefined : { scale: 0.985 }}>
      {activa && <motion.span layoutId="cmp-fondo" className="cmp__fondo" transition={{ type: 'spring', stiffness: 360, damping: 34 }} />}
      {activa && latido > 0 && <motion.span key={latido} className="cmp__latido" aria-hidden="true" initial={{ opacity: 0.6, scale: 1 }} animate={{ opacity: 0, scale: 1.05 }} transition={{ duration: 0.55, ease: 'easeOut' }} />}
      {destacada && <span className="cmp__cinta">Recomendada</span>}
      <motion.div layout="position" className="flex flex-col flex-1">
        <p className="cmp__nom">
          <span>{titulo}</span>
          <span className="cmp__marca" aria-hidden="true">{activa && <motion.span className="grid place-items-center" initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 600, damping: 26 }}><CheckTrazado size={14} grosor={3.4} retraso={0.08} /></motion.span>}</span>
        </p>
        <p ref={cifra} className="cmp__prima">{valor != null && moneda ? <Monto valor={valor} moneda={moneda} /> : <CifraAnimada texto={prima} />}</p>
        {etiqueta && <p className="cmp__et">{etiqueta}</p>}
        {(resumen || children) && (
          <div className="cmp__det">
            {resumen}
            <AnimatePresence initial={false}>
              {activa && children && (
                <motion.div key="d" className="grid gap-1.5 overflow-hidden" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} transition={{ duration: 0.28 }}>
                  {children}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        )}
      </motion.div>
    </motion.button>
  );
}

/** RCG en dos pantallas: la suma asegurada (con su tasa en la vista técnica) y la opción, con coberturas y condiciones en hojas. */
function CotizacionRcg({ pantalla }: { pantalla: IdPantalla }) {
  const prm = useParametrosStore((s) => s.rcg);
  const rcg = useCotizacionStore((s) => s.rcg);
  const esContrato = useCotizacionStore((s) => s.contrato.esContrato);
  const setRcg = useCotizacionStore((s) => s.setRcg);
  const cot = useCotizacionRcg();
  const [intento, setIntento] = useState(false);
  const [hoja, setHoja] = useState<'coberturas' | 'condiciones' | null>(null);
  const clase = prm.clases[rcg.clase] ?? prm.clases[0];
  const m = (n: number) => `${rcg.moneda} ${importe(n)}`;
  const miles = (n: number) => n.toLocaleString('es-VE');
  const opcionValida = cot.alternativas.some((a) => a.opcion === rcg.opcion);
  const vistaTecnicaRcg = useParametrosStore((x) => x.vistaTecnica);
  const errorSuma = errorSumaRcg(rcg.limite, prm) ?? cot.errores.limite;
  // No se deja escribir una suma mayor a la máxima de Parámetros: se recorta con aviso.
  const cambiarSuma = (valor: string) => {
    const n = Number(valor);
    if (valor.trim() !== '' && Number.isFinite(n) && n > prm.limiteMax) {
      setRcg({ limite: String(prm.limiteMax) });
      toast.warning('Suma ajustada al máximo', `La suma asegurada no puede superar ${miles(prm.limiteMax)}; se dejó en el máximo permitido.`);
      return;
    }
    setRcg({ limite: valor });
  };
  /** Misma validación en las dos pantallas (antes, una sola vez al final del paso). */
  const validar = (): boolean => {
    setIntento(true);
    const e = errorSuma ?? cot.errores.tasa;
    if (e) { toast.error('Revisa la cotización', e); return false; }
    return true;
  };

  if (pantalla === 'suma') {
    return (
      <>
        <div className="gf-suma" {...entra(0)}>
          <div>
            <p className="lm-sub">Suma asegurada · opción I · {clase.etiqueta}</p>
            <Monto className="suma-viva block mt-1.5" moneda={rcg.moneda} decimales={0}
              valor={Math.min(Math.max(Number(rcg.limite) || prm.limiteMin, prm.limiteMin), prm.limiteMax)} />
          </div>
          <div>
            <p className="lm-etiqueta mb-2">Moneda</p>
            <Segmented<MonedaRcg> etiqueta="Moneda" value={rcg.moneda} onChange={(v) => setRcg({ moneda: v })} opciones={MONEDAS_RCG.map((x) => ({ valor: x, etiqueta: x }))} />
          </div>
        </div>
        <div {...entra(1)}><SliderSuma valor={rcg.limite} min={prm.limiteMin} max={prm.limiteMax} onChange={cambiarSuma} formato={miles} /></div>
        <div className="gf-campos" {...entra(2)}>
          <Field label="Suma asegurada deseada" full={MODO_CLIENTE} tip={`Mínimo ${miles(prm.limiteMin)} · máximo permitido ${miles(prm.limiteMax)}. Es la opción I.`}
            hint="Escríbela o usa el deslizador." error={intento || rcg.limite ? errorSuma : undefined}>
            <Input type="number" min={prm.limiteMin} max={prm.limiteMax} step="0.01" value={rcg.limite} onChange={(e) => cambiarSuma(e.target.value)} placeholder="Ej. 50000" />
          </Field>
          {/* Vista cliente: la tasa queda en la media de la clase (se fija al elegirla en Riesgo) y no se muestra. */}
          {!MODO_CLIENTE && (
            <Field label="Tasa básica (%)" hint={`Rango: ${clase.min.toFixed(2)} % – ${clase.max.toFixed(2)} %`} error={cot.errores.tasa}>
              <Input type="number" min={clase.min} max={clase.max} step="0.01" value={rcg.tasa} onChange={(e) => setRcg({ tasa: e.target.value })} />
            </Field>
          )}
        </div>
        <p className="lm-ayuda !mt-0" {...entra(3)}>{descripcionOpcionesRcg(prm)}</p>
        <StepActions continueLabel="Ver opciones" onContinue={validar} />
      </>
    );
  }

  const elegidas = esContrato ? rcg.condiciones.length : 0;
  return (
    <>
      {cot.alternativas.length === 0 ? (
        <Aviso>Ingresa una suma asegurada y una tasa válidas para ver las primas.</Aviso>
      ) : (
        <>
          <div {...entra(0)}>
            <Comparador pesos={cot.alternativas.map((a) => a.opcion === rcg.opcion)}>
              {cot.alternativas.map((a, i) => (
                <TarjetaOpcion key={a.opcion} destacada={cot.alternativas.length === 3 && i === 1} titulo={`Opción ${a.opcion}`} activa={rcg.opcion === a.opcion} onClick={() => setRcg({ opcion: a.opcion })}
                  prima={m(a.prima)} valor={a.prima} moneda={rcg.moneda} etiqueta={a.primaMinimaAplicada ? 'Prima mínima aplicada' : 'Prima neta'}
                  resumen={<p>Suma asegurada <strong className="block tabular-nums">{m(a.limite)}</strong></p>}>
                  <p>{i === 0 ? 'La suma que elegiste' : `Suma × ${prm.factoresOpciones[i] ?? 1}`}{i > 0 && a.limite >= prm.limiteMax ? ' · tope máximo aplicado' : ''}</p>
                  {vistaTecnicaRcg && a.descuentoPct != null && a.tasaInicial != null && a.tasaAplicada != null && (
                    <p>Descuento {porcentaje(a.descuentoPct)}: tasa {porcentaje(a.tasaInicial)} → <strong>{porcentaje(Number(a.tasaAplicada.toFixed(5)))}</strong></p>
                  )}
                </TarjetaOpcion>
              ))}
            </Comparador>
            {cot.alternativas.length < 3 && (
              <p className="lm-ayuda mt-3">
                Solo {cot.alternativas.length === 1 ? 'aparece 1 opción' : `aparecen ${cot.alternativas.length} opciones`}: al multiplicar se llega al máximo permitido ({miles(prm.limiteMax)}) y la opción siguiente repetiría la misma suma.
              </p>
            )}
          </div>
          <div className="gf-fila">
            <VerMas i={1} Icon={ListChecks} onClick={() => setHoja('coberturas')}
              titulo={`${cot.coberturas.length + 1} coberturas incluidas`}
              detalle={['R.C. Predios y Operaciones', ...cot.coberturas.slice(0, 2).map((c) => c.nombre)].join(' · ') + (cot.coberturas.length > 2 ? ` y ${cot.coberturas.length - 2} más` : '')} />
            <VerMas i={2} Icon={Stamp} accion={esContrato ? 'Elegir' : 'Ver'} onClick={() => setHoja('condiciones')}
              titulo="Condiciones especiales"
              detalle={esContrato ? `${elegidas} de ${prm.condicionesOpcionales.length} elegidas · 1 siempre incluida` : '1 siempre incluida · las adicionales, solo con contrato'} />
          </div>
          <div {...entra(3)}><FrecuenciaPagoBloque /></div>
        </>
      )}

      <Hoja ancho="lg" abierta={hoja === 'coberturas'} onCerrar={() => setHoja(null)}
        titulo={`Coberturas ${esContrato ? 'con contrato (7)' : 'sin contrato (13)'}`} descripcion={esContrato ? 'Con contrato adjudicado, todas las coberturas van al 100 % del límite de la opción.' : 'Sublímite del 30 % con tope en las coberturas marcadas.'}>
        <TablaCoberturas cot={cot} elegida={rcg.opcion} />
        <p className="lm-ayuda mt-4"><strong>Deducible:</strong> {cot.deducible}</p>
        {cot.notaIgtf && <p className="lm-ayuda mt-1">La cotización no incluye el 3 % del IGTF; tómelo en cuenta al pagar la prima.</p>}
      </Hoja>

      <Hoja abierta={hoja === 'condiciones'} onCerrar={() => setHoja(null)} titulo="Condiciones especiales"
        descripcion={esContrato ? 'Selecciona las que correspondan al contrato.' : 'Las condiciones adicionales solo se habilitan con contrato.'}
        pie={<Button variant="primary" onClick={() => setHoja(null)}>Listo</Button>}>
        <div className="flex flex-wrap gap-2.5">
          {esContrato && prm.condicionesOpcionales.map((c, i) => {
            const on = rcg.condiciones.includes(i);
            return (
              <motion.button key={c} type="button" className="chip-sel" aria-pressed={on} whileTap={{ scale: 0.97 }}
                onClick={() => setRcg({ condiciones: on ? rcg.condiciones.filter((x) => x !== i) : [...rcg.condiciones, i] })}>
                {on ? <Check size={15} strokeWidth={3} /> : <span className="w-[15px] h-[15px] rounded-full border-[1.5px] border-[#9AA3C7] flex-none mt-0.5" />}<span>{c}</span>
              </motion.button>
            );
          })}
          <span className="chip-sel" data-fija="true"><Lock size={15} className="text-[#2E6DBF]" /><span><strong className="text-[#0F1A5A]">Siempre incluida.</strong> {prm.condicionFija}</span></span>
        </div>
      </Hoja>

      <StepActions continueLabel="Ver resumen" onContinue={() => {
        if (!validar()) return false;
        if (!opcionValida) setRcg({ opcion: 'I' });
        return true;
      }} />
    </>
  );
}


/** Planes de Sis2000 cotizados en línea; en el ramo 28 (RCG) con la prima de tarifa RCG al lado como referencia. */
function CotizacionPlanes() {
  const prm = useParametrosStore((s) => s.rcg);
  const rcg = useCotizacionStore((s) => s.rcg);
  const setRcg = useCotizacionStore((s) => s.setRcg);
  const ramoSel = useCotizacionStore((s) => s.ramoSel);
  const planSel = useCotizacionStore((s) => s.planSel);
  const setPlanSel = useCotizacionStore((s) => s.setPlanSel);
  const { ramos, ramoCotizado, planes, cargando, error, cargar } = usePlanesStore();
  const ramo = ramos.find((r) => r.cramo === ramoSel);
  const esRcg = ramoSel === RAMO_RCG;
  const cot = useCotizacionPlanesRcg(planes[0]?.suma);
  const clase = prm.clases[rcg.clase] ?? prm.clases[0];
  const tasa = Number(rcg.tasa);
  const tarifa = !esRcg || cot.errores.tasa ? [] : primasTarifaRcg(planes, tasa, prm);
  const elegido = planes.find((p) => p.cplan === planSel);
  const sinTarifa = ramo?.planes.filter((p) => !p.cotizable) ?? [];
  const usd = (n: number) => `USD ${importe(n)}`;

  const porCoberturas = esRamoCoberturas(ramoSel);
  const cargarTarifa = usePlanesStore((p) => p.cargarTarifa);
  const cobCot = useCotizacionCoberturas();
  const vistaTecnica = useParametrosStore((s) => s.vistaTecnica);

  useEffect(() => {
    if (ramoSel != null && ramoCotizado !== ramoSel && !cargando) void cargar(ramoSel);
  }, [ramoSel]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (porCoberturas && ramoSel != null && planSel) void cargarTarifa(ramoSel, planSel);
  }, [porCoberturas, ramoSel, planSel]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="space-y-5">
      {esRcg && (
        <SectionCard title="Tasa de la clase" description={`Clase: ${clase.etiqueta} · ${rcg.indole}`} Icon={Calculator}>
          <div className="grid sm:grid-cols-3 gap-x-5 gap-y-5">
            {!MODO_CLIENTE && (
              <Field label="Tasa básica (%)" hint={`Rango: ${clase.min.toFixed(2)} % – ${clase.max.toFixed(2)} %`} error={cot.errores.tasa}>
                <Input type="number" min={clase.min} max={clase.max} step="0.01" value={rcg.tasa} onChange={(e) => setRcg({ tasa: e.target.value })} />
              </Field>
            )}
            <div className="sm:col-span-2 self-end text-[0.78rem] text-slate-500">
              La tasa se aplica a la suma de cada plan con la tarifa del RCG (prima mínima USD {importe(prm.primaMinimaDivisa)} proporcional).
            </div>
          </div>
        </SectionCard>
      )}

      <SectionCard title={`Planes de ${ramo?.xramo ?? 'Sis2000'}`} description={`Ramo ${ramoSel ?? '—'} · suma y prima de cada plan según spCalculoRiesgoGeneral.`} Icon={ShieldCheck}
        statusLabel="Prueba" statusTone="warning">
        {cargando && <CargaCoberturas variante="tarjetas" mensaje="Consultando los planes, sus coberturas y primas…" />}
        {!cargando && planes.length > 0 && (
          <Comparador pesos={planes.map((p) => planSel === p.cplan)}>
            {planes.map((p) => {
              const t = tarifa.find((x) => x.cplan === p.cplan);
              return (
                <TarjetaOpcion key={p.cplan} titulo={p.nombre} activa={planSel === p.cplan} onClick={() => setPlanSel(p.cplan)}
                  prima={usd(p.prima)} valor={p.prima} moneda="USD" etiqueta={porCoberturas ? 'Plan completo · referencia' : 'Prima Sis2000 · se emite'}
                  resumen={<p>Suma asegurada <strong className="block tabular-nums">{usd(p.suma)}</strong></p>}>
                  <p>{p.coberturas.length} {p.coberturas.length === 1 ? 'cobertura' : 'coberturas'} · {p.cplan}</p>
                  {esRcg && <p>Tarifa RCG: <strong>{t ? usd(t.prima) : '—'}</strong>{t?.primaMinimaAplicada ? ' (mínimo)' : ''}</p>}
                </TarjetaOpcion>
              );
            })}
          </Comparador>
        )}
        {error && ramoSel != null && (
          <div className="space-y-3 mt-3">
            <Aviso tono="error">{error}</Aviso>
            <Button variant="secondary" size="sm" onClick={() => void cargar(ramoSel)}><RefreshCw size={13} /> Reintentar</Button>
          </div>
        )}
        {sinTarifa.length > 0 && (
          <p className="text-[0.72rem] text-slate-500 mt-3">
            <strong>Sin tarifa en Sis2000 (no cotizan):</strong> {sinTarifa.map((p) => `${p.xplan} (${p.cplan})`).join(' · ')}.
          </p>
        )}
      </SectionCard>

      {porCoberturas ? (
        elegido && <CoberturasElegibles />
      ) : (
        <Aviso>
          Sis2000 emite con la suma, la prima y las coberturas del plan: el trigger Emision_Riesgos reemplaza lo que se envía.
          {esRcg && ' La prima de tarifa RCG es referencial; para emitir con ella La Mundial tendría que cambiar ese trigger.'}
        </Aviso>
      )}

      {elegido && !porCoberturas && (
        <SectionCard title={`Coberturas de ${elegido.nombre}`} description={`${vistaTecnica ? 'Suma y prima' : 'Suma'} por cobertura en Sis2000 (maplantar).`} Icon={ListChecks}>
          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full text-[0.78rem]">
              <thead className="bg-slate-50 text-slate-600">
                <tr>
                  <th className="text-left font-bold px-3 py-2">Cobertura</th><th className="text-right font-bold px-3 py-2">Suma</th>
                  {vistaTecnica && <th className="text-right font-bold px-3 py-2">Prima</th>}
                </tr>
              </thead>
              <tbody>
                {elegido.coberturas.map((c) => (
                  <tr key={c.nombre} className="border-t border-slate-100">
                    <td className="px-3 py-1.5 text-slate-700">{c.nombre}</td>
                    <td className="px-3 py-1.5 text-right tabular-nums whitespace-nowrap">{importe(c.suma)}</td>
                    {vistaTecnica && <td className="px-3 py-1.5 text-right tabular-nums whitespace-nowrap">{importe(c.prima)}</td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {esRcg && <p className="text-[0.72rem] text-slate-500 mt-3"><strong>Deducible (tarifa RCG):</strong> {cot.deducible}</p>}
        </SectionCard>
      )}

      <StepActions continueLabel="Ver resumen" onContinue={() => {
        if (esRcg && cot.errores.tasa) { toast.error('Revisa la tasa', cot.errores.tasa); return false; }
        if (!elegido) { toast.warning('Elige un plan', planes.length ? 'Selecciona uno de los planes cotizados.' : 'No hay planes cotizados de Sis2000.'); return false; }
        if (porCoberturas) {
          if (!cobCot) { toast.warning('Cargando coberturas', 'Espera el tarificador del plan.'); return false; }
          if (!cobCot.valida) {
            const e = cobCot.cot.generales[0] ?? Object.entries(cobCot.cot.errores).map(([k, v]) => `${cobCot.plan.coberturas.find((c) => c.ccober === k)?.nombre ?? k}: ${v}`)[0];
            toast.error('Revisa las coberturas', e);
            return false;
          }
        }
        return true;
      }} />
    </div>
  );
}

/** Ramos 16 y 38: coberturas del plan con casilla y suma editable; prima = suma × tasa de Sis2000 (matarifa_d). */
function CoberturasElegibles() {
  const setCoberturas = useCotizacionStore((s) => s.setCoberturas);
  const { cargandoTarifa, errorTarifa, tarifa } = usePlanesStore();
  const cargarTarifa = usePlanesStore((p) => p.cargarTarifa);
  const r = useCotizacionCoberturas();
  const vistaTecnica = useParametrosStore((s) => s.vistaTecnica);
  const usd = (n: number) => `USD ${importe(n)}`;

  if (cargandoTarifa) return <CargaCoberturas mensaje="Consultando la tarifa de cada cobertura…" />;
  if (errorTarifa || !r) {
    return (
      <div className="space-y-3">
        <Aviso tono="error">{errorTarifa ?? 'Sin tarifa por cobertura para este plan.'}</Aviso>
        {tarifa && <Button variant="secondary" size="sm" onClick={() => void cargarTarifa(tarifa.cramo, tarifa.cplan)}><RefreshCw size={13} /> Reintentar</Button>}
      </div>
    );
  }
  const { plan, cot, sumas } = r;
  const elegidas = r.elegidas ?? plan.coberturas.map((c) => c.ccober);
  const porCob = new Map(cot.coberturas.map((c) => [c.ccober, c]));
  const alternar = (ccober: string, v: boolean) =>
    setCoberturas({ elegidas: v ? [...elegidas, ccober] : elegidas.filter((x) => x !== ccober) });

  return (
    <SectionCard title="Arma la cobertura" description="Marca las coberturas y ajusta su suma. La prima de cada una es su suma × la tasa de Sis2000." Icon={ListChecks}>
      <div className="overflow-x-auto rounded-xl border border-slate-200">
        <table className="w-full text-[0.78rem]">
          <thead className="bg-slate-50 text-slate-600">
            <tr>
              <th className="text-left font-bold px-3 py-2">Cobertura</th>
              <th className="text-right font-bold px-3 py-2">Suma asegurada</th>
              {vistaTecnica && <th className="text-right font-bold px-3 py-2">Tasa</th>}
              {vistaTecnica && <th className="text-right font-bold px-3 py-2">Prima</th>}
            </tr>
          </thead>
          <tbody>
            {plan.coberturas.map((c) => {
              const marcada = c.obligatoria || elegidas.includes(c.ccober);
              const x = porCob.get(c.ccober);
              const err = marcada ? cot.errores[c.ccober] : undefined;
              const limites = topes(c.msumamin, c.msumamax);
              return (
                <tr key={c.ccober} className={cn('fila-entra border-t border-slate-100 align-top', !marcada && 'text-slate-400')}>
                  <td className="px-3 py-2">
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input type="checkbox" className="w-4 h-4 accent-indigo-600" checked={marcada} disabled={c.obligatoria} onChange={(e) => alternar(c.ccober, e.target.checked)} />
                      <span className={marcada ? 'text-slate-700' : ''}>{c.nombre}{c.obligatoria ? ' · obligatoria' : ''}</span>
                    </label>
                  </td>
                  <td className="px-3 py-2 text-right">
                    <input
                      type="number" min={0} step="0.01" disabled={!marcada}
                      value={sumas[c.ccober] ?? String(c.msumaplan)}
                      onChange={(e) => setCoberturas({ sumas: { ...sumas, [c.ccober]: e.target.value } })}
                      className={cn('w-32 rounded-lg border px-2 py-1 text-right tabular-nums disabled:bg-slate-50', err ? 'border-red-400' : 'border-slate-200')}
                    />
                    {(err || limites) && <p className={cn('text-[0.68rem] mt-0.5', err ? 'text-red-600' : 'text-slate-400')}>{err ?? limites}</p>}
                  </td>
                  {vistaTecnica && <td className="px-3 py-2 text-right tabular-nums whitespace-nowrap">{porcentaje(c.pprima)}</td>}
                  {vistaTecnica && <td className="px-3 py-2 text-right tabular-nums whitespace-nowrap">{marcada && x ? importe(x.prima) : '—'}</td>}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="mt-4">
        <TotalRc total={usd(cot.prima_total)} detalle={`${cot.coberturas.length} coberturas · suma asegurada ${usd(cot.suma_asegurada)}`} />
      </div>
      <p className="text-[0.72rem] text-slate-500 mt-2">
        Sumas por defecto: las del plan ({importe(sumaDe(plan.coberturas[0], {}))} la básica). nest-api recalcula la prima con las tasas de Sis2000 antes de emitir.
      </p>
    </SectionCard>
  );
}

/** Combo del ramo elegido en el paso 1 (riesgos-generales/coberturas). Solo cotiza: no hay ruta de emisión. */
function CotizacionCombo() {
  const cramo = useCotizacionStore((s) => s.ramoCombo);
  const error = usePlanesStore((s) => (cramo == null ? null : s.catalogos[cramo]?.error ?? null));
  const cargarCatalogo = usePlanesStore((s) => s.cargarCatalogo);
  const xramo = useNombreRamo(cramo);
  const r = useCotizacionCombo();
  const [intento, setIntento] = useState(false);

  useEffect(() => {
    if (cramo != null) void cargarCatalogo(cramo);
  }, [cramo]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="space-y-5">
      {cramo == null ? <Aviso tono="error">No hay ramo elegido: vuelve al paso de producto.</Aviso>
        : r ? <>{r.oficial && <DatosTarifaOficial oficial={r.oficial} intento={intento} />}<TablaCombo r={r} intento={intento} /></>
        : error ? (
          <div className="space-y-3">
            <Aviso tono="error">{error}</Aviso>
            <Button variant="secondary" size="sm" onClick={() => void cargarCatalogo(cramo)}><RefreshCw size={13} /> Reintentar</Button>
          </div>
        ) : <CargaCoberturas mensaje={`Consultando las coberturas de ${xramo}…`} />}

      <StepActions continueLabel="Ver resumen" onContinue={() => {
        setIntento(true);
        if (!r) { toast.warning('Sin coberturas cargadas', 'Espera la consulta del ramo o vuelve al paso de producto.'); return false; }
        if (!r.valida) {
          const e = r.cot.generales[0] ?? Object.entries(r.cot.errores).map(([k, v]) => `${r.catalogo.find((c) => c.ccober === k)?.nombre ?? k}: ${v}`)[0];
          toast.error('Revisa el combo', e);
          return false;
        }
        return true;
      }} />
    </div>
  );
}

/** Mismo aspecto que CoberturasElegibles: obligatorias fijas, adicionales con casilla y suma escrita por cobertura. */
/** Sin valores de Técnico en el ramo: constante para que el selector devuelva siempre la misma referencia. */
const SIN_TECNICO: Record<string, PrimaTecnica> = {};

function TablaCombo({ r, intento }: { r: NonNullable<ReturnType<typeof useCotizacionCombo>>; intento: boolean }) {
  const setCombo = useCotizacionStore((s) => s.setCombo);
  const setTecnico = useCotizacionStore((s) => s.setTecnicoCombo);
  // Selector con referencia estable: un {} nuevo en cada render hace que zustand re-renderice sin fin.
  const tecnico = useCotizacionStore((s) => s.tecnicoCombo[r.cramo]) ?? SIN_TECNICO;
  const vistaTecnica = useParametrosStore((s) => s.vistaTecnica);
  const xramo = useNombreRamo(r.cramo);
  const { cramo, catalogo, elegidas, cot, moneda, oficial } = r;
  const m = (n: number) => `${moneda} ${importe(n)}`;
  const porCob = new Map(cot.coberturas.map((c) => [c.ccober, c]));
  const alternar = (ccober: string, v: boolean) =>
    setCombo(cramo, v ? { ...elegidas, [ccober]: '' } : Object.fromEntries(Object.entries(elegidas).filter(([k]) => k !== ccober)));

  if (!catalogo.length) return <Aviso>{xramo} no tiene coberturas con tarifa vigente en Sis2000.</Aviso>;
  // Ramos 27/28/37: tarifa oficial del cotizador (la prima va en la básica). Los demás: tasa de Sis2000 o de Técnico.
  // Cualquier cobertura se puede marcar; sin la tarifa de Técnico se cotiza, pero no se emite.
  const fuente = oficial ? `Tarifa oficial (cotizador ${NOMBRE_COTIZADOR[oficial.cotizador]})` : '';
  const totalSinTarifa = oficial ? 0 : catalogo.filter(sinTarifa).length;
  const incluidasSinTarifa = coberturasSinTarifa(catalogo, cot);
  // Una póliza va en una sola moneda: la de la básica.
  const monedaBase = monedaBaseCombo(catalogo);
  const incluidasOtraMoneda = coberturasOtraMoneda(catalogo, cot);
  // Sin tarifa oficial, la tasa se puede crear aquí para esta cotización (se emite con ella).
  const verTasa = vistaTecnica || !oficial;
  return (
    <SectionCard title={`Arma el combo · ${xramo}`} Icon={ListChecks} statusLabel={`Ramo ${cramo}`}
      description={oficial
        ? `Marca las coberturas y escribe su suma. La prima sale de la tarifa oficial del cotizador ${NOMBRE_COTIZADOR[oficial.cotizador]} y va en la cobertura básica; las demás van incluidas con prima 0.`
        : vistaTecnica
        ? 'Marca las coberturas y escribe su suma. La prima de cada una es su suma × la tasa cargada por Técnico en el Tarificador, o su prima fija; si aún no la tiene, puedes escribir aquí la tasa o la prima como respaldo.'
        : 'Marca las coberturas y escribe su suma asegurada. Se muestra solo la prima total del combo.'}>
      <div className="overflow-x-auto rounded-xl border border-slate-200">
        <table className="w-full text-[0.78rem]">
          <thead className="bg-slate-50 text-slate-600">
            <tr>
              <th className="text-left font-bold px-3 py-2">Cobertura</th>
              <th className="text-right font-bold px-3 py-2">Suma asegurada</th>
              {verTasa && <th className="text-right font-bold px-3 py-2">Tasa %</th>}
              {vistaTecnica && <th className="text-right font-bold px-3 py-2">Prima</th>}
            </tr>
          </thead>
          <tbody>
            {catalogo.map((c) => {
              const marcada = c.obligatoria || elegidas[c.ccober] !== undefined;
              const esBasicaOficial = !!oficial && c.ccober === oficial.basica;
              const activa = marcada || esBasicaOficial;
              const valor = elegidas[c.ccober] ?? '';
              const x = porCob.get(c.ccober);
              // El error se ve al escribir la suma o al intentar continuar; antes, solo los topes.
              const err = activa && (intento || valor !== '') ? cot.errores[c.ccober] : undefined;
              // Con tarifa oficial no aplican los topes de Sis2000 (manda el motor del cotizador).
              const limites = oficial ? '' : topes(c.msumamin, c.msumamax);
              const sinTar = !oficial && sinTarifa(c);
              // Solo la básica y las obligatorias no se desmarcan; cualquier otra se puede marcar, con o sin tarifa.
              // Otra moneda que la básica: no se puede marcar (sí desmarcar si ya estaba elegida).
              const otraMon = monedaCobertura(c) !== monedaBase;
              const bloqueada = c.obligatoria || esBasicaOficial || (otraMon && !marcada);
              const tec = tecnico[c.ccober] ?? {};
              return (
                <tr key={c.ccober} className={cn('fila-entra border-t border-slate-100 align-top', !activa && 'text-slate-400', esBasicaOficial && 'bg-indigo-50/50')}>
                  <td className="px-3 py-2">
                    <label className={cn('flex items-center gap-2 flex-wrap', bloqueada ? 'cursor-default' : 'cursor-pointer')}
                      title={sinTar ? 'Sin tarifa todavía: Técnico la carga en el «Tarificador (Configuración de tarifas)» y se aplica sola. Se puede cotizar; para emitir hace falta la tarifa.' : undefined}>
                      <input type="checkbox" className="w-4 h-4 accent-indigo-600" checked={activa} disabled={bloqueada} onChange={(e) => alternar(c.ccober, e.target.checked)} />
                      <span className={activa ? 'text-slate-700' : ''}>{c.nombre}{esBasicaOficial ? ' · básica' : c.obligatoria ? ' · obligatoria' : ''}</span>
                      {esBasicaOficial && (
                        <span className="shrink-0 rounded-full border border-indigo-200 bg-indigo-100 px-1.5 py-px text-[0.62rem] font-bold uppercase tracking-wide text-indigo-700">{fuente}</span>
                      )}
                      {oficial && !esBasicaOficial && marcada && <span className="shrink-0 text-[0.68rem] text-slate-400">Incluida · prima en la básica</span>}
                      {otraMon && (
                        <span className="shrink-0 rounded-full border border-rose-200 bg-rose-50 px-1.5 py-px text-[0.62rem] font-bold uppercase tracking-wide text-rose-700" title={`Cobertura en ${monedaCobertura(c)}: la póliza va en ${monedaBase}, la moneda de la básica.`}>
                          En {monedaCobertura(c)} · otra moneda
                        </span>
                      )}
                      {sinTar && (
                        <span className="shrink-0 rounded-full border border-slate-200 bg-slate-100 px-1.5 py-px text-[0.62rem] font-bold uppercase tracking-wide text-slate-600">
                          Tarifa de Técnico
                        </span>
                      )}
                    </label>
                  </td>
                  <td className="px-3 py-2 text-right">
                    <input
                      type="number" min={0} step="0.01" disabled={!activa} value={valor} placeholder={activa ? 'Suma' : ''}
                      onChange={(e) => setCombo(cramo, { ...elegidas, [c.ccober]: e.target.value })}
                      className={cn('w-32 rounded-lg border px-2 py-1 text-right tabular-nums disabled:bg-slate-50', err ? 'border-red-400' : 'border-slate-200')}
                    />
                    {(err || limites) && <p className={cn('text-[0.68rem] mt-0.5', err ? 'text-red-600' : 'text-slate-400')}>{err ?? limites}</p>}
                  </td>
                  {verTasa && (sinTar && marcada ? (
                    <td className="px-3 py-2 text-right">
                      <input type="number" min={0} step="0.0001" value={tec.tasa ?? ''} placeholder="Tasa %" disabled={!!tec.prima?.trim()}
                        onChange={(e) => setTecnico(cramo, c.ccober, { tasa: e.target.value })} title="Tasa de Técnico (%): prima = suma × tasa / 100"
                        className="w-20 rounded-lg border border-amber-300 px-2 py-1 text-right tabular-nums disabled:bg-slate-50" />
                    </td>
                  ) : <td className="px-3 py-2 text-right tabular-nums whitespace-nowrap">{oficial
                    ? (esBasicaOficial && oficial.tasa != null ? porcentaje(Number(oficial.tasa.toFixed(5))) : '—')
                    : c.pprima > 0 ? porcentaje(c.pprima) : c.mprima > 0 ? 'Prima fija' : '—'}</td>)}
                  {vistaTecnica && (sinTar && marcada ? (
                    <td className="px-3 py-2 text-right">
                      <input type="number" min={0} step="0.01" value={tec.prima ?? ''} placeholder={x && x.prima > 0 ? importe(x.prima) : 'Prima'}
                        onChange={(e) => setTecnico(cramo, c.ccober, { prima: e.target.value })} title="Prima de Técnico: si la escribes, manda sobre la tasa"
                        className="w-24 rounded-lg border border-amber-300 px-2 py-1 text-right tabular-nums" />
                    </td>
                  ) : <td className="px-3 py-2 text-right tabular-nums whitespace-nowrap">{activa && x ? importe(x.prima) : '—'}</td>)}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {/* Los errores de los datos de tarifa oficial se ven en su tarjeta; aquí, los demás al intentar continuar. */}
      {intento && cot.generales.filter((g) => !oficial?.errores.includes(g)).map((g) => <div key={g} className="mt-3"><Aviso tono="error">{g}</Aviso></div>)}
      {incluidasOtraMoneda.length > 0 && (
        <div className="mt-3">
          <Aviso tono="error">
            La póliza va en {monedaBase} (la moneda de la básica). Desmarca las coberturas en otra moneda: {incluidasOtraMoneda.join(', ')}.
          </Aviso>
        </div>
      )}
      {incluidasSinTarifa.length > 0 && (
        <p className="mt-3 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3 text-[0.78rem] text-slate-600">
          Sin tasa en Sis2000: <strong>{incluidasSinTarifa.join(', ')}</strong>. Escribe la <strong>tasa %</strong> en la columna «Tasa %» de cada una
          (prima = suma × tasa / 100) y se emite con esa tasa. También puede cargarla Técnico en el «Tarificador» para que quede fija.
        </p>
      )}
      {totalSinTarifa > 0 && incluidasSinTarifa.length === 0 && (
        <p className="mt-3 text-[0.72rem] text-slate-500">
          {totalSinTarifa === 1 ? 'Una cobertura' : `${totalSinTarifa} coberturas`} de {xramo} todavía no {totalSinTarifa === 1 ? 'tiene' : 'tienen'} tarifa (marcadas «Tarifa de Técnico»): se pueden marcar y cotizar; para emitir, Técnico la carga en el «Tarificador (Configuración de tarifas)».
        </p>
      )}
      <div className="mt-4">
        <TotalRc total={m(cot.prima_total)} detalle={`${cot.coberturas.length} ${cot.coberturas.length === 1 ? 'cobertura' : 'coberturas'} · suma asegurada ${m(cot.suma_asegurada)}`} />
      </div>
      <p className="text-[0.72rem] text-slate-500 mt-2">
        {oficial ? (
          <>
            Prima: <strong>{fuente}</strong>{oficial.opcion ? ` · opción ${oficial.opcion}` : ''}{oficial.minimaAplicada ? ' · prima mínima aplicada' : ''}.
            {vistaTecnica && oficial.tasa != null && <> Tasa {porcentaje(Number(oficial.tasa.toFixed(5)))}{oficial.clase ? ` · clase ${oficial.clase}` : ''}.</>}
            {' '}Ninguna adicional puede superar la suma de la cobertura básica.
          </>
        ) : (
          <>Las obligatorias van siempre.{catalogo.some((c) => c.ccober === '1') && ' Ninguna adicional puede superar la suma de la cobertura básica.'} Tarifas vigentes de Sis2000.</>
        )}
      </p>
    </SectionCard>
  );
}

/**
 * Ramos 27/28/37: datos mínimos del cotizador de Google para calcular la prima del combo. Son los mismos campos y el
 * mismo store que las opciones RCG y RCP/RCE (si ya se llenaron allí, aparecen llenos).
 */
function DatosTarifaOficial({ oficial, intento }: { oficial: TarifaOficial; intento: boolean }) {
  const prmRcg = useParametrosStore((s) => s.rcg);
  const rcg = useCotizacionStore((s) => s.rcg);
  const setRcg = useCotizacionStore((s) => s.setRcg);
  const esContrato = useCotizacionStore((s) => s.contrato.esContrato);
  const setContrato = useCotizacionStore((s) => s.setContrato);
  const rc = useCotizacionStore((s) => s.rc);
  const setRcProducto = useCotizacionStore((s) => s.setRcProducto);
  const k: K = oficial.cotizador === 'rce' ? 'e' : 'p';
  const nombre = NOMBRE_COTIZADOR[oficial.cotizador];
  const errores = intento ? oficial.errores : [];

  if (oficial.cotizador === 'rcg') {
    const clase = prmRcg.clases[rcg.clase] ?? prmRcg.clases[0];
    const esIndole = (e: string) => /índole/i.test(e);
    const esTasa = (e: string) => e.startsWith('Rango');
    return (
      <SectionCard title={`Datos de tarifa · cotizador ${nombre}`} Icon={Calculator}
        description="Con estos datos se aplica la tarifa oficial del RCG. El límite es la suma que escribas en la cobertura básica (opción I).">
        <div className="grid sm:grid-cols-2 gap-x-5 gap-y-5">
          <CamposClaseRcg errorIndole={errores.find(esIndole)} />
          {!MODO_CLIENTE && (
            <Field label="Tasa básica (%)" hint={`Rango: ${clase.min.toFixed(2)} % – ${clase.max.toFixed(2)} %`} error={oficial.errores.find(esTasa)}>
              <Input type="number" min={clase.min} max={clase.max} step="0.01" value={rcg.tasa} onChange={(e) => setRcg({ tasa: e.target.value })} />
            </Field>
          )}
          <Field label="Moneda" hint="Define la cobertura básica de Sis2000 que lleva la prima.">
            <Select value={rcg.moneda} onChange={(e) => setRcg({ moneda: e.target.value as MonedaRcg })}>
              {MONEDAS_RCG.map((x) => <option key={x} value={x}>{x}</option>)}
            </Select>
          </Field>
        </div>
        <div className="mt-3">
          <Casilla checked={esContrato} onChange={(v) => setContrato({ esContrato: v })} detalle="Los datos del contrato se piden en el paso del tomador.">Con contrato</Casilla>
        </div>
        {errores.filter((e) => !esIndole(e) && !esTasa(e)).map((e) => <div key={e} className="mt-3"><Aviso tono="error">{e}</Aviso></div>)}
      </SectionCard>
    );
  }

  const x = rc[k];
  return (
    <SectionCard title={`Datos de tarifa · cotizador ${nombre}`} Icon={Calculator}
      description={`Con estos datos se aplica la tarifa oficial de ${NOMBRES[k]}. La prima no depende de la suma que escribas en la básica.`}>
      <div className="grid sm:grid-cols-2 gap-x-5 gap-y-5">
        <CamposClaseRc intento={intento} conActividad={k === 'e'} conIndole={false} />
        <CamposNominaRc />
        {!MODO_CLIENTE && (
          <Field label="Tasa básica (%)" hint="Se propone la tasa media del rango al elegir la clase o la actividad.">
            <Input type="number" step="any" value={x.tasa} onChange={(e) => setRcProducto(k, { tasa: e.target.value })} />
          </Field>
        )}
        {rc.moneda !== 'VES' && (
          <Field label="Opción">
            <Select value={x.opcion} onChange={(e) => setRcProducto(k, { opcion: e.target.value as IdOpcion })}>
              {OPCIONES.map((o) => <option key={o} value={o}>Opción {o}</option>)}
            </Select>
          </Field>
        )}
      </div>
      {errores.map((e) => <div key={e} className="mt-3"><Aviso tono="error">{e}</Aviso></div>)}
    </SectionCard>
  );
}

/**
 * Coberturas del RCG en acordeón por grupo, con el monto de cada opción (la elegida resaltada). Los grupos salen de los
 * mismos montos calculados: la básica (su suma es el límite de la opción), las que van a suma completa y las que llevan
 * sublímite. No cambia ningún valor: solo cómo se agrupan en pantalla.
 */
export function TablaCoberturas({ cot, elegida }: { cot: ReturnType<typeof useCotizacionRcg>; elegida?: string }) {
  const alts = cot.alternativas;
  const completa = (c: { montos: number[] }) => c.montos.every((x, i) => x === alts[i]?.limite);
  const grupos = [
    { id: 'basica', titulo: 'Cobertura básica', nota: 'Su suma es el límite de cada opción', Icon: Shield, filas: [{ nombre: 'R.C. Predios y Operaciones', montos: alts.map((a) => a.limite) }] },
    { id: 'completa', titulo: 'Coberturas a suma completa', nota: 'Hasta el límite de la opción', Icon: Layers, filas: cot.coberturas.filter(completa) },
    { id: 'sublimite', titulo: 'Coberturas con sublímite', nota: 'Una parte del límite, con tope', Icon: Scale, filas: cot.coberturas.filter((c) => !completa(c)) },
  ].filter((g) => g.filas.length > 0);
  return (
    <Accordion.Root type="multiple" defaultValue={grupos.map((g) => g.id)}>
      {grupos.map((g) => (
        <Accordion.Item key={g.id} value={g.id} className="ac__it">
          <Accordion.Header>
            <Accordion.Trigger className="ac__btn">
              <span className="lm-icono !w-9 !h-9 !rounded-[10px]"><g.Icon size={17} /></span>
              <span className="flex-1 min-w-0">
                <span className="block font-semibold text-[#0F1A5A] leading-snug">{g.titulo} <span className="font-normal text-slate-500">· {g.filas.length}</span></span>
                <span className="block text-[0.82rem] text-slate-500">{g.nota}</span>
              </span>
              <ChevronDown size={18} className="ac__flecha" />
            </Accordion.Trigger>
          </Accordion.Header>
          <Accordion.Content className="ac__cont">
            <div className="ac__in overflow-x-auto">
              <table className="cb">
                <thead>
                  <tr>
                    <th scope="col">Cobertura</th>
                    {alts.map((a) => <th key={a.opcion} scope="col" data-sel={a.opcion === elegida}>Opción {a.opcion}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {g.filas.map((c) => (
                    <tr key={c.nombre}>
                      <td>{c.nombre}</td>
                      {c.montos.map((x, i) => <td key={i} data-sel={alts[i]?.opcion === elegida}>{importe(x)}</td>)}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Accordion.Content>
        </Accordion.Item>
      ))}
    </Accordion.Root>
  );
}

/** Coberturas adicionales por empleado (USD/EUR) con los montos de los parámetros. */
function adicionales(k: K, p: ParametrosRc): { nombre: string; porEmpleado: string }[] {
  const por = (f: (i: number) => number) => 'Por empleado: ' + ['I', 'II', 'III'].map((id, i) => `${id} ${importe(f(i))}`).join(' · ');
  return k === 'p'
    ? [
        { nombre: 'Gastos por asistencia médica, quirúrgica y farmacéutica', porEmpleado: por((i) => p.opcionesRcp[i]?.medica ?? 0) },
        { nombre: 'Hernia', porEmpleado: por((i) => p.opcionesRcp[i]?.hernia ?? 0) },
      ]
    : [
        { nombre: 'Negligencia del Empleador', porEmpleado: por((i) => p.opcionesRce[i]?.negligencia ?? 0) },
        { nombre: 'Asistencia Legal y Defensa Penal', porEmpleado: por((i) => p.opcionesRce[i]?.defensa ?? 0) },
        { nombre: 'Gastos Médicos', porEmpleado: por((i) => p.opcionesRce[i]?.medica ?? 0) },
      ];
}

/** RCP/RCE no tienen suma mínima en Parámetros: el slider arranca en 1.000 (o un décimo del tope si es menor). */
const minSumaRc = (max: number) => Math.min(1000, max / 10);

/**
 * RCP/RCE por pantallas: la suma por trabajador (USD/EUR) y una pantalla por producto cotizado (tasa y ajuste en la
 * vista técnica, coberturas adicionales en una hoja y el comparador de opciones). La última valida, como antes, todo.
 */
function CotizacionRc({ pantalla }: { pantalla: IdPantalla }) {
  const prmRc = useParametrosStore((s) => s.rc);
  const vistaTecnica = useParametrosStore((s) => s.vistaTecnica);
  const rc = useCotizacionStore((s) => s.rc);
  // Vigencia del contrato adjudicado menor a un año: la póliza sale con ella y el pago es en una sola cuota.
  const mesesContrato = useCotizacionStore((s) => mesesDeVigencia(s.contrato));
  const setRcProducto = useCotizacionStore((s) => s.setRcProducto);
  const cot = useCotizacionRc();
  const [intento, setIntento] = useState(false);
  const [adicionalesAbierta, setAdicionalesAbierta] = useState(false);
  const ves = rc.moneda === 'VES';
  const m = (n: number) => `${cot.simbolo} ${importe(n)}`;
  const sinErrores = cot.errores.length === 0;
  const setRc = useCotizacionStore((s) => s.setRc);
  const maxSuma = sumaDeseadaMaxima(prmRc);
  const errorSuma = !ves && rc.sumaDeseada.trim() !== '' ? validarSumaDeseada(numeroONulo(rc.sumaDeseada), prmRc) : null;
  // No se deja escribir una suma mayor a la máxima de Parámetros: se recorta con aviso.
  const cambiarSuma = (valor: string) => {
    const n = Number(valor);
    if (valor.trim() !== '' && Number.isFinite(n) && n > maxSuma) {
      setRc({ sumaDeseada: String(maxSuma) });
      toast.warning('Suma ajustada al máximo', `La suma por trabajador no puede superar ${importe(maxSuma)}; se dejó en el máximo permitido.`);
      return;
    }
    setRc({ sumaDeseada: valor });
  };
  const [f1 = 1, f2 = 2, f3 = 3] = prmRc.factoresSumaDeseada;

  if (pantalla === 'suma-rc') {
    return (
      <>
        <div className="gf-campos" {...entra(0)}>
          <Field label="Suma por trabajador" full error={errorSuma ?? undefined}
            hint={`Máximo permitido ${importe(maxSuma)} (tope individual de la opción I en Parámetros).`}>
            <Input type="number" min={0} max={maxSuma} step="0.01" value={rc.sumaDeseada} placeholder="Según nómina"
              onChange={(e) => cambiarSuma(e.target.value)} />
            <SliderSuma valor={rc.sumaDeseada} min={minSumaRc(maxSuma)} max={maxSuma} onChange={cambiarSuma} formato={importe} />
          </Field>
        </div>
        <p className="lm-ayuda" {...entra(1)}>
          La prima no cambia: depende de la nómina y la tasa. Opción I = la suma elegida{f1 !== 1 ? ` × ${f1}` : ''} · II = suma × {f2} · III = suma × {f3}, cada una con su tope individual
          ({prmRc.opcionesRcp.map((o) => importe(o.topeIndividual)).join(' / ')}). Dos o más / evento = suma × {prmRc.multiplicadorColectivo} con su tope colectivo.
          La opción que no supere a la anterior no se muestra.
        </p>
        <StepActions continueLabel="Ver opciones" />
      </>
    );
  }

  const k: K = pantalla === 'empresarial' ? 'e' : 'p';
  const r = cot.resultados.find((x) => x.k === k);
  const ultima = cot.resultados[cot.resultados.length - 1]?.k === k || !r;
  const x = rc[k];
  const marcadas = ves ? x.opcionalesVes.filter((o) => o.seleccionada).length : x.adicionales.filter(Boolean).length;
  const disponibles = ves ? opcionalesDe(k, prmRc).length : adicionales(k, prmRc).length;
  const coberturasRc = (
    <VerMas i={3} Icon={ListChecks} accion="Elegir" onClick={() => setAdicionalesAbierta(true)}
      titulo="Coberturas" detalle={`Básicas incluidas · ${marcadas} de ${disponibles} adicionales`} />
  );

  return (
    <>
      {!r ? <Aviso tono="error">{cot.errores[0] ?? 'Completa los datos del riesgo para ver las opciones.'}</Aviso> : (
        <>
          <p className="lm-ayuda !mt-0" {...entra(0)}>
            {r.riesgo ? <>{r.k === 'p' ? 'Clase' : 'Actividad'}: <strong className="text-[#0F1A5A]">{r.riesgo[0]}</strong>{MODO_CLIENTE ? '' : ` · rango ${porcentaje(r.riesgo[1])} – ${porcentaje(r.riesgo[2])}`}</> : 'Clasificación pendiente'}
            {ves && ' · En bolívares el límite es el legal (salarios anuales × trabajadores) y la prima es un % de ese límite; no se elige una suma libre.'}
          </p>

          {/* Vista cliente: sin tasa ni ajuste (el descuento requiere validación técnica). */}
          {!MODO_CLIENTE && (
            <div className="gf-campos gf-campos--3" {...entra(1)}>
              <Field label="Tasa básica (%)">
                <Input type="number" step="any" value={x.tasa} onChange={(e) => setRcProducto(r.k, { tasa: e.target.value })} />
              </Field>
              <Field label="Ajuste (−/+) %" tip="Ajuste: descuento (−) o recargo (+) %. Relativo, máximo ±10 %. El descuento requiere validación técnica.">
                <Input type="number" min={-10} max={10} step="0.01" value={x.ajuste} onChange={(e) => setRcProducto(r.k, { ajuste: e.target.value })} aria-label="Ajuste: descuento (−) o recargo (+) %" />
              </Field>
              {coberturasRc}
            </div>
          )}

          <div {...entra(2)}>
            {r.opciones ? (
              <Comparador pesos={r.opciones.map((o) => x.opcion === o.id)}>
                {r.opciones.map((o, oi) => (
                  <TarjetaOpcion key={o.id} destacada={r.opciones!.length === 3 && oi === 1} titulo={`Opción ${o.id}`} activa={x.opcion === o.id}
                    onClick={() => setRcProducto(r.k, { opcion: o.id as IdOpcion })}
                    prima={sinErrores ? m(o.prima) : '—'} valor={sinErrores ? o.prima : undefined} moneda={cot.simbolo} etiqueta={o.ajusteMinimo > 0 ? 'Prima mínima aplicada' : 'Prima neta'}
                    resumen={<p>Por trabajador <strong className="block tabular-nums">{importe(o.limites[0])}</strong></p>}>
                    <p>Dos o más / evento: <strong>{importe(o.limites[1])}</strong></p>
                    {vistaTecnica && o.primaOpcionales > 0 && <p>Adicionales: {importe(o.primaOpcionales)}</p>}
                    {vistaTecnica && o.descuentoPct != null && o.tasaInicial != null && o.tasaAplicada != null && (
                      <p>Descuento {porcentaje(o.descuentoPct)}: tasa {porcentaje(o.tasaInicial)} → {porcentaje(Number(o.tasaAplicada.toFixed(5)))}</p>
                    )}
                  </TarjetaOpcion>
                ))}
              </Comparador>
            ) : (
              <div className="rounded-2xl border border-[#E3E6F0] bg-[#F1F3FA] p-4 grid sm:grid-cols-4 gap-3 text-[0.78rem]">
                <div><p className="text-slate-500">Por trabajador</p><p className="font-bold tabular-nums">{m(r.limites[0])}</p></div>
                <div><p className="text-slate-500">Dos o más</p><p className="font-bold tabular-nums">{m(r.limites[1])}</p></div>
                <div><p className="text-slate-500">Evento / año</p><p className="font-bold tabular-nums">{m(r.limites[2])}</p></div>
                <div><p className="text-slate-500">Prima</p><p className="font-display text-lg font-bold text-[#0F1A5A] tabular-nums">{sinErrores ? m(r.prima) : '—'}</p></div>
                {r.nota && <p className="sm:col-span-4 text-slate-500">{r.nota}</p>}
              </div>
            )}
          </div>

          {MODO_CLIENTE && (
            <div className="gf-fila">
              {coberturasRc}
              {/* Total: el chip de prima lo muestra siempre; aquí, con qué opción de cada producto. */}
              <div className="vm vm--total" {...entra(4)}>
                <span className="min-w-0 flex-1">
                  <span className="vm__tit">Prima total</span>
                  <span className="vm__det">{cot.resultados.map((y) => `${y.k === 'p' ? 'Patronal' : 'Empresarial'}${y.opcion ? ` · Opción ${y.opcion}` : ''}`).join('  +  ')}</span>
                </span>
                <b className="tabular-nums"><CifraAnimada texto={sinErrores ? m(cot.total) : '—'} /></b>
              </div>
            </div>
          )}

          {/* La frecuencia es de toda la cotización (una o las dos pólizas): se elige en la última pantalla del paso. */}
          {ultima && <div {...entra(5)}><FrecuenciaPagoBloque meses={mesesContrato} /></div>}

          <Hoja abierta={adicionalesAbierta} onCerrar={() => setAdicionalesAbierta(false)} titulo={`Coberturas adicionales · ${NOMBRES[r.k]}`}
            descripcion="Las básicas van siempre; marca las adicionales que quieras incluir: la prima se recalcula al instante."
            pie={<Button variant="primary" onClick={() => setAdicionalesAbierta(false)}>Listo</Button>}>
            <p className="lm-ayuda !mt-0 mb-4"><strong>Coberturas básicas:</strong> {[...COBERTURAS_BASICAS, r.k === 'p' ? 'Gastos de entierro' : 'Secuelas o deformidades permanentes'].join(' · ')}.</p>
            <p className="lm-sub mb-2">Coberturas adicionales</p>
            <div className="grid gap-2">
              {!ves
                ? adicionales(r.k, prmRc).map((a, i) => (
                    <Casilla key={a.nombre} checked={x.adicionales[i]} detalle={a.porEmpleado}
                      onChange={(v) => setRcProducto(r.k, { adicionales: x.adicionales.map((y, j) => (j === i ? v : y)) })}>{a.nombre}</Casilla>
                  ))
                : opcionalesDe(r.k, prmRc).map((o, i, lista) => {
                    const vacio = (rg: typeof o) => ({ seleccionada: false, tasa: String(rg[1]), limite: /m[eé]dic/i.test(rg[0]) ? '1000' : '650', grupo: '2000' });
                    const op = x.opcionalesVes[i] ?? vacio(o);
                    const cambiar = (c: Partial<typeof op>) => setRcProducto(r.k, {
                      opcionalesVes: lista.map((oo, j) => (j === i ? { ...op, ...c } : x.opcionalesVes[j] ?? vacio(oo))),
                    });
                    const restringida = /Negligencia|Defensa Penal/i.test(o[0]);
                    const medica = /m[eé]dic/i.test(o[0]);
                    return (
                      <div key={o[0]} className="space-y-2">
                        <Casilla checked={op.seleccionada} onChange={(v) => cambiar({ seleccionada: v })} detalle={MODO_CLIENTE ? undefined : `Tasa ${o[1]} % – ${o[2]} %`}>{o[0]}</Casilla>
                        {op.seleccionada && (
                          <div className="grid grid-cols-2 gap-2 pl-2">
                            {!MODO_CLIENTE && (
                              <Field label="Tasa (%)">
                                <Input type="number" step="any" value={r.k === 'e' ? String(o[1]) : op.tasa} readOnly={r.k === 'e'} onChange={(e) => cambiar({ tasa: e.target.value })} />
                              </Field>
                            )}
                            {!restringida && (medica ? (
                              <Field label="Límite por trabajador">
                                <Select value={op.limite} onChange={(e) => cambiar({ limite: e.target.value })}>
                                  <option value="1000">1.000</option><option value="1500">1.500</option><option value="2000">2.000</option><option value="tech">Mayor a 2.000 · Área técnica</option>
                                </Select>
                              </Field>
                            ) : (
                              <Field label="Límite por trabajador">
                                <Input type="number" value={op.limite} onChange={(e) => cambiar({ limite: e.target.value })} />
                              </Field>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
            </div>
          </Hoja>
        </>
      )}

      {/* Avisos y errores: en la última pantalla del paso. */}
      {ultima && cot.avisos.map((a) => <Aviso key={a}>{a}</Aviso>)}
      {ultima && intento && cot.erroresPorPaso.cotizacion.map((a) => <Aviso key={a} tono="error">{a}</Aviso>)}

      <StepActions continueLabel={ultima ? 'Ver resumen' : 'Continuar'} onContinue={() => {
        if (!ultima) return true;
        setIntento(true);
        if (cot.errores.length) { toast.error('Revisa la cotización', cot.errores[0]); return false; }
        return true;
      }} />
    </>
  );
}


export function TotalRc({ total, detalle }: { total: string; detalle: string }) {
  return (
    <div className="lm-prima-viva flex items-center justify-between gap-4 flex-wrap">
      <div>
        <p className="text-[0.72rem] font-bold uppercase tracking-[0.16em] text-[#BFC9F2]">Prima total</p>
        <p className="text-[0.88rem] text-[#D5DBF5] mt-1">{detalle}</p>
      </div>
      <p className="font-display text-[2rem] font-bold tabular-nums"><CifraAnimada texto={total} /></p>
    </div>
  );
}
