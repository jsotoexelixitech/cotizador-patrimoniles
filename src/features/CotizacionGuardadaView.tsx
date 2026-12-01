import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft, ChevronDown, Copy, CreditCard, Download, ExternalLink, FileCheck2, FileText, ListChecks, Loader2, MailCheck, Pencil, RefreshCw, Search, ShieldCheck, User,
} from 'lucide-react';
import * as Accordion from '@radix-ui/react-accordion';
import { motion } from 'motion/react';
import { Casilla } from '../components/ui/Casilla';
import { ChipEstado } from '../components/ui/ChipEstado';
import { LineaTiempo, type Hito } from '../components/ui/LineaTiempo';
import { Monto } from '../components/ui/Monto';
import { Requisitos, type Requisito } from '../components/ui/Requisitos';
import { Comparador, TarjetaOpcion } from './CotizacionStep';
import { TraerPorCodigo } from './ProductoStep';
import {
  crearCheckout, emitirComoPendiente, ErrorCotizacion, esCodigoOficial, reintentarCotizacion, textoEmitidaPor, traerCotizacion, type Checkout, type CotizacionGuardada, type PolizaDeCotizacion,
} from '../api/cotizaciones';
import { Aviso } from '../components/ui/Aviso';
import { BannerExito } from '../components/ui/BannerExito';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Field, Input } from '../components/ui/FormField';
import { SectionCard } from '../components/ui/SectionCard';
import { MODO_CLIENTE } from '../config/modoCliente';
import { EnviarPolizaCorreo } from './EmisionStep';
import { nombrePoliza, polizasDe, polizasDeOpcion, todasCobradas } from '../cotizaciones/polizas';
import { estadoParaReabrir, huellaCotizacion, type AlternativaGuardada, type DatosCotizacion, type Opcion } from '../cotizaciones/snapshot';
import { MAX_ADJUNTO_BYTES, aBase64 } from '../correo/correoCotizacion';
import { cn } from '../lib/utils';
import { documentosRcg, urlDocumento, type DocumentoRcg } from '../pdf/condicionadosRcg';
import { useCotizacionGuardadaStore } from '../store/cotizacionGuardadaStore';
import { useCotizacionStore } from '../store/cotizacionStore';
import { useParametrosStore } from '../store/parametrosStore';
import { usePlanesStore } from '../store/planesStore';
import { toast } from '../store/toastStore';
import { useWizardStore } from '../store/wizardStore';
import { importe, porcentaje } from '../tarifas/comun';
import { solicitudesDeCotizacion } from '../solicitudes/desdeEmision';
import type { DatosSolicitud } from '../solicitudes/solicitudes';
import { SolicitudesParaFirmar } from './SolicitudesFirma';
import { RepresentanteLegalBloque } from './RepresentanteLegalBloque';
import { esJuridico, faltantesRepresentante, REPRESENTANTE_VACIO, type RepresentanteLegal } from '../solicitudes/representante';
import { CargaMarca } from '../components/carga/CargaMarca';

const fecha = (v: string) => new Date(v).toLocaleDateString('es-VE', { day: '2-digit', month: 'short', year: 'numeric' });

export const ETIQUETA_ESTADO: Record<string, string> = {
  cotizada: 'Cotizada', pendiente_pago: 'Pendiente de pago', pagada: 'Pagada', emitida: 'Emitida', vencida: 'Vencida',
};

/** Estado que se muestra: una cotización sin pagar con los 15 días cumplidos se ve como vencida. */
export const estadoVisible = (c: Pick<CotizacionGuardada, 'estado' | 'vencida'>) => (c.vencida ? 'vencida' : c.estado);

/** A dónde vuelve el cliente después de pagar: esta misma página (Nexus le agrega ?cotizacion=CÓDIGO). */
function urlDeRetorno(): string {
  const u = new URL(window.location.href);
  const cliente = u.searchParams.get('vista') === 'cliente';
  u.search = '';
  u.hash = '';
  if (cliente) u.searchParams.set('vista', 'cliente');
  return u.toString();
}

/**
 * PDF «Condicionado y anexos» que viaja con el checkout: Nexus lo guarda y lo adjunta al correo de la póliza cuando la
 * emite (el navegador puede estar cerrado). null si no hay anexos (RCP/RCE), si falla o si pasa del tope: el pago
 * sigue y el correo saldrá solo con la póliza.
 */
async function anexosParaCheckout(codigo: string, docs: DocumentoRcg[], tomador: { nombre: string; rif: string }) {
  if (!docs.length) return null;
  try {
    const { cargarCondicionados } = await import('../pdf/condicionadosRcg');
    const { cargarLogoRcg, generarPdfAnexosPoliza } = await import('../pdf/cotizacionRcgPdf');
    const [condicionados, logo] = await Promise.all([cargarCondicionados(docs), cargarLogoRcg()]);
    const pdf = await generarPdfAnexosPoliza({ cotizacion: codigo, asegurado: tomador.nombre, rif: tomador.rif, fecha: new Date() }, condicionados, logo);
    return pdf.length > 0 && pdf.length <= MAX_ADJUNTO_BYTES ? { nombre: `Condicionado_y_anexos_${codigo}.pdf`, base64: aBase64(pdf) } : null;
  } catch {
    return null;
  }
}

/** Pantalla para escribir el código de cotización. */
function BuscarCodigo() {
  const reset = useWizardStore((w) => w.reset);
  return (
    <div className="space-y-5 max-w-[720px]">
      <SectionCard title="Trae tu cotización" description="Escribe el código que recibiste al cotizar (también está en el PDF y en el correo)." Icon={Search}>
        <TraerPorCodigo boton="Buscar" />
        <p className="lm-ayuda mt-3">Las cotizaciones se pueden traer y pagar durante 15 días continuos.</p>
      </SectionCard>
      {MODO_CLIENTE && <Button variant="ghost" size="lg" onClick={reset}><ArrowLeft size={15} /> Volver al inicio</Button>}
    </div>
  );
}

export function CotizacionGuardadaView() {
  const codigo = useWizardStore((w) => w.codigoConsulta);
  return codigo ? <Cotizacion key={codigo} codigo={codigo} /> : <BuscarCodigo />;
}

function Dato({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="lm-dato">
      <p className="lm-dato__t">{label}</p>
      <p className="lm-dato__v">{children || '—'}</p>
    </div>
  );
}

/** Cada cuánto se consulta el estado mientras se paga o se emite, y hasta cuándo. */
const ESPERA_MS = 5000;

/**
 * Solicitud de seguro de cada póliza emitida (formato aprobado del ramo) con los datos de la emisión. La fecha es la del
 * pago o, emitida por el canal sin pago, la de hoy. Un snapshot viejo o incompleto no rompe la pantalla: sin solicitud.
 */
function solicitudesEmitidas(d: DatosCotizacion, cot: CotizacionGuardada, polizas: PolizaDeCotizacion[], representante?: RepresentanteLegal): DatosSolicitud[] {
  const pagada = cot.pago?.fecha ? new Date(cot.pago.fecha) : null;
  try {
    return solicitudesDeCotizacion({
      datos: d, codigo: cot.codigo, opcion: cot.opcion ?? d.opcionElegida, polizas, representante,
      fecha: pagada && !Number.isNaN(pagada.getTime()) ? pagada : new Date(),
    });
  } catch {
    return [];
  }
}
const MAX_CONSULTAS = 120;

function Cotizacion({ codigo }: { codigo: string }) {
  const admin = !MODO_CLIENTE;
  const abrirConsulta = useWizardStore((w) => w.abrirConsulta);
  const abrirEnPaso = useWizardStore((w) => w.abrirEnPaso);
  const setVista = useWizardStore((w) => w.setVista);
  const reset = useWizardStore((w) => w.reset);
  const vistaTecnica = useParametrosStore((p) => p.vistaTecnica);
  const [cot, setCot] = useState<CotizacionGuardada | null>(null);
  const [error, setError] = useState<{ mensaje: string; status: number } | null>(null);
  const [opcion, setOpcion] = useState<Opcion | null>(null);
  const [acepta, setAcepta] = useState(false);
  // El representante legal (tomador J/G) se manda a Nexus con el pago; no se guarda en el navegador. Si la cotización ya lo trae, se precarga.
  const [representante, setRepresentante] = useState<RepresentanteLegal>(REPRESENTANTE_VACIO);
  const traido = cot?.datos?.tomador;
  useEffect(() => {
    if (traido?.representanteNombre) setRepresentante((r) => (r.nombre ? r : { nombre: traido.representanteNombre ?? '', cedula: traido.representanteCedula ?? '' }));
  }, [traido?.representanteNombre, traido?.representanteCedula]);
  const [ocupado, setOcupado] = useState(false);
  const [emitiendo, setEmitiendo] = useState(false);
  const [errorPago, setErrorPago] = useState<string | null>(null);
  const [checkout, setCheckout] = useState<Checkout | null>(null);
  const consultas = useRef(0);

  const cargar = async (silencioso = false) => {
    try {
      const c = await traerCotizacion(codigo, admin);
      setCot(c);
      setError(null);
      setOpcion((o) => o ?? c.opcion ?? c.datos?.opcionElegida ?? c.datos?.alternativas[0]?.opcion ?? null);
    } catch (e) {
      if (!silencioso) setError({ mensaje: e instanceof Error ? e.message : String(e), status: e instanceof ErrorCotizacion ? e.status : 0 });
    }
  };
  useEffect(() => { void cargar(); }, [codigo]); // eslint-disable-line react-hooks/exhaustive-deps

  // Si en esta pantalla se vio la cotización antes de emitirse, al quedar emitida se sigue consultando hasta que Nexus
  // diga si envió el correo de la póliza (lo manda el servidor justo después de emitir).
  const vioSinEmitir = useRef(false);
  if (cot && cot.estado !== 'emitida') vioSinEmitir.current = true;
  const esperaCorreo = !!cot && cot.estado === 'emitida' && (!!cot.pago?.referencia || !!cot.canal) && !cot.correoPoliza && vioSinEmitir.current;

  // Mientras el pago está en curso o la póliza se está emitiendo, se consulta el estado: la emisión ocurre en Nexus.
  const enEspera = !!cot && !cot.vencida && !cot.error && (cot.estado === 'pendiente_pago' || cot.estado === 'pagada' || esperaCorreo);
  useEffect(() => {
    if (!enEspera) return;
    const t = setInterval(() => { if (consultas.current++ < MAX_CONSULTAS) void cargar(true); }, ESPERA_MS);
    return () => clearInterval(t);
  }, [enEspera]); // eslint-disable-line react-hooks/exhaustive-deps

  const volver = () => (admin ? setVista('cotizaciones') : reset());

  if (error) {
    return (
      <div className="space-y-5">
        <Aviso tono="error">{error.mensaje}</Aviso>
        <div className="flex flex-wrap gap-3">
          <Button variant="secondary" size="lg" onClick={() => abrirConsulta('')}><Search size={15} /> Probar con otro código</Button>
          {error.status !== 404 && error.status !== 410 && <Button variant="ghost" size="lg" onClick={() => void cargar()}><RefreshCw size={15} /> Reintentar</Button>}
          {MODO_CLIENTE && <Button variant="primary" size="lg" onClick={() => { reset(); setVista('cotizador'); }}>Hacer una cotización nueva</Button>}
        </div>
      </div>
    );
  }
  if (!cot || !cot.datos) return <CargaMarca mensaje={`Buscando la cotización ${codigo}…`} />;

  const d: DatosCotizacion = cot.datos;
  const m = (n: number) => `${d.moneda} ${importe(n)}`;
  const visible = estadoVisible(cot);
  const abierta = !cot.vencida && (cot.estado === 'cotizada' || cot.estado === 'pendiente_pago');
  const elegida = d.alternativas.find((a) => a.opcion === (abierta ? opcion : cot.opcion ?? opcion)) ?? null;
  const pagable = (o: Opcion | null) => !!o && !!d.emisiones?.[o];
  const indice = elegida ? d.alternativas.indexOf(elegida) : 0;
  const docs = d.producto === 'rcg' ? documentosRcg(d.coberturas.map((x) => x.nombre), d.moneda) : [];

  // Tomador persona jurídica (J/G): para pagar o emitir se exige el representante legal (no se pide al cotizar).
  const pideRepresentante = esJuridico(d.tomador.tipoDoc);
  const faltaRepresentante = faltantesRepresentante(d.tomador.tipoDoc, representante);

  const pagar = async () => {
    if (!elegida || faltaRepresentante.length) return;
    setOcupado(true);
    setErrorPago(null);
    try {
      const anexos = await anexosParaCheckout(cot.codigo, docs, { nombre: d.tomador.nombre, rif: d.tomador.rif });
      const c = await crearCheckout(cot.codigo, elegida.opcion, urlDeRetorno(), anexos, pideRepresentante ? representante : null);
      if (MODO_CLIENTE) { window.location.assign(c.checkoutUrl); return; }
      setCheckout(c);
      consultas.current = 0;
      await cargar(true);
    } catch (e) {
      setErrorPago(e instanceof Error ? e.message : String(e));
    } finally {
      setOcupado(false);
    }
  };

  /**
   * Canal (solo admin): Nexus emite sin pago la(s) póliza(s) de la opción; el recibo queda pendiente de cobro. El
   * cliente nunca llega aquí: el botón no se pinta en su vista, el proxy bloquea la ruta y Nexus exige el origen admin.
   */
  const emitirPendiente = async () => {
    if (!admin || !elegida || faltaRepresentante.length) return;
    const cuantas = aPagar.length > 1 ? `las ${aPagar.length} pólizas` : 'la póliza';
    if (!window.confirm(`Se emitirá sin pago ${cuantas} de la opción ${elegida.opcion} (${m(elegida.prima)}); el recibo queda pendiente de cobro. ¿Emitir como pendiente?`)) return;
    setOcupado(true);
    setEmitiendo(true);
    setErrorPago(null);
    try {
      const anexos = await anexosParaCheckout(cot.codigo, docs, { nombre: d.tomador.nombre, rif: d.tomador.rif });
      const c = await emitirComoPendiente(cot.codigo, elegida.opcion, anexos, pideRepresentante ? representante : null);
      setCheckout(null);
      consultas.current = 0;
      setCot(c);
      toast.success(aPagar.length > 1 ? 'Pólizas emitidas como pendientes' : 'Póliza emitida como pendiente', cot.codigo);
    } catch (e) {
      setErrorPago(e instanceof Error ? e.message : String(e));
      // Si la emisión quedó a medias (RCP + RCE) o siguió en Nexus, la cotización lo dice.
      await cargar(true);
    } finally {
      setOcupado(false);
      setEmitiendo(false);
    }
  };

  const reintentar = async () => {
    setOcupado(true);
    try {
      const c = await reintentarCotizacion(cot.codigo);
      setCot(c);
      if (c.correoPoliza?.error) toast.error('El correo de la póliza no salió', c.correoPoliza.error);
      else toast.success('Reintento hecho', cot.codigo);
    } catch (e) {
      toast.error('No se pudo reintentar', e instanceof Error ? e.message : String(e));
      await cargar(true);
    } finally {
      setOcupado(false);
    }
  };

  /** Admin: carga la cotización en el asistente. Vigente y sin cambios conserva su código; si se modifica, nace otra. */
  const reabrir = () => {
    const estado = estadoParaReabrir(d);
    if (!estado) { toast.error('No se puede reabrir', 'La cotización no trae el estado del cotizador.'); return; }
    useCotizacionStore.setState(estado);
    usePlanesStore.getState().reset();
    const prm = useParametrosStore.getState();
    useCotizacionGuardadaStore.setState(abierta
      ? { huella: huellaCotizacion(estado, { rcg: prm.rcg, rc: prm.rc }), codigo: cot.codigo, expiraEn: cot.expiraEn, guardando: false, error: null }
      : { huella: null, codigo: null, expiraEn: null, guardando: false, error: null });
    abrirEnPaso(4);
    window.scrollTo({ top: 0 });
  };

  const urlPago = checkout?.checkoutUrl ?? cot.pago?.checkoutUrl;
  // RCP + RCE son dos pólizas con un solo pago: todo lo de la póliza se muestra por cada una.
  const polizas = polizasDe(cot.poliza);
  const varias = polizas.length > 1;
  const solicitudes = cot.estado === 'emitida' ? solicitudesEmitidas(d, cot, polizas, representante) : [];
  const cobrado = todasCobradas(polizas);
  const correoEnviado = !!cot.correoPoliza?.enviadoEn;
  const aPagar = polizasDeOpcion(d, elegida?.opcion ?? null);
  const verPoliza = (p: PolizaDeCotizacion) => (p.urlpoliza
    ? <a className="lm-enlace" href={p.urlpoliza} target="_blank" rel="noreferrer">Ver póliza <ExternalLink size={14} /></a> : '—');
  const cobroDe = (p: PolizaDeCotizacion) => (
    <>
      {p.cobro?.ok
        ? `Pago registrado${cot.pago?.referencia ? ` con la referencia ${cot.pago.referencia}` : ''}: el recibo quedó cobrado.`
        : p.cobro?.pendiente ? (admin ? 'Emitida por el canal: recibo pendiente de cobro en Sis2000.' : 'Emitida por tu asesor de seguros: recibo pendiente de cobro.')
          : admin ? `La póliza se emitió pero el cobro del recibo falló: ${p.cobro?.error ?? 'sin detalle'}.` : 'Tu pago está recibido; estamos terminando de registrar el recibo.'}
      {admin && p.cobro?.ingresoCaja && <> <a className="text-[#2E6DBF] font-semibold" href={p.cobro.ingresoCaja} target="_blank" rel="noreferrer">Ingreso de caja</a></>}
    </>
  );

  // Línea de tiempo del trámite (solo presentación: se deriva del mismo estado de la cotización).
  const emitida = cot.estado === 'emitida';
  const porCanal = !!cot.canal && !cot.pago?.referencia;
  const hitos: Hito[] = [
    { titulo: 'Cotizada', Icon: FileText, estado: 'hecho' },
    {
      titulo: porCanal ? 'Cobro del recibo' : 'Pago', Icon: CreditCard,
      estado: cot.estado === 'pagada' || (emitida && !!cot.pago?.referencia) || cobrado ? 'hecho' : porCanal && emitida ? 'alerta' : cot.estado === 'pendiente_pago' ? 'actual' : 'pendiente',
    },
    { titulo: 'Emisión', Icon: FileCheck2, estado: emitida ? 'hecho' : cot.estado === 'pagada' || (abierta && !!cot.canal) ? (cot.error ? 'alerta' : 'actual') : 'pendiente' },
    { titulo: 'Póliza enviada', Icon: MailCheck, estado: correoEnviado ? 'hecho' : esperaCorreo ? 'actual' : emitida && cot.correoPoliza?.error ? 'alerta' : 'pendiente' },
  ];
  const puedePagar = pagable(elegida?.opcion ?? null);
  const requisitos: Requisito[] = [
    { ok: puedePagar, texto: elegida ? `Opción ${elegida.opcion} elegida` : 'Elige una opción' },
    ...(pideRepresentante ? [{ ok: faltaRepresentante.length === 0, texto: 'Representante legal: nombre y cédula' }] : []),
    { ok: acepta, texto: 'Términos y Condiciones aceptados' },
  ];

  return (
    <div className="space-y-6">
      <div className="tk">
        <div className="tk__izq">
          <div className="flex flex-wrap items-center gap-3"><p className="lm-sobre">Cotización</p><ChipEstado estado={visible} /></div>
          <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="tk__cod">{cot.codigo}</span>
            <button type="button" className="lm-enlace text-[0.88rem]" onClick={() => { void navigator.clipboard.writeText(cot.codigo).then(() => toast.success('Código copiado', cot.codigo)); }}><Copy size={15} /> Copiar</button>
          </p>
          <p className="lm-ayuda mt-1.5">{d.nombreProducto} · {cot.vencida ? 'venció el' : 'válida hasta el'} {fecha(cot.expiraEn)}</p>
        </div>
        <div className="tk__der md:!min-w-[430px]"><LineaTiempo hitos={hitos} /></div>
      </div>

      {emitida && polizas.length > 0 && (
        <BannerExito
          titulo={admin ? (varias ? 'Pólizas emitidas' : 'Póliza emitida') : (varias ? '¡Listo! Tus pólizas fueron emitidas' : '¡Listo! Tu póliza fue emitida')}
          detalle={`${d.nombreProducto} · cotización ${cot.codigo}`}
          polizas={polizas.map((p) => ({ etiqueta: varias ? nombrePoliza(p, 'Póliza') : 'N.º de póliza', numero: p.cnpoliza }))}
          acciones={polizas.some((p) => p.urlpoliza) ? polizas.filter((p) => p.urlpoliza).map((p, i) => (
            <a key={p.cnpoliza} className={`lm-btn ${i === 0 ? 'lm-btn--primary' : 'lm-btn--secondary'}`} href={p.urlpoliza} target="_blank" rel="noreferrer">
              <Download size={16} /> {varias ? `Ver ${nombrePoliza(p, 'póliza')}` : 'Ver y descargar la póliza'}
            </a>
          )) : undefined}
          pasos={[
            { titulo: admin ? 'Póliza al tomador' : 'Revisa tu correo', texto: correoEnviado ? `Enviada a ${cot.correoPoliza?.a ?? d.tomador.correo}.` : admin ? 'Envíala por correo desde esta pantalla.' : `Te llegará a ${d.tomador.correo}.` },
            ...(solicitudes.length ? [{ titulo: 'Solicitud de Seguro', texto: 'Descárgala llena: solo falta la firma y la huella del tomador.' }] : []),
            ...(docs.length ? [{ titulo: 'Condicionado y anexos', texto: 'Forman parte de la póliza; se descargan más abajo.' }] : []),
          ]} />
      )}

      <div className="ck">
        <div className="space-y-5 min-w-0">
          {cot.vencida && <Aviso>Esta cotización venció el {fecha(cot.expiraEn)}: ya no se puede pagar. {admin ? 'Puedes reabrirla para cotizar de nuevo.' : 'Haz una cotización nueva.'}</Aviso>}
          {d.mesaTecnica && <Aviso><strong>Sujeta a aprobación de la mesa técnica.</strong> Tu asesor de seguros te confirmará la cotización.</Aviso>}

          <SectionCard title={abierta ? 'Elige tu opción' : 'Opciones cotizadas'} Icon={ShieldCheck}
            description={abierta && d.alternativas.length > 1 ? 'Las opciones cubren lo mismo; cambia la suma asegurada y la prima anual.' : undefined}>
            <Comparador pesos={d.alternativas.map((a) => elegida?.opcion === a.opcion)}>
              {d.alternativas.map((a) => (
                <TarjetaOpcion key={a.opcion} titulo={`Opción ${a.opcion}`} activa={elegida?.opcion === a.opcion} disabled={!abierta}
                  onClick={() => { setOpcion(a.opcion); setCheckout(null); }}
                  prima={m(a.prima)} valor={a.prima} moneda={d.moneda} etiqueta="Prima anual"
                  resumen={<p>Suma asegurada <strong className="block tabular-nums">{m(a.limite)}</strong></p>}>
                  {a.detalle && a.detalle.length > 1 && a.detalle.map((x) => <p key={x.nombre}>{x.nombre}: <strong>{m(x.prima)}</strong></p>)}
                  {/* Tasas y descuento: solo perfiles técnicos; el cliente ve la prima final. */}
                  {admin && vistaTecnica && a.descuentoPct != null && a.tasaInicial != null && a.tasaAplicada != null && (
                    <p>Descuento {porcentaje(a.descuentoPct)}: tasa {porcentaje(a.tasaInicial)} → {porcentaje(Number(a.tasaAplicada.toFixed(5)))}</p>
                  )}
                </TarjetaOpcion>
              ))}
            </Comparador>
            {d.coberturas.length > 0 && elegida && (
              <Accordion.Root type="single" collapsible defaultValue="cob" className="mt-5">
                <Accordion.Item value="cob" className="ac__it">
                  <Accordion.Header>
                    <Accordion.Trigger className="ac__btn">
                      <span className="lm-icono !w-9 !h-9 !rounded-[10px]"><ListChecks size={17} /></span>
                      <span className="flex-1 min-w-0">
                        <span className="block font-semibold text-[#0F1A5A] leading-snug">Coberturas de la opción {elegida.opcion} <span className="font-normal text-slate-500">· {d.coberturas.length + (d.producto === 'rcg' ? 1 : 0)}</span></span>
                        <span className="block text-[0.82rem] text-slate-500">Suma asegurada por cobertura</span>
                      </span>
                      <ChevronDown size={18} className="ac__flecha" />
                    </Accordion.Trigger>
                  </Accordion.Header>
                  <Accordion.Content className="ac__cont">
                    <table className="cb">
                      <thead><tr><th scope="col">Cobertura</th><th scope="col" data-sel="true">Opción {elegida.opcion}</th></tr></thead>
                      <tbody>
                        {/* RCG: la cobertura básica es obligatoria; su suma es el límite de la opción (va en la emisión como cobertura 1). */}
                        {d.producto === 'rcg' && <tr><td><strong className="text-[#0F1A5A]">Cobertura básica: R.C. Predios y Operaciones</strong></td><td data-sel="true">{importe(elegida.limite)}</td></tr>}
                        {d.coberturas.map((x) => <tr key={x.nombre}><td>{x.nombre}</td><td data-sel="true">{importe(x.montos[indice] ?? 0)}</td></tr>)}
                      </tbody>
                    </table>
                  </Accordion.Content>
                </Accordion.Item>
              </Accordion.Root>
            )}
            {d.deducible && <p className="lm-ayuda mt-4"><strong>Deducible:</strong> {d.deducible}</p>}
            {d.condiciones.length > 0 && <ul className="list-disc pl-5 mt-2 space-y-0.5 lm-ayuda">{d.condiciones.map((x) => <li key={x}>{x}</li>)}</ul>}
          </SectionCard>

          <SectionCard title="Datos de la cotización" Icon={User}>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-5 gap-y-5">
              <Dato label="Tomador / asegurado">{d.tomador.nombre}</Dato>
              <Dato label="RIF / cédula">{d.tomador.rif}</Dato>
              <Dato label="Correo">{d.tomador.correo}</Dato>
              <Dato label="Actividad">{[d.riesgo.indole, d.riesgo.actividad].filter(Boolean).join(' · ')}</Dato>
              <Dato label="Ubicación del riesgo">{d.tomador.ubicacion}</Dato>
              <Dato label={cot.vencida ? 'Venció el' : 'Válida hasta'}>{fecha(cot.expiraEn)}</Dato>
              {d.riesgo.contrato && <Dato label="Contrato">{d.riesgo.contrato}</Dato>}
              {admin && <Dato label="Creada">{fecha(cot.creadaEn)} · {cot.origen === 'cliente' ? 'por el cliente' : 'por el canal'}</Dato>}
              {admin && textoEmitidaPor(cot.emitidaPor) && <Dato label={visible === 'emitida' ? 'Emitida por' : 'Cotizada por'}>{textoEmitidaPor(cot.emitidaPor)}</Dato>}
            </div>
          </SectionCard>

          {/* Emisión del canal sin pago en curso o a medias (RCP + RCE): ya no se paga en línea; se completa sin cobrar. */}
          {abierta && cot.canal && (
            <SectionCard title="Emisión por el canal" Icon={FileCheck2} statusLabel={cot.error ? 'Sin completar' : 'Emitiendo'} statusTone="warning">
              {!admin
                ? <p className="text-[0.95rem] text-[#3A3F58]">Tu asesor de seguros está emitiendo tu póliza.</p>
                : cot.error
                  ? <Aviso>La emisión sin pago de la opción {cot.canal.opcion} no se completó{errorPago ? `: ${errorPago}` : '. Revisa el log de nexus-api y reintenta.'}</Aviso>
                  : <CargaMarca compacto mensaje={`Emitiendo sin pago la opción ${cot.canal.opcion}…`} />}
              {admin && polizas.length > 0 && (
                <ul className="mt-3 space-y-1 text-[0.9rem] text-[#3A3F58]">
                  {polizas.map((p) => (
                    <li key={p.cnpoliza} className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      <FileCheck2 size={15} className="text-[#0B7A4E]" /> <span>{nombrePoliza(p)}: póliza <strong>{p.cnpoliza}</strong> emitida, recibo pendiente de cobro.</span> {verPoliza(p)}
                    </li>
                  ))}
                  {aPagar.filter((x) => !polizas.some((p) => p.cramo === x.cramo)).map((x) => <li key={x.cramo} className="text-amber-700">{x.nombre}: falta por emitir.</li>)}
                </ul>
              )}
              {admin && cot.error && (
                <div className="mt-3">
                  <Button variant="secondary" size="sm" disabled={ocupado} onClick={() => void reintentar()}>
                    {ocupado ? <Loader2 size={13} className="animate-spin" /> : <RefreshCw size={13} />} {polizas.length ? 'Reintentar la póliza que falta (sin cobrar)' : 'Reintentar la emisión (sin cobrar)'}
                  </Button>
                </div>
              )}
            </SectionCard>
          )}

          {cot.estado === 'pagada' && (
            <SectionCard title="Pago recibido" Icon={CreditCard} statusLabel="Pagada" statusTone="success">
              {cot.error
                ? <Aviso>{admin ? 'El pago está confirmado pero la emisión falló: revisa el log de nexus-api y reintenta.' : cot.error}</Aviso>
                : <CargaMarca compacto mensaje={`Recibimos tu pago${cot.pago?.referencia ? ` (referencia ${cot.pago.referencia})` : ''}. Estamos emitiendo ${aPagar.length > 1 ? 'las pólizas' : 'la póliza'}…`} />}
              {/* Emisión a medias (RCP + RCE): lo que ya salió queda guardado y el reintento emite solo lo que falta. */}
              {polizas.length > 0 && (
                <ul className="mt-3 space-y-1 text-[0.9rem] text-[#3A3F58]">
                  {polizas.map((p) => (
                    <li key={p.cnpoliza} className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      <FileCheck2 size={15} className="text-[#0B7A4E]" /> <span>{nombrePoliza(p)}: póliza <strong>{p.cnpoliza}</strong> emitida{p.cobro?.ok ? ' y cobrada' : ''}.</span> {verPoliza(p)}
                    </li>
                  ))}
                  {aPagar.filter((x) => !polizas.some((p) => p.cramo === x.cramo)).map((x) => <li key={x.cramo} className="text-amber-700">{x.nombre}: falta por emitir.</li>)}
                </ul>
              )}
              {admin && cot.error && <div className="mt-3"><Button variant="secondary" size="sm" disabled={ocupado} onClick={() => void reintentar()}><RefreshCw size={13} /> {polizas.length ? 'Reintentar la póliza que falta' : 'Reintentar la emisión'}</Button></div>}
            </SectionCard>
          )}

          {emitida && polizas.length > 0 && (
            <>
              <SectionCard title={varias ? 'Pólizas emitidas' : 'Póliza emitida'} Icon={FileCheck2} statusLabel={cobrado ? 'Pagada' : 'Recibo pendiente'} statusTone={cobrado ? 'success' : 'warning'}>
                {varias ? (
                  <div className="space-y-3">
                    {polizas.map((p) => (
                      <div key={p.cnpoliza} className="rounded-xl border border-[#E3E6F0] p-4">
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-x-5 gap-y-4">
                          <Dato label={nombrePoliza(p, 'Póliza')}>{p.cnpoliza}</Dato>
                          <Dato label="Prima">{p.prima ? m(p.prima) : ''}</Dato>
                          <Dato label="N.º de recibo">{p.cnrecibo}</Dato>
                          <Dato label="Documento">{verPoliza(p)}</Dato>
                        </div>
                        <p className="lm-ayuda mt-2">{cobroDe(p)}</p>
                      </div>
                    ))}
                    {elegida && <p className="text-[0.95rem] text-[#3A3F58]">Opción <strong>{elegida.opcion}</strong> · {polizas.length} pólizas · total <strong>{m(elegida.prima)}</strong>{cot.pago?.referencia ? ', con un solo pago' : ''}.</p>}
                  </div>
                ) : (
                  <>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-x-5 gap-y-4">
                      <Dato label="N.º de póliza">{polizas[0].cnpoliza}</Dato>
                      <Dato label="Opción">{elegida ? `${elegida.opcion} · ${m(elegida.prima)}` : cot.opcion}</Dato>
                      <Dato label="N.º de recibo">{polizas[0].cnrecibo}</Dato>
                      <Dato label="Documento">{verPoliza(polizas[0])}</Dato>
                    </div>
                    <p className="lm-ayuda mt-3">{cobroDe(polizas[0])}</p>
                  </>
                )}
                {correoEnviado && (
                  <p className="mt-3 flex items-center gap-1.5 text-[0.9rem] font-semibold text-[#0A6040]">
                    <MailCheck size={16} /> {admin ? (varias ? 'Pólizas enviadas a' : 'Póliza enviada a') : (varias ? 'Te enviamos las pólizas a' : 'Te enviamos la póliza a')} {cot.correoPoliza?.a ?? d.tomador.correo}{docs.length ? ', con el condicionado y los anexos' : ''}.
                  </p>
                )}
                {!correoEnviado && esperaCorreo && (
                  <div className="mt-3"><CargaMarca compacto mensaje={`Enviando ${varias ? 'las pólizas' : 'la póliza'} a ${d.tomador.correo}…`} /></div>
                )}
                {admin && !correoEnviado && cot.correoPoliza?.error && (
                  <div className="mt-3"><Aviso tono="error">El correo automático de la póliza no salió: {cot.correoPoliza.error}</Aviso></div>
                )}
                {/* Emitida por el canal sin pago: el recibo se cobra en caja; aquí solo se reenvía el correo si no salió. */}
                {admin && cot.canal && !cot.pago?.referencia && !correoEnviado && !!cot.correoPoliza?.error && (
                  <div className="mt-3">
                    <Button variant="secondary" size="sm" disabled={ocupado} onClick={() => void reintentar()}>
                      {ocupado ? <Loader2 size={13} className="animate-spin" /> : <RefreshCw size={13} />} Reenviar el correo de la póliza
                    </Button>
                  </div>
                )}
                {admin && cot.pago?.referencia && (!cobrado || !correoEnviado) && (
                  <div className="mt-3">
                    <Button variant="secondary" size="sm" disabled={ocupado} onClick={() => void reintentar()}>
                      {ocupado ? <Loader2 size={13} className="animate-spin" /> : <RefreshCw size={13} />}
                      {!cobrado ? (varias ? 'Reintentar el cobro de los recibos pendientes' : 'Reintentar el cobro del recibo') : 'Reenviar el correo de la póliza'}
                    </Button>
                  </div>
                )}
              </SectionCard>
              <SolicitudesParaFirmar solicitudes={solicitudes} />
              {docs.length > 0 && (
                <SectionCard title="Condicionados y anexos de la póliza" Icon={FileText} statusLabel={`${docs.length} documentos`} statusTone="success">
                  <ul className="divide-y divide-[#EEF0F6]">
                    {docs.map((x, i) => (
                      <li key={x.id} className="flex items-center justify-between gap-3 py-2 text-[0.9rem] text-[#3A3F58]">
                        <span>{i + 1}. {x.titulo}</span>
                        <a href={urlDocumento(x)} download={x.archivo} className="lm-enlace shrink-0 text-[0.88rem]"><Download size={14} /> Descargar</a>
                      </li>
                    ))}
                  </ul>
                </SectionCard>
              )}
              {/* Envío manual: uno por póliza (el correo automático de Nexus lleva todas juntas). */}
              {polizas.map((p) => (
                <EnviarPolizaCorreo key={p.cnpoliza}
                  emision={{ cnpoliza: p.cnpoliza, cnrecibo: p.cnrecibo, urlpoliza: p.urlpoliza }}
                  prima={varias ? (p.prima ? m(p.prima) : undefined) : elegida ? m(elegida.prima) : undefined} docs={docs}
                  producto={varias ? nombrePoliza(p, d.nombreProducto) : d.nombreProducto}
                  tomador={{ correo: d.tomador.correo, nombre: d.tomador.nombre, rif: d.tomador.rif }}
                  urlRecibo={p.cobro?.ok ? p.cobro.ingresoCaja : null}
                  solicitud={solicitudes.find((x) => x.cnpoliza === p.cnpoliza) ?? null} />
              ))}
            </>
          )}
        </div>

        {/* Panel de pago (checkout): total, requisitos y acciones. Cerrada la cotización, queda como resumen. */}
        <aside className="ck__lado" aria-label={abierta && !cot.canal ? (admin ? 'Mandar a pagar' : 'Pagar y emitir la póliza') : 'Resumen'}>
          <div className="rc">
            <div className="rc__cab">
              <p className="rc__sobre">{abierta && !cot.canal ? (admin ? 'Mandar a pagar' : 'Total a pagar') : 'Prima anual'}</p>
              <p className="rc__prima">{elegida ? <Monto valor={elegida.prima} moneda={d.moneda} /> : '—'}</p>
              <p className="rc__det">{elegida ? `Opción ${elegida.opcion} · suma ${m(elegida.limite)}` : 'Elige una opción'}</p>
            </div>
            <div className="rc__corte" aria-hidden="true" />
            <div className="rc__cuerpo space-y-4">
              {!(abierta && !cot.canal) ? (
                <dl>
                  <div className="rc__fila"><dt>Estado</dt><dd>{ETIQUETA_ESTADO[visible]}</dd></div>
                  {cot.pago?.referencia && <div className="rc__fila"><dt>Referencia</dt><dd className="tabular-nums">{cot.pago.referencia}</dd></div>}
                  {polizas.map((p) => <div key={p.cnpoliza} className="rc__fila"><dt>{nombrePoliza(p, 'Póliza')}</dt><dd className="tabular-nums">{p.cnpoliza}</dd></div>)}
                </dl>
              ) : !puedePagar ? (
                <Aviso>
                  {elegida ? `La opción ${elegida.opcion} no está disponible para pago en línea. ` : ''}
                  {admin ? d.sinPagoEnLinea.join(' ') : 'Tu asesor de seguros te ayudará a emitirla.'}
                </Aviso>
              ) : (
                <>
                  <p className="text-[0.9rem] text-slate-500">
                    {admin
                      ? 'Genera el enlace del módulo de Pagos. Con el pago confirmado la póliza se emite sola, como pagada.'
                      : 'Pagas en línea y, con el pago confirmado, tu póliza se emite de inmediato.'}
                    {d.notaIgtf && ' El pago es en bolívares a la tasa oficial del BCV del día.'}
                  </p>
                  {aPagar.length > 1 && (
                    <div className="rounded-xl border border-[#E3E6F0] bg-[#F1F3FA] p-3.5 text-[0.9rem] text-[#3A3F58]">
                      <p className="font-semibold text-[#0B1235]">Son {aPagar.length} pólizas con un solo pago</p>
                      <ul className="mt-1.5 space-y-0.5">
                        {aPagar.map((p) => (
                          <li key={p.cramo} className="flex justify-between gap-4"><span>{p.nombre}</span><span className="tabular-nums">{m(p.prima)}</span></li>
                        ))}
                        <li className="flex justify-between gap-4 border-t border-[#CDD2E4] pt-1 font-bold"><span>Total a pagar</span><span className="tabular-nums">{m(elegida!.prima)}</span></li>
                      </ul>
                      <p className="lm-ayuda mt-1.5">Con el pago confirmado se emiten las {aPagar.length} pólizas y te llegan juntas en un solo correo.</p>
                    </div>
                  )}
                  {pideRepresentante && <RepresentanteLegalBloque valor={representante} onChange={setRepresentante} disabled={ocupado} />}
                  <Casilla checked={acepta} onChange={setAcepta}>
                    {admin ? 'El tomador aprobó esta opción, declara que la información es veraz y acepta los Términos y Condiciones.'
                      : 'Apruebo esta opción, declaro que la información es veraz y acepto los Términos y Condiciones.'}
                  </Casilla>
                  <Requisitos titulo={admin ? 'Para mandar a pagar o emitir' : 'Para pagar'} items={requisitos} />
                  {errorPago && <Aviso tono="error">{errorPago}</Aviso>}
                  {pideRepresentante && faltaRepresentante.length > 0 && (
                    <p className="text-[0.86rem] text-[#7A4A00] font-semibold">
                      Para {admin ? 'mandar a pagar o emitir' : 'pagar'} completa los datos del representante legal: nombre y apellido, y cédula.
                    </p>
                  )}
                  <div className="grid gap-2.5">
                    <Button variant="primary" size="lg" className="lm-btn--bloque" disabled={!acepta || ocupado || faltaRepresentante.length > 0} onClick={() => void pagar()}
                      title={faltaRepresentante.join(' ') || undefined}>
                      {ocupado && !emitiendo ? <Loader2 size={16} className="animate-spin" /> : <CreditCard size={16} />}
                      {ocupado && !emitiendo ? 'Abriendo el pago…' : admin ? 'Generar enlace de pago' : `Pagar ${m(elegida!.prima)}`}
                    </Button>
                    {/* Solo el canal: el cliente siempre paga (ni el proxy ni Nexus aceptan esta emisión desde su vista). */}
                    {admin && (
                      <Button variant="secondary" size="lg" className="lm-btn--bloque" disabled={!acepta || ocupado || faltaRepresentante.length > 0} onClick={() => void emitirPendiente()}
                        title={faltaRepresentante.join(' ') || 'Se emitirá sin pago; el recibo queda pendiente de cobro'}>
                        {emitiendo ? <Loader2 size={16} className="animate-spin" /> : <FileCheck2 size={16} />}
                        {emitiendo ? 'Emitiendo…' : 'Emitir como pendiente'}
                      </Button>
                    )}
                  </div>
                  {cot.estado === 'pendiente_pago' && (
                    <CargaMarca compacto mensaje="Esperando la confirmación del pago… Si ya pagaste, la póliza aparecerá aquí." />
                  )}
                  {admin && checkout && urlPago && (
                    <motion.div className="rounded-xl border border-[#CBD6F5] bg-[#F5F7FE] p-3.5 space-y-2" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
                      <p className="text-[0.88rem] text-[#3A3F58]">Enlace de pago · {`Bs ${importe(checkout.totalVes)}`}{checkout.tasa !== 1 ? ` (tasa BCV ${importe(checkout.tasa)})` : ''}. Vence en unas 2 horas.</p>
                      <p className="text-[0.8rem] text-slate-500 break-all">{urlPago}</p>
                      <div className="flex flex-wrap items-center gap-3">
                        <Button variant="secondary" size="sm" onClick={() => { void navigator.clipboard.writeText(urlPago).then(() => toast.success('Enlace copiado', cot.codigo)); }}><Copy size={13} /> Copiar enlace</Button>
                        <a href={urlPago} target="_blank" rel="noreferrer" className="lm-enlace text-[0.88rem]"><ExternalLink size={14} /> Abrir el pago</a>
                      </div>
                    </motion.div>
                  )}
                </>
              )}
              <p className="rc__nota"><ShieldCheck size={15} /><span>{cot.vencida ? 'La cotización está vencida.' : `Cotización válida hasta el ${fecha(cot.expiraEn)}.`}</span></p>
            </div>
          </div>
        </aside>
      </div>

      <div className="no-imprimir flex flex-wrap items-center gap-3 pt-2">
        <Button variant="secondary" size="lg" onClick={volver}><ArrowLeft size={15} /> {admin ? 'Volver a Cotizaciones' : 'Volver al inicio'}</Button>
        {admin && <Button variant="ghost" size="lg" onClick={reabrir}><Pencil size={15} /> Reabrir en el cotizador</Button>}
        {!admin && visible !== 'emitida' && <Badge tone="indigo">Guarda tu código: {cot.codigo}</Badge>}
      </div>
    </div>
  );
}
