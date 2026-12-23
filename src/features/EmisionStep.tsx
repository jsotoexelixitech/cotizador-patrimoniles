import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { CalendarClock, Copy, ListChecks } from 'lucide-react';
import * as Tabs from '@radix-ui/react-tabs';
import { Accion, Acciones } from '../components/ui/Accion';
import { entra } from '../components/ui/Eleccion';
import { Hoja } from '../components/ui/Hoja';
import { Monto } from '../components/ui/Monto';
import { useResumenStore } from '../store/resumenStore';
import { CondicionadosAccion } from './DocumentosPoliza';
import { motion } from 'motion/react';
import { Casilla } from '../components/ui/Casilla';
import { Requisitos } from '../components/ui/Requisitos';
import { esJuridico } from '../solicitudes/representante';
import { CreditCard, Download, ExternalLink, FileCheck2, Loader2, Lock, Mail, Printer, RotateCcw, Send, ShieldCheck, Stamp } from 'lucide-react';
import { documentosRcg, documentosRcgSis2000, type DocumentoRcg } from '../pdf/condicionadosRcg';
import { useParametrosStore } from '../store/parametrosStore';
import { toast } from '../store/toastStore';
import { SectionCard } from '../components/ui/SectionCard';
import { StepActions } from '../components/ui/StepActions';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { importe, porcentaje, redondear } from '../tarifas/comun';
import { mesesDeVigencia, NOMBRES, textoMeses } from '../tarifas/rcp-rce';
import { NOTA_MESA_TECNICA } from '../tarifas/rcg';
import { rifCompleto, solicitudRc, useCotizacionPlanesRcg, useCotizacionRc, useCotizacionRcg, useCotizacionStore, useMesaTecnica } from '../store/cotizacionStore';
import { useWizardStore } from '../store/wizardStore';
import { usePlanesStore } from '../store/planesStore';
import { RAMO_RCG, armarEmisionPlan, primasTarifaRcg } from '../tarifas/planes-rcg';
import { Aviso } from '../components/ui/Aviso';
import { BannerExito } from '../components/ui/BannerExito';
import { TablaCoberturas, TotalRc } from './CotizacionStep';
import { esPersonaNatural } from './TomadorStep';
import { armarEmisionCoberturas, datosBienContrato } from '../tarifas/coberturas';
import { useCotizacionCoberturas } from '../store/coberturasHook';
import { useCotizacionCombo, useNombreRamo } from '../store/comboHook';
import { Field, Input, Select } from '../components/ui/FormField';
import {
  armarEmisionCombo, armarEmisionComboInformada, coberturasOtraMoneda, coberturasSinTarifa, conPrimaTecnica, faltantesEmisionCombo, pideUnidad, planesContenedor,
} from '../tarifas/combo';
import { armarEmisionInformada, coberturasRc, coberturasRcg, faltantesEmisionRc, type CoberturasEmision } from '../tarifas/emision-rc';
import { PLAN_RCG_POR_OPCION, RAMOS_RC } from '../tarifas/data/mapeo-sis2000';
import { emitirCoberturas } from '../api/patrimonial';
import type { ResultadoEmision } from '../tarifas/planes-rcg';
import { adjuntosQueCaben, correoValido, errorTamanoPdf, tamanoLegible, type AdjuntoPdf } from '../correo/correoCotizacion';
import { EMISOR_CLIENTE, MODO_CLIENTE } from '../config/modoCliente';
import { esCodigoOficial, registrarEmisionPendiente } from '../api/cotizaciones';
import { datosCotizacionRc, datosCotizacionRcg, huellaCotizacion } from '../cotizaciones/snapshot';
import { aseguradoDe, contactoEmisionDe, nombreAsegurado, rifAsegurado } from '../cotizaciones/asegurado';
import { faltantesContacto } from '../cotizaciones/contacto';
import { bfDeComun } from '../cotizaciones/beneficiarioFinal';
import { AVISO_VIGENCIA_UN_PAGO, bodyDePeriodo, cuotasDe, fechasVigencia, frecuenciaConVigencia, frecuenciaDe, mesesDePoliza, nombreFrecuencia, pagoDeOpcion, primeraCuota, textoFrecuencia, type FrecuenciaPago } from '../cotizaciones/frecuencia';
import { MENSAJE_EN_REVISION } from '../cotizaciones/revision';
import { useCotizacionGuardadaStore } from '../store/cotizacionGuardadaStore';
import { productorActual } from '../store/sesionStore';
import { EmitidoPor } from '../components/SesionSso';
import { adicionalesRc, solicitudDeAsistente } from '../solicitudes/desdeEmision';
import type { DatosSolicitud } from '../solicitudes/solicitudes';
import type { DatosAnexoEmision } from '../pdf/anexoEmision';
import { SolicitudesParaFirmar } from './SolicitudesFirma';
import { RepresentanteDelTomador } from './RepresentanteLegalBloque';
import { faltantesRepresentante } from '../solicitudes/representante';
import { CargaMarca } from '../components/carga/CargaMarca';

/** Lo que la emisión directa sabe de la solicitud; el resto sale del asistente (tomador, riesgo, intermediario). */
type SolicitudEmision = Omit<Parameters<typeof solicitudDeAsistente>[1], 'cnpoliza' | 'fecha'>;

function Dato({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="lm-dato">
      <p className="lm-dato__t">{label}</p>
      <p className="lm-dato__v">{children || '—'}</p>
    </div>
  );
}

/** PDF de la cotización en memoria: bytes, nombre del archivo, detalle para el aviso y producto para el correo. */
type PdfCotizacion = { bytes: Uint8Array; nombre: string; detalle: string; producto: string };

// Link público (COTIZADOR_PUBLICO=1): el proxy no deja pasar la ruta de correo, así que el botón no se muestra.
const SOLO_PASTORA = import.meta.env.VITE_SOLO_PASTORA === '1';

type EstadoEnvio = 'editando' | 'confirmando' | 'enviando' | 'enviado' | 'error';

/**
 * Envío de la cotización por correo: mismo PDF que «Descargar», al correo del tomador (editable) con confirmación.
 * Es una acción grande que abre su formulario en una hoja; el estado del envío vive aquí, así que cerrar la hoja no lo pierde.
 */
function EnviarCorreoCotizacion({ correoInicial, nombre, numero, vigenciaDias, generar, auto = false, i = 0, titulo }: {
  /** Título de la acción cuando hace falta distinguirla (póliza ya emitida en la misma pantalla). */
  titulo?: string;
  correoInicial: string; nombre: string; numero: string; vigenciaDias: number;
  generar: () => Promise<PdfCotizacion>;
  /** Vista cliente: se envía sola al correo del tomador al llegar al final, sin confirmar. */
  auto?: boolean; i?: number;
}) {
  const [abierta, setAbierta] = useState(false);
  const [correo, setCorreo] = useState(correoInicial.trim());
  const [estado, setEstado] = useState<EstadoEnvio>('editando');
  const [mensaje, setMensaje] = useState('');
  const valido = correoValido(correo);
  // StrictMode monta el efecto dos veces en desarrollo: la ref evita el doble envío.
  const autoEnviado = useRef(false);
  useEffect(() => {
    if (!auto || autoEnviado.current || !correoValido(correoInicial.trim())) return;
    autoEnviado.current = true;
    void enviar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auto]);

  const enviar = async () => {
    setEstado('enviando');
    setMensaje('Generando el PDF…');
    try {
      const pdf = await generar();
      const errTam = errorTamanoPdf(pdf.bytes.length);
      if (errTam) throw new Error(errTam);
      setMensaje(`Enviando PDF de ${tamanoLegible(pdf.bytes.length)}…`);
      const { enviarCotizacionPorCorreo } = await import('../api/correo');
      await enviarCotizacionPorCorreo({
        correo, nombre, numero, producto: pdf.producto, vigenciaDias, pdf: pdf.bytes, nombreArchivo: pdf.nombre,
      });
      setEstado('enviado');
      setMensaje(`Cotización ${numero} enviada a ${correo.trim().toLowerCase()}.`);
      toast.success('Cotización enviada por correo', `${numero} → ${correo.trim().toLowerCase()}`);
    } catch (e) {
      setEstado('error');
      setMensaje(e instanceof Error ? e.message : String(e));
      toast.error('No se pudo enviar la cotización', e instanceof Error ? e.message : String(e));
    }
  };

  const ocupado = estado === 'enviando';
  return (
    <>
      <Accion i={i} Icon={Mail} titulo={titulo ?? (auto ? 'Tu cotización por correo' : 'Enviar por correo')} onClick={() => setAbierta(true)}
        estado={estado === 'enviado' ? 'exito' : 'reposo'}
        detalle={estado === 'enviado' ? `Enviada a ${correo.trim().toLowerCase()}` : ocupado ? mensaje : estado === 'error' ? 'No se pudo enviar: revisa el correo' : auto ? 'Te la enviamos en PDF al correo que indicaste' : 'El mismo PDF, como adjunto'} />
      <Hoja abierta={abierta} onCerrar={() => setAbierta(false)} titulo={auto ? 'Tu cotización por correo' : 'Enviar cotización por correo'}
        descripcion={auto
          ? 'Te enviamos la cotización en PDF al correo que indicaste. Si no te llega, revisa el correo y envíala de nuevo.'
          : 'Se envía el mismo PDF de «Descargar cotización PDF» como adjunto.'}>
        <div className="grid gap-4">
          <Field label="Correo del destinatario" error={correo && !valido ? 'Introduce un correo electrónico válido.' : undefined}
            hint="Precargado con el correo del tomador / asegurado; puedes cambiarlo.">
            <Input type="email" value={correo} maxLength={150} disabled={ocupado}
              onChange={(e) => { setCorreo(e.target.value); if (estado !== 'enviando') setEstado('editando'); }} placeholder="correo@empresa.com" />
          </Field>
          {estado === 'confirmando' && (
            <p className="text-[0.9rem] text-slate-700">
              ¿Enviar la cotización <strong>{numero}</strong> a <strong>{correo.trim().toLowerCase()}</strong>?
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            {estado === 'confirmando' ? (
              <>
                <Button variant="primary" onClick={enviar}><Send size={14} /> Sí, enviar</Button>
                <Button variant="ghost" onClick={() => setEstado('editando')}>Cancelar</Button>
              </>
            ) : (
              <>
                <Button variant="primary" disabled={!valido || ocupado} onClick={() => setEstado('confirmando')}>
                  {ocupado ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
                  {ocupado ? 'Enviando…' : estado === 'enviado' ? 'Enviar de nuevo' : 'Enviar'}
                </Button>
                <Button variant="ghost" disabled={ocupado} onClick={() => setAbierta(false)}>Cerrar</Button>
              </>
            )}
          </div>
          {mensaje && estado !== 'editando' && estado !== 'confirmando' && (
            estado === 'error'
              ? <Aviso tono="error">{mensaje}</Aviso>
              : estado === 'enviando'
                ? <CargaMarca compacto mensaje={mensaje} />
                : <p role="status" className={`text-[0.9rem] ${estado === 'enviado' ? 'text-emerald-700 font-semibold estado-exito' : 'text-slate-600'}`}>{mensaje}</p>
          )}
        </div>
      </Hoja>
    </>
  );
}


export function EmisionStep() {
  const s = useCotizacionStore();
  const resetWizard = useWizardStore((w) => w.reset);
  const { comun: c, contrato: k } = s;
  // Asegurado distinto del tomador (iTop R-101155): va en los PDF y en el detalle.
  const otroAseg = aseguradoDe(c);
  const aseguradoPdf = otroAseg ? { nombre: nombreAsegurado(otroAseg), rif: rifAsegurado(otroAseg) } : undefined;
  const rcg = s.producto === 'rcg';
  const planes = s.producto === 'planes';
  const combo = s.producto === 'combo';
  const resetPlanes = usePlanesStore((p) => p.reset);
  const listaPlanes = usePlanesStore((p) => p.planes);
  const ramos = usePlanesStore((p) => p.ramos);
  const cotRcg = useCotizacionRcg();
  const cotPlanes = useCotizacionPlanesRcg(listaPlanes[0]?.suma);
  const cobCot = useCotizacionCoberturas();
  const cobCombo = useCotizacionCombo();
  const xramoCombo = useNombreRamo(s.ramoCombo);
  const mesaTecnica = useMesaTecnica();
  // Sin vista técnica el cliente solo ve la prima total: el PDF lleva coberturas y sumas, sin la prima de cada una.
  const vistaTecnica = useParametrosStore((p) => p.vistaTecnica);
  const vigenciaDias = useParametrosStore((p) => p.rcg.vigenciaDias);
  const [generando, setGenerando] = useState(false);
  // Solo visual: el botón de descarga muestra un check un instante cuando el PDF salió bien.
  const [descargada, setDescargada] = useState(false);
  // Número provisional: se usa mientras Nexus guarda la cotización, o si Nexus falla (se sigue cotizando igual).
  const [provisional] = useState(() => `RCG-${new Date().getFullYear()}-P${String(Date.now()).slice(-6)}`);
  const cotRc = useCotizacionRc();
  const prmRcg = useParametrosStore((p) => p.rcg);
  const prmRc = useParametrosStore((p) => p.rc);
  const guardada = useCotizacionGuardadaStore();
  const abrirConsulta = useWizardStore((w) => w.abrirConsulta);
  // RCG y RCP/RCE se guardan en Exélixi Nexus al llegar al resumen: el código oficial reemplaza al provisional.
  const guardable = !SOLO_PASTORA && (rcg ? cotRcg.alternativas.length > 0 : s.producto === 'rc' && !cotRc.errores.length && cotRc.total > 0);
  const huella = guardable ? huellaCotizacion(s, { rcg: prmRcg, rc: prmRc }) : null;
  useEffect(() => {
    if (!huella) return;
    void guardada.guardar(huella, async () => {
      // Coberturas y planes de Sis2000 de cada ramo (RCG: 28; RCP: 27; RCE: 37): con ellos queda armada la emisión de
      // cada opción para el pago en línea.
      const ramosEmision = rcg ? [RAMOS_RC.rcg] : cotRc.resultados.map((r) => RAMOS_RC[r.k === 'p' ? 'rcp' : 'rce']);
      for (const r of ramosEmision) void usePlanesStore.getState().cargarCatalogo(r);
      void usePlanesStore.getState().cargarContenedores();
      const listo = () => {
        const p = usePlanesStore.getState();
        return ramosEmision.every((r) => !!p.catalogos[r] && !p.catalogos[r].cargando) && !p.cargandoContenedores && (p.contenedores !== null || !!p.errorContenedores);
      };
      for (let i = 0; i < 100 && !listo(); i++) await new Promise((r) => setTimeout(r, 150));
      const p = usePlanesStore.getState();
      const cproductor = productorActual();
      if (!rcg) {
        return datosCotizacionRc(s, cotRc, {
          vigenciaDias: 15,
          emision: {
            catalogos: Object.fromEntries(ramosEmision.map((r) => [r, p.catalogos[r]?.coberturas ?? null])), contenedores: p.contenedores,
            planesConfigurados: { [RAMOS_RC.rcp]: import.meta.env.VITE_RCP_PLAN_CONTENEDOR, [RAMOS_RC.rce]: import.meta.env.VITE_RCE_PLAN_CONTENEDOR },
            cproductor, esPersonaNatural: esPersonaNatural(c.tipoDoc),
          },
        });
      }
      const cramo = RAMOS_RC.rcg;
      return datosCotizacionRcg(s, cotRcg, {
        mesaTecnica, vigenciaDias,
        emision: {
          catalogo: p.catalogos[cramo]?.coberturas ?? null, contenedores: p.contenedores, planConfigurado: import.meta.env.VITE_RCG_PLAN_CONTENEDOR,
          cproductor, esPersonaNatural: esPersonaNatural(c.tipoDoc),
        },
      });
    });
  }, [huella]); // eslint-disable-line react-hooks/exhaustive-deps
  const guardando = !!huella && (guardada.guardando || guardada.huella !== huella);
  const codigo = huella && guardada.huella === huella ? guardada.codigo : null;
  const numero = codigo ?? provisional;

  // Frecuencia de pago (RCG, RCP y RCE): la póliza sale por el periodo y al emitir se paga su cuota. El monto sale de la cotización ya armada
  // (sus bodies de emisión son lo que cobra Nexus); mientras se arma solo se muestra la frecuencia.
  const esRcPatronal = s.producto === 'rc';
  // RCP / RCE con contrato de vigencia menor a un año: la póliza sale con ella y el pago es en una sola cuota. RCG: un año.
  const mesesRc = esRcPatronal ? mesesDeVigencia(s.contrato) : undefined;
  const frecuencia: FrecuenciaPago = rcg ? frecuenciaDe(c.frecuencia) : esRcPatronal ? frecuenciaConVigencia(c.frecuencia, mesesRc) : 'A';
  // Vigencia con que sale la póliza: el contrato corto (pago único) o el periodo de la frecuencia de pago; sin ellos, un año.
  const mesesPoliza = mesesDePoliza(frecuencia, mesesRc);
  const datosCot = huella && guardada.huella === huella ? guardada.datos : null;
  const pagoDe = (opcion: string | null | undefined) => (datosCot && opcion ? pagoDeOpcion(datosCot, opcion) : null);
  const opcionRcg = (cotRcg.alternativas.find((a) => a.opcion === s.rcg.opcion) ?? cotRcg.alternativas[0])?.opcion;
  // RCP / RCE en USD o EUR tienen opciones (I, II, III); en Bs. la cotización guarda una sola, la I.
  const conOpcionesRc = cotRc.resultados.length > 0 && cotRc.resultados.every((r) => r.opciones?.length);
  /** 1.ª cuota de la póliza de un producto de RCP / RCE con la opción dada (Bs.: null). */
  const cuotaRc = (k: 'p' | 'e', opcion: string | null): { cuota: number; exacta: boolean } | null => {
    const j = cotRc.resultados.findIndex((r) => r.k === k);
    const p = pagoDe(conOpcionesRc ? opcion : 'I');
    return p && p.cuotas > 1 && j >= 0 && p.porPoliza[j] != null ? { cuota: p.porPoliza[j], exacta: p.exacta } : null;
  };
  /** 1.ª cuota de lo que muestra el resumen: RCG, la opción marcada; RCP / RCE, la opción marcada en cada producto. */
  const cuotaResumen = ((): { cuota: number; exacta: boolean } | null => {
    if (frecuencia === 'A') return null;
    if (rcg) {
      const p = pagoDe(opcionRcg);
      return p && p.cuotas > 1 ? { cuota: p.cuota, exacta: p.exacta } : null;
    }
    const partes = cotRc.resultados.map((r) => cuotaRc(r.k, r.opcion));
    if (!partes.length || partes.some((x) => !x)) return null;
    return { cuota: redondear(partes.reduce((t, x) => t + (x?.cuota ?? 0), 0)), exacta: partes.every((x) => x?.exacta) };
  })();

  // Plan de Sis2000 o combo del ramo 28 (RCG): mismo condicionado y anexos que la cotización RCG, por ccober o por nombre.
  const planElegido = listaPlanes.find((p) => p.cplan === s.planSel);
  const docsSis2000: DocumentoRcg[] = planes
    ? (planElegido ? documentosRcgSis2000(planElegido.cramo, cobCot ? cobCot.cot.coberturas : planElegido.coberturas, 'USD') : [])
    : combo && cobCombo ? documentosRcgSis2000(cobCombo.cramo, cobCombo.cot.coberturas, cobCombo.moneda) : [];

  const nueva = () => { s.reset(); resetPlanes(); resetWizard(); window.scrollTo({ top: 0 }); };

  /** PDF en memoria (el mismo para descargar y para el correo). */
  const generarRcg = async (): Promise<PdfCotizacion> => {
    {
      // pdf-lib y las imágenes de la solicitud se cargan solo al generar el PDF.
      // El condicionado y los anexos ya no van en la cotización: se entregan con la póliza (PolizaEmitida).
      const { cargarAssetsRcg, generarPdfRcg } = await import('../pdf/cotizacionRcgPdf');
      const assets = await cargarAssetsRcg();
      const bytes = await generarPdfRcg({
        numero, fecha: new Date(), asegurado: c.asegurado, rif: rifCompleto(c), aseguradoDistinto: aseguradoPdf, moneda: s.rcg.moneda,
        indole: s.rcg.indole, actividadEspecifica: s.rcg.actividadEspecifica, correo: c.correo, intermediario: c.intermediario,
        ubicacion: c.ubicacion, esContrato: k.esContrato, numeroContrato: k.numero, objetoObra: k.objeto, coasegurado: k.coasegurado,
        sucursal: MODO_CLIENTE ? EMISOR_CLIENTE.sucursal : c.sucursal, elaboradoPor: MODO_CLIENTE ? EMISOR_CLIENTE.emisor : c.emisor, alternativas: cotRcg.alternativas, coberturas: cotRcg.coberturas,
        deducible: cotRcg.deducible, notaIgtf: cotRcg.notaIgtf, condiciones: cotRcg.condiciones, vigenciaDias, mesaTecnica,
        pago: {
          frecuencia, cuotas: cotRcg.alternativas.map((a) => pagoDe(a.opcion)?.cuota ?? null),
          referencial: cotRcg.alternativas.some((a) => pagoDe(a.opcion)?.exacta === false),
        },
      }, assets);
      return {
        bytes, nombre: `Cotizacion_LaMundial_${c.asegurado.trim().replace(/\s+/g, '_') || 'RCG'}.pdf`,
        detalle: `${numero} · cotización + Solicitud de Seguro.`,
        producto: 'Responsabilidad Civil General',
      };
    }
  };

  /** Mismo PDF oficial con la suma, la prima y las coberturas del plan de Sis2000. */
  const generarPlan = async (): Promise<PdfCotizacion> => {
    const plan = listaPlanes.find((p) => p.cplan === s.planSel);
    if (!plan) throw new Error('No hay plan elegido: vuelve al paso de cotización.');
    const esRcg = plan.cramo === RAMO_RCG;
    const ramo = ramos.find((r) => r.cramo === plan.cramo)?.xramo ?? `Ramo ${plan.cramo}`;
    {
      const { cargarAssetsRcg, generarPdfRcg } = await import('../pdf/cotizacionRcgPdf');
      const assets = await cargarAssetsRcg();
      const bytes = await generarPdfRcg({
        numero, fecha: new Date(), asegurado: c.asegurado, rif: rifCompleto(c), aseguradoDistinto: aseguradoPdf, moneda: 'USD',
        indole: s.rcg.indole, actividadEspecifica: s.rcg.actividadEspecifica, correo: c.correo, intermediario: c.intermediario,
        ubicacion: c.ubicacion, esContrato: k.esContrato, numeroContrato: k.numero, objetoObra: k.objeto, coasegurado: k.coasegurado,
        sucursal: MODO_CLIENTE ? EMISOR_CLIENTE.sucursal : c.sucursal, elaboradoPor: MODO_CLIENTE ? EMISOR_CLIENTE.emisor : c.emisor,
        alternativas: [cobCot
          ? { opcion: 'I', limite: cobCot.cot.suma_asegurada, prima: cobCot.cot.prima_total, primaMinimaAplicada: false }
          : { opcion: 'I', limite: plan.suma, prima: plan.prima, primaMinimaAplicada: false }],
        coberturas: cobCot
          ? cobCot.cot.coberturas.map((x) => ({ nombre: vistaTecnica ? `${x.nombre} (prima ${importe(x.prima)})` : x.nombre, montos: [x.suma] }))
          : plan.coberturas.map((x) => ({ nombre: x.nombre, montos: [x.suma] })),
        deducible: esRcg ? cotPlanes.deducible : '', notaIgtf: true, condiciones: esRcg ? cotPlanes.condiciones : [], vigenciaDias,
        plan: { ramo, nombre: plan.nombre, cplan: plan.cplan, esRcg }, mesaTecnica,
      }, assets);
      return {
        bytes, nombre: `Cotizacion_LaMundial_${plan.cplan}_${c.asegurado.trim().replace(/\s+/g, '_') || 'plan'}.pdf`,
        detalle: `${numero} · ${plan.nombre}${esRcg ? ' + Solicitud de Seguro' : ''}.`,
        producto: `${plan.nombre} (${ramo})`,
      };
    }
  };

  /** Mismo PDF oficial con las coberturas y sumas del combo (formato de plan genérico, sin Solicitud RCG). */
  const generarCombo = async (): Promise<PdfCotizacion> => {
    if (!cobCombo?.valida) throw new Error('El combo no está completo: vuelve al paso de cotización.');
    const { cot, moneda, cramo } = cobCombo;
    {
      const { cargarAssetsRcg, generarPdfRcg } = await import('../pdf/cotizacionRcgPdf');
      const assets = await cargarAssetsRcg();
      const bytes = await generarPdfRcg({
        numero, fecha: new Date(), asegurado: c.asegurado, rif: rifCompleto(c), aseguradoDistinto: aseguradoPdf, moneda,
        indole: '', actividadEspecifica: s.rcg.actividadEspecifica, correo: c.correo, intermediario: c.intermediario,
        ubicacion: c.ubicacion, esContrato: k.esContrato, numeroContrato: k.numero, objetoObra: k.objeto, coasegurado: k.coasegurado,
        sucursal: MODO_CLIENTE ? EMISOR_CLIENTE.sucursal : c.sucursal, elaboradoPor: MODO_CLIENTE ? EMISOR_CLIENTE.emisor : c.emisor,
        alternativas: [{ opcion: 'I', limite: cot.suma_asegurada, prima: cot.prima_total, primaMinimaAplicada: false }],
        coberturas: cot.coberturas.map((x) => ({ nombre: vistaTecnica ? `${x.nombre} (prima ${importe(x.prima)})` : x.nombre, montos: [x.suma] })),
        deducible: '', notaIgtf: !/^bs/i.test(moneda), condiciones: [], vigenciaDias, mesaTecnica,
        plan: { ramo: xramoCombo, nombre: 'Combo de coberturas', cplan: `COMBO-${cramo}`, esRcg: false, combo: true },
      }, assets);
      return {
        bytes, nombre: `Cotizacion_LaMundial_Combo_${cramo}_${c.asegurado.trim().replace(/\s+/g, '_') || 'combo'}.pdf`,
        detalle: `${numero} · combo de ${xramoCombo}.`,
        producto: `combo de coberturas de ${xramoCombo}`,
      };
    }
  };

  /**
   * RCP / RCE / ambas: PDF propio (cotizacionRcPdf), réplica del que genera el cotizador del Google Sheet de RCP/RCE:
   * una sección por ramo con su título, coberturas básicas, cuadro de opciones y primas, condiciones y documentos.
   */
  const generarRc = async (): Promise<PdfCotizacion> => {
    const res = cotRc.resultados;
    if (!res.length || cotRc.errores.length) throw new Error('La cotización tiene errores: vuelve al paso de cotización.');
    const nombre = res.map((r) => NOMBRES[r.k]).join(' y ');
    const { cargarAssetsRc, generarPdfRc } = await import('../pdf/cotizacionRcPdf');
    const assets = await cargarAssetsRc();
    const bytes = await generarPdfRc({
      numero, fecha: new Date(), solicitud: solicitudRc(s), cotizacion: cotRc, parametros: prmRc, aseguradoDistinto: aseguradoPdf,
      sucursal: MODO_CLIENTE ? EMISOR_CLIENTE.sucursal : c.sucursal, elaboradoPor: MODO_CLIENTE ? EMISOR_CLIENTE.emisor : c.emisor,
      pago: {
        frecuencia, cuota: (k, opcion) => cuotaRc(k, opcion)?.cuota ?? null,
        referencial: res.some((r) => (r.opciones?.length ? r.opciones.map((o) => o.id) : [null]).some((o) => cuotaRc(r.k, o)?.exacta === false)),
      },
    }, assets);
    return {
      bytes, nombre: `Cotizacion_LaMundial_${res.map((r) => (r.k === 'p' ? 'RCP' : 'RCE')).join('_')}_${c.asegurado.trim().replace(/\s+/g, '_') || 'RC'}.pdf`,
      detalle: `${numero} · ${nombre}.`,
      producto: nombre,
    };
  };

  const descargarCon = async (generar: () => Promise<PdfCotizacion>) => {
    setGenerando(true);
    try {
      const { descargarPdf } = await import('../pdf/cotizacionRcgPdf');
      const pdf = await generar();
      descargarPdf(pdf.bytes, pdf.nombre);
      toast.success('Cotización descargada', pdf.detalle);
      setDescargada(true);
      window.setTimeout(() => setDescargada(false), 1800);
    } catch (e) {
      toast.error('No se pudo generar el PDF', e instanceof Error ? e.message : String(e));
    } finally {
      setGenerando(false);
    }
  };
  const descargarRcg = () => descargarCon(generarRcg);
  const descargarPlan = () => descargarCon(generarPlan);
  const descargarCombo = () => descargarCon(generarCombo);
  const descargarRc = () => descargarCon(generarRc);
  const esRc = s.producto === 'rc';
  const generarPdf = rcg ? generarRcg : combo ? generarCombo : esRc ? generarRc : generarPlan;

  // Solo presentación: hoja de detalle, pólizas emitidas en esta pantalla (emisión directa) y lo que resume la cabecera.
  const [detalle, setDetalle] = useState(false);
  const [emitidas, setEmitidas] = useState(0);
  const emisionPlan = usePlanesStore((p) => p.emision);
  const hayPoliza = planes || combo ? !!emisionPlan : emitidas > 0;
  const resumen = useResumenStore((x) => x.resumen);
  const alEmitir = () => setEmitidas((n) => n + 1);
  const conPdf = rcg || planes || combo || esRc;
  // Revisión técnica: con la suma sobre el umbral, Nexus la guardó en_revision y aún no se puede pagar.
  const enRevision = !!codigo && guardada.estado === 'en_revision';
  const puedePagar = !hayPoliza && !!codigo && !guardando && (rcg || esRc) && !enRevision && !mesaTecnica;
  const descargar = () => { void (rcg ? descargarRcg : combo ? descargarCombo : esRc ? descargarRc : descargarPlan)(); };
  // Emisión directa de prueba (Sis2000 QA): solo vista técnica y con su variable activa; en producción no se muestra.
  // Vista cliente: solo cotiza; la emisión la hace el canal (nunca se emite sin pago).
  const emisionDirecta = !MODO_CLIENTE && (planes || combo
    ? import.meta.env.VITE_RCG_PLANES_EMITIR === '1' && (planes ? <EmitirPlan docs={docsSis2000} /> : <EmitirCombo numero={numero} docs={docsSis2000} />)
    : import.meta.env.VITE_RC_EMITIR === '1' && (rcg ? <EmitirRcg numero={numero} onEmitida={alEmitir} /> : <EmitirRcpRce numero={numero} onEmitida={alEmitir} />));

  return (
    <>
      {/* Emisión directa: una franja al final mientras no se emite; al emitirse, la póliza pasa arriba (mismo sitio en el árbol). */}
      {emisionDirecta && <div className="gf-bloques" style={{ order: hayPoliza ? -1 : 9 }}>{emisionDirecta}</div>}

      {/* Código oficial y prima: con el código el cliente trae la cotización, elige opción y paga; el canal la manda a pagar. */}
      {!hayPoliza && (
        <div className="fin" {...entra(0)}>
          <div className="fin__cod">
            <p className="lm-sobre">{codigo || guardando ? 'Código de cotización' : 'N.º provisional'}</p>
            {guardando ? <div className="mt-2"><CargaMarca compacto mensaje="Guardando la cotización…" /></div> : (
              <>
                <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1">
                  <motion.span className="tk__cod" initial={{ opacity: 0, x: -14 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.4, delay: 0.25 }}>{numero}</motion.span>
                  {codigo && (
                    <button type="button" className="lm-enlace text-[0.88rem]" onClick={() => { void navigator.clipboard.writeText(codigo).then(() => toast.success('Código copiado', codigo)); }}>
                      <Copy size={15} /> Copiar
                    </button>
                  )}
                </p>
                {codigo && (
                  <p className="lm-ayuda mt-1.5">
                    {MODO_CLIENTE
                      ? 'Guárdalo: con este código puedes volver durante 15 días, elegir una de las opciones y pagar en línea.'
                      : 'Guardada en Exélixi Nexus. El cliente puede traerla con este código durante 15 días y pagar en línea.'}
                  </p>
                )}
              </>
            )}
          </div>
          <div className="fin__prima">
            <p className="rc__sobre">{mesesRc ? 'Prima' : 'Prima anual'}</p>
            <p className="fin__monto">{resumen.prima == null ? '—' : <Monto valor={resumen.prima} moneda={resumen.moneda} />}</p>
            <p className="rc__det">{[resumen.opcion, c.asegurado.trim()].filter(Boolean).join(' · ') || (mesesRc ? 'Prima total' : 'Prima total anual')}</p>
            {(rcg || esRcPatronal) && (
              <p className="rc__det">Vigencia {mesesPoliza ? textoMeses(mesesPoliza) : 'un año'}: {fechasVigencia(mesesPoliza)} si se emite hoy{mesesRc ? `. ${AVISO_VIGENCIA_UN_PAGO}` : ''}</p>
            )}
            {/* Frecuencia de pago: lo que se paga al emitir es la cuota del periodo; la prima de arriba es la anual. */}
            {frecuencia !== 'A' && (
              <p className="fin__sig">
                <CalendarClock size={14} />
                <span>
                  {textoFrecuencia({ frecuencia, cuotas: cuotasDe(frecuencia) })}
                  {cuotaResumen && <> · cuota <strong className="text-white tabular-nums">{resumen.moneda} {importe(cuotaResumen.cuota)}</strong>{cuotaResumen.exacta ? '' : ' (referencial)'}</>}
                </span>
              </p>
            )}
            {puedePagar && <p className="fin__sig"><CreditCard size={14} /> La póliza se emite al confirmarse el pago.</p>}
          </div>
        </div>
      )}

      {mesaTecnica && (
        <Aviso><strong>{NOTA_MESA_TECNICA}.</strong> La actividad es restringida: la mesa técnica de La Mundial debe aprobar esta cotización.</Aviso>
      )}

      {huella && !guardando && !codigo && guardada.sobreTope && (
        <Aviso tono="error">{guardada.error} Reduce la suma asegurada para poder cotizar.</Aviso>
      )}
      {enRevision && <Aviso>{MENSAJE_EN_REVISION}{MODO_CLIENTE ? '' : ' La cotización quedó guardada con su código; el área Técnica debe aprobarla antes de pagar o emitir.'}</Aviso>}

      {huella && !guardando && !codigo && guardada.error && !guardada.sobreTope && (
        <Aviso>No se pudo guardar la cotización{MODO_CLIENTE ? '' : ' en Exélixi Nexus'} ({guardada.error}) Sigue con el número provisional <strong>{provisional}</strong>: se puede descargar y enviar, pero no traer por código ni pagar en línea.</Aviso>
      )}

      <Acciones compacta={hayPoliza} columnas={2}>
        {conPdf ? (
          <Accion i={2} Icon={Download} titulo={generando ? 'Generando PDF…' : 'Descargar cotización PDF'} detalle="Cotización con sus opciones y coberturas"
            estado={generando ? 'cargando' : descargada ? 'exito' : 'reposo'} onClick={descargar} />
        ) : (
          <Accion i={2} Icon={Printer} titulo="Imprimir / guardar PDF" onClick={() => window.print()} />
        )}
        {/* Admin: se abre con la acción y se confirma. Cliente: se envía solo al llegar aquí. */}
        {conPdf && (MODO_CLIENTE || !SOLO_PASTORA) && (guardando
          ? <Accion i={3} Icon={Mail} titulo={MODO_CLIENTE ? 'Tu cotización por correo' : 'Enviar por correo'} detalle="En cuanto se guarde la cotización" disabled />
          // vigenciaDias: la misma validez que imprime el PDF adjunto.
          : <EnviarCorreoCotizacion key={numero} i={3} correoInicial={c.correo} nombre={c.asegurado} numero={numero} vigenciaDias={vigenciaDias} generar={generarPdf} auto={MODO_CLIENTE} titulo={hayPoliza ? 'Enviar cotización' : undefined} />)}
        <Accion i={4} Icon={ListChecks} titulo={hayPoliza ? 'Detalle de la cotización' : 'Ver detalle'} detalle="Tomador, opciones y coberturas" onClick={() => setDetalle(true)} />
        <Accion i={5} Icon={RotateCcw} titulo="Nueva cotización" detalle="Empieza otra desde cero" onClick={nueva} />
      </Acciones>

      <p className="lm-ayuda !mt-0 order-10" {...entra(6)}>
        Cotización válida por {rcg || combo ? vigenciaDias : 15} días continuos. No constituye emisión de póliza ni activación de cobertura.
        {(rcg || planes || combo) && !codigo && !guardando && <> N.º provisional <strong>{numero}</strong>.</>}
      </p>

      {/* Detalle en pestañas: lo que antes iba apilado en la página (tomador, opciones, coberturas y condiciones). */}
      <Hoja ancho="lg" abierta={detalle} onCerrar={() => setDetalle(false)} titulo="Detalle de la cotización" descripcion={numero}>
        <Tabs.Root defaultValue="cot">
          <Tabs.List className="sg" aria-label="Detalle">
            <Tabs.Trigger value="cot" className="sg__it"><span className="relative z-[1]">Opciones y coberturas</span></Tabs.Trigger>
            <Tabs.Trigger value="tom" className="sg__it"><span className="relative z-[1]">Tomador</span></Tabs.Trigger>
          </Tabs.List>
          <Tabs.Content value="cot" className="mt-5 outline-none space-y-5">
            {rcg ? <ResumenRcg /> : planes ? <ResumenPlan /> : combo ? <ResumenCombo /> : <ResumenRc />}
          </Tabs.Content>
          <Tabs.Content value="tom" className="mt-5 outline-none">
            <div className="grid sm:grid-cols-2 gap-x-6 gap-y-5">
              <Dato label="Nombre o razón social">{c.asegurado}</Dato>
              <Dato label="RIF">{rifCompleto(c)}</Dato>
              {aseguradoPdf && <Dato label="Asegurado">{aseguradoPdf.nombre}</Dato>}
              {aseguradoPdf && <Dato label="Cédula o RIF del asegurado">{aseguradoPdf.rif}</Dato>}
              <Dato label="Correo">{c.correo}</Dato>
              <Dato label="Ubicación del riesgo">{c.ubicacion}</Dato>
              {!MODO_CLIENTE && <Dato label="Intermediario">{c.intermediario}</Dato>}
              <Dato label="Fecha">{new Date().toLocaleDateString('es-VE')}</Dato>
              {!MODO_CLIENTE && <Dato label="Sucursal">{c.sucursal}</Dato>}
              {!MODO_CLIENTE && <Dato label="Elaborada por">{c.emisor}</Dato>}
              {(planes || c.telefono.trim()) && <Dato label="Teléfono">{c.telefono}</Dato>}
              {(c.direccion ?? '').trim() && <Dato label={aseguradoPdf ? 'Dirección del tomador' : 'Dirección del asegurado'}>{c.direccion}</Dato>}
              {otroAseg?.telefono && <Dato label="Teléfono del asegurado">{otroAseg.telefono}</Dato>}
              {otroAseg?.direccion && <Dato label="Dirección del asegurado">{otroAseg.direccion}</Dato>}
              {k.esContrato && <Dato label="Contrato">{[k.numero, s.producto !== 'rc' ? k.coasegurado : k.vigencia, k.objeto].filter(Boolean).join(' · ')}</Dato>}
              {(rcg || esRcPatronal) && <Dato label="Frecuencia de pago">{nombreFrecuencia(frecuencia)}</Dato>}
            </div>
          </Tabs.Content>
        </Tabs.Root>
      </Hoja>

      {/* Siguiente paso (barra fija): con el código guardado, ir a elegir opción y pagar; si no, descargar el PDF. */}
      <StepActions continueLabel=""
        principal={puedePagar
          ? { etiqueta: MODO_CLIENTE ? 'Elegir opción y pagar' : 'Ir a pagar', avanza: true, ejecutar: () => { if (codigo) { abrirConsulta(codigo); window.scrollTo({ top: 0 }); } } }
          : conPdf
          ? { etiqueta: generando ? 'Generando PDF…' : 'Descargar cotización PDF', ocupada: generando, exito: descargada, ejecutar: descargar }
          : { etiqueta: 'Imprimir / guardar PDF', ejecutar: () => window.print() }} />
    </>
  );
}


function ResumenPlan() {
  const prm = useParametrosStore((p) => p.rcg);
  const rcg = useCotizacionStore((x) => x.rcg);
  const planSel = useCotizacionStore((x) => x.planSel);
  const planes = usePlanesStore((p) => p.planes);
  const ramos = usePlanesStore((p) => p.ramos);
  const cot = useCotizacionPlanesRcg(planes[0]?.suma);
  const cobCot = useCotizacionCoberturas();
  const vistaTecnica = useParametrosStore((p) => p.vistaTecnica);
  const plan = planes.find((p) => p.cplan === planSel);
  if (!plan) return <Aviso tono="error">No hay plan elegido: vuelve al paso de cotización.</Aviso>;
  const esRcg = plan.cramo === RAMO_RCG;
  const tarifa = esRcg ? primasTarifaRcg(planes, Number(rcg.tasa), prm).find((t) => t.cplan === plan.cplan) : undefined;
  const xramo = ramos.find((r) => r.cramo === plan.cramo)?.xramo ?? `Ramo ${plan.cramo}`;
  const usd = (n: number) => `USD ${importe(n)}`;

  return (
    <SectionCard title={`${plan.nombre} · Sis2000`} Icon={ShieldCheck} statusLabel={plan.cplan}
      description={esRcg ? `${rcg.indole} · ${rcg.actividadEspecifica} · tasa ${porcentaje(Number(rcg.tasa))}` : `${xramo} · ${rcg.actividadEspecifica}`}>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-x-5 gap-y-5 mb-4">
        <Dato label="Suma asegurada">{usd(cobCot ? cobCot.cot.suma_asegurada : plan.suma)}</Dato>
        <Dato label={cobCot ? 'Prima por coberturas (se emite)' : 'Prima Sis2000 (se emite)'}>{usd(cobCot ? cobCot.cot.prima_total : plan.prima)}</Dato>
        {esRcg ? <Dato label="Prima tarifa RCG (referencia)">{tarifa ? usd(tarifa.prima) : '—'}</Dato> : <Dato label="Ramo">{xramo}</Dato>}
        <Dato label="Vigencia">Anual</Dato>
      </div>
      <ul className="text-[0.78rem] text-slate-600 grid sm:grid-cols-2 gap-x-6 gap-y-0.5 list-disc pl-5">
        {cobCot
          ? cobCot.cot.coberturas.map((x) => <li key={x.ccober}>{x.nombre} · {importe(x.suma)}{vistaTecnica && ` · prima ${importe(x.prima)}`}</li>)
          : plan.coberturas.map((x) => <li key={x.nombre}>{x.nombre} · {importe(x.suma)}</li>)}
      </ul>
      {esRcg && <p className="text-[0.72rem] text-slate-500 mt-3"><strong>Deducible:</strong> {cot.deducible}</p>}
    </SectionCard>
  );
}

/** Emisión del plan por el partner patrimonial (mismo flujo que Emisión). Solo QA y con VITE_RCG_PLANES_EMITIR=1. */
function EmitirPlan({ docs }: { docs: DocumentoRcg[] }) {
  const s = useCotizacionStore();
  const prm = useParametrosStore((p) => p.rcg);
  const { planes, emitiendo, emision, error, emitir } = usePlanesStore();
  const [acepta, setAcepta] = useState(false);
  const [pep, setPep] = useState(false);
  const habilitada = import.meta.env.VITE_RCG_PLANES_EMITIR === '1';
  const plan = planes.find((p) => p.cplan === s.planSel);
  const cobCot = useCotizacionCoberturas();
  const { comun: c, contrato: k, rcg } = s;
  const faltaRepresentante = [
    ...faltantesRepresentante(c.tipoDoc, { nombre: c.representanteNombre, cedula: c.representanteCedula }),
    // Teléfono y dirección del tomador y del asegurado distinto: obligatorios para emitir (R-102267).
    ...faltantesContacto(contactoEmisionDe(c)),
  ];

  const emitirAhora = async () => {
    if (!plan) return;
    const prima = cobCot ? cobCot.cot.prima_total : plan.prima;
    const aviso = `Se emitirá en Sis2000 QA ${plan.nombre} (${plan.cplan}) por USD ${importe(prima)} a nombre de ${c.asegurado}. `
      + 'El recibo queda pendiente de cobro. ¿Continuar?';
    if (!window.confirm(aviso)) return;
    const cproductor = productorActual();
    if (cobCot) {
      if (!cobCot.valida) { toast.error("Revisa las coberturas", "Vuelve al paso de cotización: hay sumas fuera de rango o sin tasa."); return; }
      const r = await emitir(armarEmisionCoberturas({
        cramo: plan.cramo, cplan: plan.cplan, cot: cobCot.cot, tipoDoc: c.tipoDoc, documento: c.documento, nombre: c.asegurado,
        apellido: esPersonaNatural(c.tipoDoc) ? c.apellido : '', correo: c.correo, telefono: c.telefono, direccion: c.ubicacion, direccionPersona: c.direccion,
        bien: rcg.actividadEspecifica, apartamento: Number(c.apartamento) || undefined, cproductor,
        datosBien: datosBienContrato(k), asegurado: aseguradoDe(c), beneficiarioFinal: bfDeComun(c),
      }), 'coberturas');
      if (r) toast.success('Póliza emitida en QA', `${r.cnpoliza} · recibo ${r.cnrecibo || '—'}`);
      return;
    }
    const clase = prm.clases[rcg.clase];
    const r = await emitir(armarEmisionPlan({
      plan, tipoDoc: c.tipoDoc, documento: c.documento, nombre: c.asegurado,
      apellido: esPersonaNatural(c.tipoDoc) ? c.apellido : '', correo: c.correo, telefono: c.telefono, direccion: c.ubicacion, direccionPersona: c.direccion,
      bien: [
        c.asegurado,
        c.ubicacion,
        plan.cramo === RAMO_RCG ? [clase?.etiqueta, rcg.indole].filter(Boolean).join(' · ') : '',
        [rcg.actividadEspecifica, k.esContrato ? `Contrato ${k.numero}: ${k.objeto} (coasegurado ${k.coasegurado})` : ''].filter(Boolean).join(' · '),
      ],
      pep, cproductor, asegurado: aseguradoDe(c), beneficiarioFinal: bfDeComun(c),
    }));
    if (r) toast.success('Póliza emitida en QA', `${r.cnpoliza} · recibo ${r.cnrecibo || '—'}`);
  };

  if (emision) {
    return (
      <PolizaEmitida emision={emision} prima={plan ? `USD ${importe(cobCot ? cobCot.cot.prima_total : plan.prima)}` : undefined} docs={docs} producto={plan?.nombre}
        solicitud={plan ? { cramo: plan.cramo, referencia: `Según plan ${plan.cplan}`, moneda: 'USD', coberturas: [], cproductor: productorActual() } : undefined} />
    );
  }

  return (
    <FranjaEmitir titulo="Emitir en Sis2000 QA" descripcion={cobCot ? 'Cobertura por cobertura (nest-api riesgos-generales/emision).' : 'Partner patrimonial de nest-api (el mismo de Emisión).'}
      habilitada={habilitada} emitiendo={emitiendo}>
      <div className="space-y-3">
        <Casilla checked={pep} onChange={setPep}>El tomador es persona políticamente expuesta (PEP).</Casilla>
        <RepresentanteDelTomador />
        <Casilla checked={acepta} onChange={setAcepta}>El tomador declara que la información es veraz y acepta los Términos y Condiciones.</Casilla>
        <RequisitosEmision acepta={acepta} />
        {error && <Aviso tono="error">{error}</Aviso>}
        <div className="flex flex-wrap items-center gap-3">
          <Button variant="primary" size="lg" disabled={!habilitada || !acepta || !plan || emitiendo || faltaRepresentante.length > 0} onClick={() => void emitirAhora()}
            title={faltaRepresentante.join(' ') || undefined}>
            {emitiendo ? <Loader2 size={15} className="animate-spin" /> : <FileCheck2 size={15} />}
            {emitiendo ? 'Emitiendo…' : 'Emitir en Sis2000 QA'}
          </Button>
          {emitiendo && <div className="w-full"><CargaMarca compacto mensaje="Emitiendo la póliza. No cierres esta ventana…" /></div>}
          <p className="text-[0.78rem] text-slate-500 max-w-md">
            {habilitada
              ? 'Opción de prueba: la póliza queda con el recibo pendiente de cobro. Antes de producción debe pasar por Pagos.'
              : 'Para probar: VITE_RCG_PLANES_EMITIR=1 en .env.local (con NEST_API_URL de QA) y reiniciar npm run dev.'}
          </p>
        </div>
      </div>
    </FranjaEmitir>
  );
}

/**
 * Franja de la emisión directa de prueba: abre su formulario (plan contenedor, representante legal, aceptación) en una
 * hoja. El formulario lo arma quien la usa, así que su estado no se pierde al cerrarla.
 */
function FranjaEmitir({ titulo, descripcion, habilitada, emitiendo, children }: {
  titulo: string; descripcion?: string; habilitada: boolean; emitiendo: boolean; children: ReactNode;
}) {
  const [abierta, setAbierta] = useState(false);
  return (
    <>
      <div className="fin__emitir" {...entra(7)}>
        <span className="lm-icono !w-10 !h-10">{habilitada ? <FileCheck2 size={18} /> : <Lock size={18} />}</span>
        <p className="min-w-0 flex-1"><strong>{titulo}</strong><span>Emisión directa de prueba: el recibo queda pendiente de cobro.</span></p>
        <span className="lm-chip lm-chip--ambar">{habilitada ? 'Solo QA' : 'Deshabilitada'}</span>
        <Button variant="secondary" onClick={() => setAbierta(true)}>
          {emitiendo ? <Loader2 size={15} className="animate-spin" /> : <FileCheck2 size={15} />} {emitiendo ? 'Emitiendo…' : 'Emitir…'}
        </Button>
      </div>
      <Hoja ancho="lg" abierta={abierta} onCerrar={() => setAbierta(false)} titulo={titulo} descripcion={descripcion}>{children}</Hoja>
    </>
  );
}

/**
 * Póliza emitida (pantalla corta): éxito con el número de póliza y acciones grandes; el detalle, la solicitud, los
 * condicionados y el envío por correo se abren en hojas. `prima`: prima total ya formateada con su moneda (la misma que
 * se mandó a emitir). `docs`: condicionado y anexos de las coberturas (ramo 28); se envían por correo con la póliza.
 */
function PolizaEmitida({ emision, prima, docs = [], producto = 'Responsabilidad Civil', solicitud }: {
  emision: ResultadoEmision; prima?: string; docs?: DocumentoRcg[]; producto?: string;
  /** Ramo 27 / 28 / 37: datos para la solicitud de seguro llena que acompaña a la póliza. */
  solicitud?: SolicitudEmision;
}) {
  const estado = useCotizacionStore();
  const [fecha] = useState(() => new Date());
  const [detalle, setDetalle] = useState(false);
  const datosSolicitud = useMemo(
    () => (solicitud ? solicitudDeAsistente(estado, { ...solicitud, cnpoliza: emision.cnpoliza, fecha }) : null),
    [solicitud?.cramo, solicitud?.referencia, emision.cnpoliza, fecha], // eslint-disable-line react-hooks/exhaustive-deps
  );
  return (
    <>
      <BannerExito compacto titulo="Póliza emitida" detalle={producto} polizas={[{ etiqueta: 'N.º de póliza', numero: emision.cnpoliza }]} />
      <EmitidoPor />
      <Acciones>
        {emision.urlpoliza && <Accion i={1} principal Icon={Download} titulo="Descargar póliza" detalle="Ver y descargar el PDF" href={emision.urlpoliza} />}
        {datosSolicitud && <SolicitudesParaFirmar i={2} solicitudes={[datosSolicitud]} />}
        {docs.length > 0 && <CondicionadosAccion i={3} docs={docs} />}
        <EnviarPolizaCorreo i={4} emision={emision} prima={prima} docs={docs} producto={producto} solicitud={datosSolicitud} />
        <Accion i={5} Icon={FileCheck2} titulo="Detalle de la póliza" detalle={`Recibo ${emision.cnrecibo || '—'} · pendiente de cobro`} onClick={() => setDetalle(true)} />
      </Acciones>
      <Hoja abierta={detalle} onCerrar={() => setDetalle(false)} titulo={MODO_CLIENTE ? 'Póliza emitida' : 'Póliza emitida en Sis2000 QA'} descripcion={producto}>
        <div className="grid grid-cols-2 gap-x-5 gap-y-5">
          <Dato label="N.º de póliza">{emision.cnpoliza}</Dato>
          <Dato label="Prima total">{prima}</Dato>
          <Dato label="N.º de recibo">{emision.cnrecibo}</Dato>
          <Dato label="Documento">
            {emision.urlpoliza
              ? <a className="text-[#2E6DBF] font-semibold inline-flex items-center gap-1" href={emision.urlpoliza} target="_blank" rel="noreferrer">Ver póliza <ExternalLink size={12} /></a>
              : '—'}
          </Dato>
        </div>
        <p className="lm-ayuda mt-4">{MODO_CLIENTE ? 'Recibo pendiente de cobro.' : 'Recibo pendiente de cobro en Sis2000.'}</p>
      </Hoja>
    </>
  );
}


/**
 * PDF de la póliza o del recibo desde Sis2000; si el servidor no lo deja descargar (CORS, tiempo), el correo lleva solo el
 * enlace. El tiempo límite cubre también la lectura del cuerpo (un PDF grande o lento no deja el envío colgado).
 */
async function descargarPdfPoliza(url: string): Promise<Uint8Array | null> {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(25000) });
    if (!res.ok) return null;
    const b = new Uint8Array(await res.arrayBuffer());
    // %PDF
    return b.length > 4 && b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46 ? b : null;
  } catch {
    return null;
  }
}

/** Correo de la póliza al tomador: póliza (PDF o enlace) + condicionado y anexos con la constancia. Admin decide y confirma. */
/**
 * `tomador`: datos del tomador cuando no vienen del asistente (cotización guardada en Nexus). `urlRecibo`: ingreso de
 * caja del recibo ya cobrado; se adjunta como Recibo_<n>.pdf. El envío automático de la póliza pagada lo hace Nexus.
 */
export function EnviarPolizaCorreo({ emision, prima, docs, producto, tomador, asegurado, urlRecibo, solicitud, anexo = [], i = 0, etiqueta }: {
  /** Orden de entrada y título de la acción (varias pólizas: una acción por póliza). */
  i?: number; etiqueta?: string;
  emision: ResultadoEmision; prima?: string; docs: DocumentoRcg[]; producto: string;
  tomador?: { correo: string; nombre: string; rif: string }; urlRecibo?: string | null;
  /** Asegurado distinto del tomador (iTop R-101155) de la cotización guardada; sin `tomador` sale del asistente. */
  asegurado?: { nombre: string; rif: string };
  /** Solicitud de seguro de esta póliza: va adjunta en PDF, llena y lista para firmar. */
  solicitud?: DatosSolicitud | null;
  /** Anexo de Emisión de esta póliza (RCG / RCP / RCE): va primero en el PDF de condicionado y anexos. */
  anexo?: DatosAnexoEmision[];
}) {
  const comun = useCotizacionStore((x) => x.comun);
  const t = tomador ?? { correo: comun.correo, nombre: comun.asegurado, rif: rifCompleto(comun) };
  const delAsistente = tomador ? undefined : aseguradoDe(comun);
  const otroAseg = asegurado ?? (delAsistente ? { nombre: nombreAsegurado(delAsistente), rif: rifAsegurado(delAsistente) } : undefined);
  const [abierta, setAbierta] = useState(false);
  const [correo, setCorreo] = useState(t.correo.trim());
  const [estado, setEstado] = useState<EstadoEnvio>('editando');
  const [mensaje, setMensaje] = useState('');
  const valido = correoValido(correo);
  const ocupado = estado === 'enviando';

  const enviar = async () => {
    setEstado('enviando');
    try {
      let poliza: AdjuntoPdf | null = null;
      let recibo: AdjuntoPdf | null = null;
      let anexos: AdjuntoPdf | null = null;
      if (emision.urlpoliza || urlRecibo) {
        setMensaje(urlRecibo ? 'Descargando la póliza y el recibo…' : 'Descargando la póliza…');
        const [pdfPoliza, pdfRecibo] = await Promise.all([
          emision.urlpoliza ? descargarPdfPoliza(emision.urlpoliza) : null,
          urlRecibo ? descargarPdfPoliza(urlRecibo) : null,
        ]);
        if (pdfPoliza) poliza = { pdf: pdfPoliza, nombreArchivo: `Poliza_${emision.cnpoliza}.pdf` };
        if (pdfRecibo) recibo = { pdf: pdfRecibo, nombreArchivo: `Recibo_${emision.cnrecibo || emision.cnpoliza}.pdf` };
      }
      if (docs.length || anexo.length) {
        setMensaje('Armando el condicionado y los anexos…');
        const { cargarCondicionados } = await import('../pdf/condicionadosRcg');
        const { cargarLogoRcg, generarPdfAnexosPoliza, nombreArchivoAnexos } = await import('../pdf/cotizacionRcgPdf');
        const { cargarAssetsAnexo } = await import('../pdf/anexoEmision');
        const [condicionados, logo, assets] = await Promise.all([cargarCondicionados(docs), cargarLogoRcg(), anexo.length ? cargarAssetsAnexo() : null]);
        const pdf = await generarPdfAnexosPoliza({ cnpoliza: emision.cnpoliza, asegurado: t.nombre, rif: t.rif, fecha: new Date(), aseguradoDistinto: otroAseg }, condicionados, logo,
          assets ? { datos: anexo, assets } : undefined);
        anexos = { pdf, nombreArchivo: nombreArchivoAnexos(emision.cnpoliza, otroAseg?.nombre || t.nombre) };
      }
      let pdfSolicitud: AdjuntoPdf | null = null;
      if (solicitud) {
        setMensaje('Llenando la solicitud para firmar…');
        try {
          const { generarSolicitud } = await import('../solicitudes/generar');
          const g = await generarSolicitud(solicitud);
          pdfSolicitud = { pdf: g.pdf, nombreArchivo: g.nombrePdf };
        } catch {
          pdfSolicitud = null; // Sin la solicitud el correo de la póliza sale igual (se puede descargar aparte).
        }
      }
      // Si pasan del tope del correo quedan por prioridad anexos, solicitud, póliza y recibo; la póliza va además como botón.
      const adjuntos = adjuntosQueCaben({ poliza, recibo, anexos, solicitud: pdfSolicitud });
      const sinPdfPoliza = !!emision.urlpoliza && !adjuntos.includes(poliza as AdjuntoPdf);
      setMensaje('Enviando…');
      const { enviarPolizaPorCorreo } = await import('../api/correo');
      await enviarPolizaPorCorreo({
        correo, nombre: t.nombre, cnpoliza: emision.cnpoliza, cnrecibo: emision.cnrecibo, producto, prima,
        urlpoliza: emision.urlpoliza || undefined, adjuntos, conSolicitud: !!pdfSolicitud && adjuntos.includes(pdfSolicitud),
      });
      setEstado('enviado');
      const que = [adjuntos.length ? `${adjuntos.length} adjunto${adjuntos.length > 1 ? 's' : ''}` : '', sinPdfPoliza ? 'la póliza como enlace' : ''].filter(Boolean).join(' y ');
      setMensaje(`Póliza ${emision.cnpoliza} enviada a ${correo.trim().toLowerCase()}${que ? ` (${que})` : ''}.`);
      toast.success('Póliza enviada por correo', `${emision.cnpoliza} → ${correo.trim().toLowerCase()}`);
    } catch (e) {
      setEstado('error');
      setMensaje(e instanceof Error ? e.message : String(e));
      toast.error('No se pudo enviar la póliza', e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <>
      <Accion i={i} Icon={Mail} titulo={etiqueta ?? 'Enviar por correo'} onClick={() => setAbierta(true)} estado={estado === 'enviado' ? 'exito' : 'reposo'}
        detalle={estado === 'enviado' ? `Enviada a ${correo.trim().toLowerCase()}` : ocupado ? mensaje : estado === 'error' ? 'No se pudo enviar: inténtalo de nuevo' : docs.length || anexo.length ? 'Póliza, condicionado y anexos al tomador' : 'La póliza, al correo del tomador'} />
      <Hoja abierta={abierta} onCerrar={() => setAbierta(false)} titulo="Enviar póliza y anexos por correo"
        descripcion={(docs.length ? 'Póliza + anexo de emisión, condicionado general y particular, anexos de las coberturas y constancia de recepción.' : anexo.length ? 'Póliza + anexo de emisión.' : 'Póliza emitida (este ramo no tiene anexos de cobertura cargados).')
          + (solicitud ? ' Incluye la solicitud de seguro llena, para firmar.' : '')}>
        <div className="grid gap-4">
          <p className="lm-sub">Póliza {emision.cnpoliza}</p>
          <Field label="Correo del tomador" error={correo && !valido ? 'Introduce un correo electrónico válido.' : undefined}
            hint="Precargado con el correo del tomador; puedes cambiarlo.">
            <Input type="email" value={correo} maxLength={150} disabled={ocupado}
              onChange={(e) => { setCorreo(e.target.value); if (!ocupado) setEstado('editando'); }} placeholder="correo@empresa.com" />
          </Field>
          {estado === 'confirmando' && (
            <p className="text-[0.9rem] text-slate-700">
              ¿Enviar la póliza <strong>{emision.cnpoliza}</strong>{docs.length ? ` con ${docs.length} documentos (condicionado y anexos)` : ''} a <strong>{correo.trim().toLowerCase()}</strong>?
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            {estado === 'confirmando' ? (
              <>
                <Button variant="primary" onClick={() => void enviar()}><Send size={14} /> Sí, enviar</Button>
                <Button variant="ghost" onClick={() => setEstado('editando')}>Cancelar</Button>
              </>
            ) : (
              <Button variant="primary" disabled={!valido || ocupado} onClick={() => setEstado('confirmando')}>
                {ocupado ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
                {ocupado ? 'Enviando…' : estado === 'enviado' ? 'Enviar de nuevo' : 'Enviar póliza y anexos'}
              </Button>
            )}
          </div>
          {mensaje && estado !== 'editando' && estado !== 'confirmando' && (
            estado === 'error'
              ? <Aviso tono="error">{mensaje}</Aviso>
              : estado === 'enviando'
                ? <CargaMarca compacto mensaje={mensaje} />
                : <p role="status" className={`text-[0.9rem] ${estado === 'enviado' ? 'text-emerald-700 font-semibold estado-exito' : 'text-slate-600'}`}>{mensaje}</p>
          )}
        </div>
      </Hoja>
    </>
  );
}


/**
 * Combo: se emite con un plan vigente del ramo como contenedor (moneda, cplan y regla de duplicados de Sis2000) y las
 * coberturas y sumas elegidas (nest-api riesgos-generales/emision, modo combo). Solo QA y con VITE_RCG_PLANES_EMITIR=1.
 */
function EmitirCombo({ numero, docs }: { numero: string; docs: DocumentoRcg[] }) {
  const s = useCotizacionStore();
  const setComun = useCotizacionStore((x) => x.setComun);
  const r = useCotizacionCombo();
  const xramo = useNombreRamo(r?.cramo ?? null);
  const { emitiendo, emision, error, emitir, contenedores, cargandoContenedores, errorContenedores, cargarContenedores } = usePlanesStore();
  const [cplan, setCplan] = useState('');
  const [acepta, setAcepta] = useState(false);
  const habilitada = import.meta.env.VITE_RCG_PLANES_EMITIR === '1';
  const cramo = r?.cramo ?? null;
  const planesRamo = planesContenedor(contenedores ?? [], cramo);
  const { comun: c, rcg } = s;
  // Ramos 27/28/37 (tarifa oficial del cotizador) o primas de Técnico: prima informada, nest-api modo cotizador, no recalcula.
  const oficial = r?.oficial ?? null;
  const informada = !!r && (!!oficial || conPrimaTecnica(r.cot));
  const faltan = [...faltantesRepresentante(c.tipoDoc, { nombre: c.representanteNombre, cedula: c.representanteCedula }), ...faltantesEmisionCombo({
    cramo, cplan, apartamento: c.apartamento, valida: !!r?.valida, documento: c.documento,
    sinTarifa: r ? coberturasSinTarifa(r.catalogo, r.cot) : [],
    primaTotal: r?.cot.prima_total,
    direccion: c.ubicacion, contacto: contactoEmisionDe(c),
    otraMoneda: r ? coberturasOtraMoneda(r.catalogo, r.cot) : [],
  })];

  useEffect(() => { void cargarContenedores(); }, [cargarContenedores]);
  // Un solo plan vigente: se elige solo. Al cambiar de ramo se limpia la elección.
  const unico = planesRamo.length === 1 ? planesRamo[0].cplan : '';
  useEffect(() => { setCplan(unico); }, [cramo, unico]);

  if (emision) {
    return (
      <PolizaEmitida emision={emision} prima={r ? `${r.moneda} ${importe(r.cot.prima_total)}` : undefined} docs={docs} producto={`combo de coberturas de ${xramo}`}
        solicitud={r ? { cramo: r.cramo, referencia: `Según cotización N° ${numero}`, moneda: r.moneda, coberturas: [], cproductor: productorActual() } : undefined} />
    );
  }
  if (!r) return null;

  const emitirAhora = async () => {
    const plan = planesRamo.find((p) => p.cplan === cplan);
    const aviso = `Se emitirá en Sis2000 QA el combo de ${xramo} con el plan contenedor ${plan?.xplan ?? cplan} (${cplan}) `
      + `por ${r.moneda} ${importe(r.cot.prima_total)} (${oficial ? 'prima con la tarifa oficial del cotizador; nest-api no la recalcula' : informada ? 'prima con la tarifa de Técnico; nest-api no la recalcula' : 'nest-api recalcula la prima'}) a nombre de ${c.asegurado}. El recibo queda pendiente de cobro. ¿Continuar?`;
    if (!window.confirm(aviso)) return;
    const datos = {
      cramo: r.cramo, cplan, cot: r.cot, catalogo: r.catalogo, tipoDoc: c.tipoDoc, documento: c.documento, nombre: c.asegurado,
      apellido: esPersonaNatural(c.tipoDoc) ? c.apellido : '', correo: c.correo, telefono: c.telefono, direccion: c.ubicacion, direccionPersona: c.direccion,
      bien: rcg.actividadEspecifica || c.asegurado, apartamento: pideUnidad(r.cramo) ? Number(c.apartamento) || undefined : undefined,
      cproductor: productorActual(), datosBien: datosBienContrato(s.contrato), asegurado: aseguradoDe(c), beneficiarioFinal: bfDeComun(c),
    };
    const em = await emitir(informada ? armarEmisionComboInformada({ ...datos, ncotizacion: numero.replace(/^RCG/, 'COMBO'), ...(oficial ? { cotizador: oficial.cotizador } : {}) }) : armarEmisionCombo(datos), 'coberturas');
    if (em) toast.success('Póliza emitida en QA', `${em.cnpoliza} · recibo ${em.cnrecibo || '—'}`);
  };

  return (
    <FranjaEmitir titulo="Emitir el combo en Sis2000 QA" descripcion="Un plan vigente del ramo hace de contenedor; la póliza lleva las coberturas y sumas del combo (nest-api riesgos-generales/emision)." habilitada={habilitada} emitiendo={emitiendo}>
      <div className="space-y-3">
        <div className="grid sm:grid-cols-3 gap-4">
          <Field label="Plan contenedor" full
            hint="Aporta la moneda y el código de plan de la póliza. Sis2000 no permite dos pólizas vigentes del mismo asegurado y plan."
            error={errorContenedores ?? (contenedores && !planesRamo.length ? `El ramo ${xramo} no tiene planes vigentes en Sis2000: hay que crear uno para poder emitir.` : undefined)}>
            <Select value={cplan} onChange={(e) => setCplan(e.target.value)} disabled={cargandoContenedores || !planesRamo.length}>
              <option value="">{cargandoContenedores ? 'Cargando planes…' : 'Elige el plan'}</option>
              {planesRamo.map((p) => <option key={p.cplan} value={p.cplan}>{p.cplan} · {p.xplan}</option>)}
            </Select>
          </Field>
          {pideUnidad(cramo) && (
            <Field label="N.º de apartamento / unidad" hint="Obligatorio en este ramo: Sis2000 identifica la póliza por cédula + plan + unidad.">
              <Input inputMode="numeric" maxLength={6} value={c.apartamento} onChange={(e) => setComun({ apartamento: e.target.value.replace(/\D/g, '') })} placeholder="Ej. 52" />
            </Field>
          )}
        </div>
        <RepresentanteDelTomador />
        <Casilla checked={acepta} onChange={setAcepta}>El tomador declara que la información es veraz y acepta los Términos y Condiciones.</Casilla>
        <RequisitosEmision acepta={acepta} />
        {error && <Aviso tono="error">{error}</Aviso>}
        <div className="flex flex-wrap items-center gap-3">
          <Button variant="primary" size="lg" disabled={!habilitada || !acepta || faltan.length > 0 || emitiendo} onClick={() => void emitirAhora()}
            title={faltan.join(' ') || undefined}>
            {emitiendo ? <Loader2 size={15} className="animate-spin" /> : <FileCheck2 size={15} />}
            {emitiendo ? 'Emitiendo…' : 'Emitir en Sis2000 QA'}
          </Button>
          {emitiendo && <div className="w-full"><CargaMarca compacto mensaje="Emitiendo la póliza. No cierres esta ventana…" /></div>}
          <p className="text-[0.78rem] text-slate-500 max-w-md">
            {!habilitada
              ? 'Para probar: VITE_RCG_PLANES_EMITIR=1 en .env.local (con NEST_API_URL de QA) y reiniciar npm run dev.'
              : faltan.length ? faltan.join(' ') : informada
                ? `Opción de prueba con la ${oficial ? `tarifa oficial del cotizador ${oficial.cotizador.toUpperCase()}` : 'tarifa de Técnico'}: la póliza queda con el recibo pendiente de cobro. En nest-api: RIESGOS_GENERALES_EMISION_COTIZADOR=true, el ramo en RIESGOS_GENERALES_COTIZADOR_RAMOS y la key con emissions:riesgos-generales-prima.`
                : 'Opción de prueba: la póliza queda con el recibo pendiente de cobro. El ramo debe estar habilitado en nest-api (RIESGOS_GENERALES_RAMOS_EMISION).'}
          </p>
        </div>
      </div>
    </FranjaEmitir>
  );
}

/** Combo de coberturas: coberturas y sumas; la prima de cada una solo con la vista técnica. */
function ResumenCombo() {
  const r = useCotizacionCombo();
  const xramo = useNombreRamo(r?.cramo ?? null);
  const actividad = useCotizacionStore((x) => x.rcg.actividadEspecifica);
  const vistaTecnica = useParametrosStore((p) => p.vistaTecnica);
  if (!r) return <Aviso tono="error">No hay combo cotizado: vuelve al paso de cotización.</Aviso>;
  const { cot, moneda } = r;
  const m = (n: number) => `${moneda} ${importe(n)}`;

  return (
    <SectionCard title={`Combo de coberturas · ${xramo}`} description={actividad} Icon={ShieldCheck} statusLabel={`Ramo ${r.cramo}`}>
      <div className="grid sm:grid-cols-3 gap-4 mb-4">
        <Dato label="Suma asegurada">{m(cot.suma_asegurada)}</Dato>
        <Dato label="Prima total">{m(cot.prima_total)}</Dato>
        <Dato label="Coberturas">{String(cot.coberturas.length)}</Dato>
      </div>
      <ul className="text-[0.78rem] text-slate-600 grid sm:grid-cols-2 gap-x-6 gap-y-0.5 list-disc pl-5">
        {cot.coberturas.map((x) => <li key={x.ccober}>{x.nombre} · {importe(x.suma)}{vistaTecnica && ` · prima ${importe(x.prima)}`}</li>)}
      </ul>
    </SectionCard>
  );
}

function ResumenRcg() {
  const rcg = useCotizacionStore((s) => s.rcg);
  // El descuento y las tasas solo se muestran a perfiles técnicos; el cliente ve la prima final.
  const vistaTecnica = useParametrosStore((p) => p.vistaTecnica);
  const cot = useCotizacionRcg();
  const m = (n: number) => `${rcg.moneda} ${importe(n)}`;
  const elegida = cot.alternativas.find((a) => a.opcion === rcg.opcion) ?? cot.alternativas[0];

  return (
    <>
      <SectionCard title="Responsabilidad Civil General" description={`${rcg.indole} · ${rcg.actividadEspecifica} · tasa ${porcentaje(Number(rcg.tasa))}`} Icon={ShieldCheck}>
        <div className="grid sm:grid-cols-3 gap-3 mb-4">
          {cot.alternativas.map((a) => (
            <div key={a.opcion} className={`rounded-2xl border-[1.5px] p-4 min-w-0 ${a.opcion === elegida?.opcion ? 'border-[#0F1A5A] bg-[#F7F9FF]' : 'border-[#E3E6F0]'}`}>
              <div className="flex items-center justify-between">
                <p className="font-display font-bold text-slate-900">Opción {a.opcion}</p>
                {a.opcion === elegida?.opcion && <Badge tone="indigo">Elegida</Badge>}
              </div>
              <p className="font-display text-[1.4rem] font-bold text-[#0F1A5A] tabular-nums mt-1 whitespace-nowrap">{m(a.prima)}</p>
              <p className="text-[0.78rem] text-slate-500 mt-1">Límite: {m(a.limite)}</p>
              {vistaTecnica && a.descuentoPct != null && a.tasaInicial != null && a.tasaAplicada != null && (
                <p className="text-[0.72rem] text-slate-500 mt-1">Descuento {porcentaje(a.descuentoPct)}: tasa {porcentaje(a.tasaInicial)} → {porcentaje(Number(a.tasaAplicada.toFixed(5)))}</p>
              )}
            </div>
          ))}
        </div>
        <TablaCoberturas cot={cot} elegida={elegida?.opcion} />
        <p className="text-[0.72rem] text-slate-500 mt-3"><strong>Deducible:</strong> {cot.deducible}</p>
        {cot.notaIgtf && <p className="text-[0.72rem] text-slate-500 mt-1">No incluye el 3 % del IGTF; tómelo en cuenta al pagar la prima.</p>}
      </SectionCard>
      <SectionCard title="Condiciones especiales" Icon={Stamp}>
        <ul className="list-disc pl-5 space-y-1 text-[0.82rem] text-slate-700">
          {cot.condiciones.map((x) => <li key={x}>{x}</li>)}
        </ul>
      </SectionCard>
    </>
  );
}

function ResumenRc() {
  const cot = useCotizacionRc();
  const vistaTecnica = useParametrosStore((p) => p.vistaTecnica);
  const m = (n: number) => `${cot.simbolo} ${importe(n)}`;

  return (
    <>
      {cot.resultados.map((r) => (
        <SectionCard key={r.k} title={NOMBRES[r.k]} description={r.riesgo?.[0]} Icon={ShieldCheck}
          statusLabel={r.opcion ? `Opción ${r.opcion}` : undefined}>
          <div className={`grid gap-4 ${MODO_CLIENTE ? 'sm:grid-cols-3' : 'sm:grid-cols-4'}`}>
            {/* Vista cliente: sin tasas ni porcentajes. */}
            {!MODO_CLIENTE && <Dato label="Tasa final">{porcentaje(r.tasaEfectiva)}</Dato>}
            <Dato label="Límite por trabajador">{m(r.limites[0])}</Dato>
            <Dato label="Dos o más trabajadores">{m(r.limites[1])}</Dato>
            <Dato label="Por evento / año póliza">{m(r.limites[2])}</Dato>
          </div>
          {/* Desglose de prima por opción: solo perfiles técnicos (este resumen es el que se imprime para el cliente). */}
          {vistaTecnica && r.opciones && (
            <div className="overflow-x-auto rounded-xl border border-slate-200 mt-4">
              <table className="w-full text-[0.78rem]">
                <thead className="bg-slate-50 text-slate-600">
                  <tr><th className="text-left font-bold px-3 py-2">Concepto</th>{r.opciones.map((o) => <th key={o.id} className="text-right font-bold px-3 py-2">Opción {o.id}</th>)}</tr>
                </thead>
                <tbody>
                  {([
                    ...(r.opciones.some((o) => o.descuentoPct) ? [['Descuento por suma (% sobre la tasa)', (o) => o.descuentoPct ?? 0] as [string, (o: NonNullable<typeof r.opciones>[number]) => number]] : []),
                    ['Prima básica', (o) => o.primaBasica],
                    ['Ajuste', (o) => o.ajuste],
                    ['Coberturas adicionales', (o) => o.primaOpcionales],
                    ['Ajuste a mínimo / diferenciación', (o) => o.ajusteMinimo + o.diferenciacion],
                    ['Prima', (o) => o.prima],
                  ] as [string, (o: NonNullable<typeof r.opciones>[number]) => number][]).map(([t, f]) => (
                    <tr key={t} className={`border-t border-slate-100 ${t === 'Prima' ? 'font-bold' : ''}`}>
                      <td className="px-3 py-1.5">{t}</td>
                      {r.opciones!.map((o) => <td key={o.id} className="px-3 py-1.5 text-right tabular-nums">{importe(f(o))}</td>)}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {r.nota && <p className="text-[0.72rem] text-slate-500 mt-3">{r.nota}</p>}
        </SectionCard>
      ))}
      <TotalRc total={m(cot.total)} detalle={`Nómina anual ${m(cot.nomina)}`} />
    </>
  );
}


/** Requisitos de la emisión directa: representante legal (tomador J/G) y aceptación. Solo muestra; la regla es la del botón. */
function RequisitosEmision({ acepta }: { acepta: boolean }) {
  const c = useCotizacionStore((x) => x.comun);
  const juridico = esJuridico(c.tipoDoc);
  return (
    <div className="rounded-xl border border-[#E3E6F0] bg-[#F1F3FA] p-4">
      <Requisitos titulo="Para emitir" items={[
        ...(juridico ? [{ ok: faltantesRepresentante(c.tipoDoc, { nombre: c.representanteNombre, cedula: c.representanteCedula }).length === 0, texto: 'Representante legal: nombre y cédula' }] : []),
        { ok: acepta, texto: 'Declaración de veracidad y Términos y Condiciones aceptados' },
      ]} />
    </div>
  );
}

/** RCG (ramo 28): emite la opción elegida con su prima; plan contenedor sugerido PLANI / PLANII / PLAN3 si está vigente. */
function EmitirRcg({ numero, onEmitida }: { numero: string; onEmitida?: () => void }) {
  const rcg = useCotizacionStore((x) => x.rcg);
  const cot = useCotizacionRcg();
  const catalogo = usePlanesStore((p) => p.catalogos[RAMOS_RC.rcg]?.coberturas ?? null);
  const cuotas = useCotizacionStore((x) => cuotasDe(x.comun.frecuencia));
  const opcion = (cot.alternativas.find((a) => a.opcion === rcg.opcion) ?? cot.alternativas[0])?.opcion;
  const emision = opcion ? coberturasRcg(cot, opcion, rcg.moneda, catalogo, cuotas) : null;
  return (
    <EmitirInformada titulo={`Emitir RCG en Sis2000 QA${opcion ? ` · opción ${opcion}` : ''}`} emision={emision}
      valida={!Object.keys(cot.errores).length && !!emision} ncotizacion={numero} moneda={rcg.moneda}
      sugerido={opcion ? PLAN_RCG_POR_OPCION[opcion] : undefined}
      bien={[rcg.indole, rcg.actividadEspecifica].filter(Boolean).join(' · ')}
      docs={documentosRcg(cot.coberturas.map((x) => x.nombre), rcg.moneda)} producto="Responsabilidad Civil General"
      coberturasSolicitud={cot.coberturas.map((x) => x.nombre)} onEmitida={onEmitida} />
  );
}

/** RCP (ramo 27) y RCE (ramo 37): una póliza por producto cotizado, con la opción elegida (USD/EUR) o la prima en Bs. */
function EmitirRcpRce({ numero, onEmitida }: { numero: string; onEmitida?: () => void }) {
  const cot = useCotizacionRc();
  const rc = useCotizacionStore((x) => x.rc);
  const catalogos = usePlanesStore((p) => p.catalogos);
  const cuotas = useCotizacionStore((x) => cuotasDe(frecuenciaConVigencia(x.comun.frecuencia, mesesDeVigencia(x.contrato))));
  return (
    <>
      {cot.resultados.map((r) => {
        const cotizador = r.k === 'p' ? 'rcp' : 'rce';
        const emision = coberturasRc(r, rc.moneda, catalogos[RAMOS_RC[cotizador]]?.coberturas ?? null, cuotas);
        return (
          <EmitirInformada key={r.k} titulo={`Emitir ${NOMBRES[r.k]} en Sis2000 QA${r.opcion ? ` · opción ${r.opcion}` : ''}`}
            emision={emision} valida={!cot.errores.length} ncotizacion={numero.replace(/^RCG/, cotizador.toUpperCase())}
            moneda={cot.simbolo} bien={[rc.indole, r.riesgo?.[0]].filter(Boolean).join(' · ')} producto={NOMBRES[r.k]}
            coberturasSolicitud={adicionalesRc(rc, r.k)} onEmitida={onEmitida} />
        );
      })}
    </>
  );
}

/**
 * Emisión con la prima del cotizador (nest-api riesgos-generales/emision, modo cotizador): Sis2000 no tiene tarifa en
 * estos ramos, la aplica Técnico. Solo QA y con VITE_RC_EMITIR=1. Las coberturas salen de tarifas/data/mapeo-sis2000.ts.
 */
function EmitirInformada({ titulo, emision, valida, ncotizacion, moneda, sugerido, bien, docs = [], producto, coberturasSolicitud = [], onEmitida }: {
  /** Solo presentación: avisa a la pantalla que ya hay una póliza emitida. */
  onEmitida?: () => void;
  titulo: string; emision: CoberturasEmision | null; valida: boolean; ncotizacion: string; moneda: string; sugerido?: string; bien: string;
  /** Coberturas adicionales que se marcan en la solicitud de seguro. */
  coberturasSolicitud?: string[];
  /** Condicionado y anexos que acompañan a la póliza (RCG). */
  docs?: DocumentoRcg[]; producto?: string;
}) {
  const c = useCotizacionStore((x) => x.comun);
  const contrato = useCotizacionStore((x) => x.contrato);
  const setComun = useCotizacionStore((x) => x.setComun);
  const contenedores = usePlanesStore((p) => p.contenedores);
  const cargandoContenedores = usePlanesStore((p) => p.cargandoContenedores);
  const errorContenedores = usePlanesStore((p) => p.errorContenedores);
  const cargarContenedores = usePlanesStore((p) => p.cargarContenedores);
  const cargarCatalogo = usePlanesStore((p) => p.cargarCatalogo);
  const cramo = emision?.cramo ?? null;
  const catalogo = usePlanesStore((p) => (cramo == null ? undefined : p.catalogos[cramo]));
  const vistaTecnica = useParametrosStore((p) => p.vistaTecnica);
  const [cplan, setCplan] = useState('');
  const [acepta, setAcepta] = useState(false);
  const [emitiendo, setEmitiendo] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resultado, setResultado] = useState<ResultadoEmision | null>(null);
  const habilitada = import.meta.env.VITE_RC_EMITIR === '1';
  const planesRamo = planesContenedor(contenedores ?? [], cramo);
  const xramo = useNombreRamo(cramo);
  // Frecuencia de pago de la cotización: la póliza se emite por el periodo que compra el pago, con un recibo por su cuota.
  // RCP / RCE: con contrato adjudicado de menos de un año, su vigencia y pago en una sola cuota.
  const meses = !emision || emision.cramo === RAMOS_RC.rcg ? undefined : mesesDeVigencia(contrato);
  const frecuencia = frecuenciaConVigencia(c.frecuencia, meses);
  const cuotas = cuotasDe(frecuencia);

  useEffect(() => { void cargarContenedores(); }, [cargarContenedores]);
  useEffect(() => { if (cramo != null) void cargarCatalogo(cramo); }, [cramo, cargarCatalogo]);
  // Plan sugerido (RCG: PLANI / PLANII / PLAN3 según la opción) o el único vigente del ramo.
  const preferido = planesRamo.find((p) => p.cplan === sugerido)?.cplan ?? (planesRamo.length === 1 ? planesRamo[0].cplan : '');
  useEffect(() => { setCplan(preferido); }, [cramo, preferido]);

  if (resultado) {
    const opcionEmitida = /opción (I{1,3})$/.exec(titulo)?.[1] ?? null;
    return (
      <PolizaEmitida emision={resultado} prima={emision ? `${moneda} ${importe(emision.primaTotal)}` : undefined} docs={docs} producto={producto}
        solicitud={emision ? {
          cramo: emision.cramo, referencia: `Según cotización N° ${ncotizacion}`, moneda, opcion: opcionEmitida, coberturas: coberturasSolicitud,
          actividad: bien, cproductor: productorActual(), frecuencia,
        } : undefined} />
    );
  }

  const faltan = [
    ...(catalogo?.error ? [`No se pudieron verificar las coberturas del ramo en Sis2000: ${catalogo.error}`] : []),
    ...(!catalogo?.coberturas && !catalogo?.error ? ['Verificando las coberturas del ramo en Sis2000…'] : []),
    ...faltantesRepresentante(c.tipoDoc, { nombre: c.representanteNombre, cedula: c.representanteCedula }),
    ...faltantesEmisionRc({ emision, valida, documento: c.documento, cplan, apartamento: c.apartamento, direccion: c.ubicacion, contacto: contactoEmisionDe(c), asegurado: aseguradoDe(c) }),
  ];
  const m = (n: number) => `${moneda} ${importe(n)}`;
  const nombreSis = (ccober: string) => catalogo?.coberturas?.find((x) => x.ccober === ccober)?.nombre;

  const emitirAhora = async () => {
    if (!emision) return;
    const plan = planesRamo.find((p) => p.cplan === cplan);
    const aviso = `Se emitirá en Sis2000 QA (ramo ${emision.cramo}, plan contenedor ${plan?.xplan ?? cplan} (${cplan})) por una prima total de `
      + `${m(emision.primaTotal)}, la que calcula el cotizador (nest-api no la recalcula), a nombre de ${c.asegurado}. `
      + (cuotas > 1
        ? `Pago ${nombreFrecuencia(frecuencia).toLowerCase()}: la póliza sale por ${textoMeses(12 / cuotas)} con un recibo de ${m(primeraCuota(emision.lineas.map((l) => l.prima), cuotas))} (la cuota del periodo), que queda pendiente de cobro. `
        : 'El recibo queda pendiente de cobro. ')
      + '¿Continuar?';
    if (!window.confirm(aviso)) return;
    setEmitiendo(true);
    setError(null);
    try {
      const r = await emitirCoberturas(bodyDePeriodo(armarEmisionInformada({
        cplan, emision, ncotizacion, tipoDoc: c.tipoDoc, documento: c.documento, nombre: c.asegurado,
        apellido: esPersonaNatural(c.tipoDoc) ? c.apellido : '', correo: c.correo, telefono: c.telefono, direccion: c.ubicacion, direccionPersona: c.direccion,
        bien: bien || c.asegurado, apartamento: pideUnidad(emision.cramo) ? Number(c.apartamento) || undefined : undefined,
        cproductor: productorActual(), datosBien: datosBienContrato(contrato), asegurado: aseguradoDe(c), beneficiarioFinal: bfDeComun(c),
        ifrecuencia: frecuencia,
        // La vigencia del contrato adjudicado (RCP / RCE) o el periodo de la frecuencia, igual que la cotización guardada.
        meses: mesesDePoliza(frecuencia, meses),
      })));
      setResultado(r);
      onEmitida?.();
      toast.success('Póliza emitida en QA', `${r.cnpoliza} · recibo ${r.cnrecibo || '—'}`);
      // El periodo sale con un solo recibo (A): un nest-api anterior no devuelve la frecuencia en su respuesta.
      if (cuotas > 1 && r.ifrecuencia !== 'A') {
        toast.error('Revisa la vigencia de la póliza', `nest-api no confirmó la emisión del periodo (pago ${nombreFrecuencia(frecuencia).toLowerCase()}): verifica la vigencia y el recibo en Sis2000.`);
      }
      // La cotización guardada en Nexus queda emitida (recibo pendiente); si falla el aviso, la póliza ya está emitida.
      if (esCodigoOficial(ncotizacion)) {
        const opcion = /opción (I{1,3})$/.exec(titulo)?.[1] as 'I' | 'II' | 'III' | undefined;
        const representante = /^[JG]/i.test(c.tipoDoc) ? { nombre: c.representanteNombre, cedula: c.representanteCedula } : null;
        void registrarEmisionPendiente(ncotizacion, opcion ?? null, { cnpoliza: r.cnpoliza, cnrecibo: r.cnrecibo, urlpoliza: r.urlpoliza }, representante).catch(() => undefined);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setEmitiendo(false);
    }
  };

  return (
    <FranjaEmitir titulo={titulo} descripcion={`Prima del cotizador (en Sis2000 la tarifa de ${xramo || 'este ramo'} la aplica Técnico). Un plan vigente del ramo hace de contenedor.`} habilitada={habilitada} emitiendo={emitiendo}>
      <div className="space-y-3">
        {emision && emision.lineas.length > 0 && (
          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full text-[0.75rem]">
              <thead className="bg-slate-50 text-slate-600">
                <tr>
                  <th className="text-left font-bold px-3 py-1.5">Cobertura del cotizador</th>
                  <th className="text-left font-bold px-3 py-1.5">Sis2000</th>
                  <th className="text-right font-bold px-3 py-1.5">Suma</th>
                  {vistaTecnica && <th className="text-right font-bold px-3 py-1.5">Prima</th>}
                </tr>
              </thead>
              <tbody>
                {emision.lineas.map((l) => (
                  <tr key={`${l.ccober}-${l.concepto}`} className="border-t border-slate-100 align-top">
                    <td className="px-3 py-1.5">{l.concepto}{vistaTecnica && l.ambigua && <p className="text-[0.66rem] text-amber-700">{l.ambigua}</p>}</td>
                    <td className="px-3 py-1.5 tabular-nums">{l.ccober}{nombreSis(l.ccober) ? ` · ${nombreSis(l.ccober)}` : ''}</td>
                    <td className="px-3 py-1.5 text-right tabular-nums">{importe(l.suma)}</td>
                    {vistaTecnica && <td className="px-3 py-1.5 text-right tabular-nums">{importe(l.prima)}</td>}
                  </tr>
                ))}
                <tr className="border-t border-slate-200 font-bold">
                  <td className="px-3 py-1.5" colSpan={vistaTecnica ? 3 : 2}>Prima total</td>
                  <td className="px-3 py-1.5 text-right tabular-nums">{m(emision.primaTotal)}</td>
                </tr>
              </tbody>
            </table>
          </div>
        )}
        <div className="grid sm:grid-cols-3 gap-4">
          <Field label="Plan contenedor" full
            hint="Aporta la moneda y el código de plan de la póliza. Sis2000 no permite dos pólizas vigentes del mismo asegurado y plan."
            error={errorContenedores ?? (contenedores && cramo != null && !planesRamo.length ? `El ramo ${xramo} no tiene planes vigentes en Sis2000: La Mundial debe crear o activar uno para poder emitir.` : undefined)}>
            <Select value={cplan} onChange={(e) => setCplan(e.target.value)} disabled={cargandoContenedores || !planesRamo.length}>
              <option value="">{cargandoContenedores ? 'Cargando planes…' : 'Elige el plan'}</option>
              {planesRamo.map((p) => <option key={p.cplan} value={p.cplan}>{p.cplan} · {p.xplan}</option>)}
            </Select>
          </Field>
          {pideUnidad(cramo) && (
            <Field label="N.º de apartamento / unidad" hint="Obligatorio en este ramo: Sis2000 identifica la póliza por cédula + plan + unidad.">
              <Input inputMode="numeric" maxLength={6} value={c.apartamento} onChange={(e) => setComun({ apartamento: e.target.value.replace(/\D/g, '') })} placeholder="Ej. 1" />
            </Field>
          )}
        </div>
        <RepresentanteDelTomador />
        <Casilla checked={acepta} onChange={setAcepta}>El tomador declara que la información es veraz y acepta los Términos y Condiciones.</Casilla>
        <RequisitosEmision acepta={acepta} />
        {error && <Aviso tono="error">{error}</Aviso>}
        <div className="flex flex-wrap items-center gap-3">
          <Button variant="primary" size="lg" disabled={!habilitada || !acepta || faltan.length > 0 || emitiendo} onClick={() => void emitirAhora()}
            title={faltan.join(' ') || undefined}>
            {emitiendo ? <Loader2 size={15} className="animate-spin" /> : <FileCheck2 size={15} />}
            {emitiendo ? 'Emitiendo…' : 'Emitir en Sis2000 QA'}
          </Button>
          {emitiendo && <div className="w-full"><CargaMarca compacto mensaje="Emitiendo la póliza. No cierres esta ventana…" /></div>}
          <p className="text-[0.78rem] text-slate-500 max-w-md">
            {!habilitada
              ? 'Para probar: VITE_RC_EMITIR=1 en .env.local (con NEST_API_URL de QA) y reiniciar npm run dev.'
              : faltan.length ? faltan.join(' ') : 'Opción de prueba: la póliza queda con el recibo pendiente de cobro. En nest-api: RIESGOS_GENERALES_EMISION_COTIZADOR=true y la key con emissions:riesgos-generales-prima.'}
          </p>
        </div>
      </div>
    </FranjaEmitir>
  );
}
