import { useRef, type ReactNode } from 'react';
import { ArrowLeft, Beef, FolderSearch, HelpCircle, Home, Settings2, ShieldCheck } from 'lucide-react';
import { AuroraBackground } from './AuroraBackground';
import { TopStepper } from './TopStepper';
import { Toaster } from './Toaster';
import { Badge } from './ui/Badge';
import { ResumenLateral } from './ResumenLateral';
import logo from '../assets/logo-la-mundial.png';
import isotipo from '../assets/isotipo-la-mundial.png';
import { SesionSso } from './SesionSso';
import { MODULE_META, MODULE_STEPS } from '../config/module.config';
import { useWizardStore } from '../store/wizardStore';
import { useCotizacionStore } from '../store/cotizacionStore';
import { esPersonalizado, useParametrosStore } from '../store/parametrosStore';
import { toast } from '../store/toastStore';
import { MODO_CLIENTE } from '../config/modoCliente';

const NOMBRE_PRODUCTO = { rcg: 'RC General', rc: 'RC Patronal / Empresarial', planes: 'Planes Sis2000 (prueba)', combo: 'Combo de coberturas' } as const;

const VISTA_PARAMETROS = {
  eyebrow: 'Configuración · Tarifa',
  title: 'Parámetros del cotizador',
  description: 'Rangos de tasa, primas mínimas, factores, topes, sublímites, coberturas y condiciones que usa el cálculo.',
};

const VISTA_PASTORA = {
  eyebrow: 'Emisión · Ramo 25',
  title: 'Pastora: ganado de engorde',
  description: 'Póliza de biomasa ganadera: suma asegurada = kg iniciales × precio por kg. La prima la calcula nest-api.',
};

const VISTA_COTIZACIONES = {
  eyebrow: 'Historial · Exélixi Nexus',
  title: 'Cotizaciones',
  description: 'Busca por código, tomador, fecha o estado; abre el detalle, mándala a pagar o reábrela en el cotizador.',
};

const VISTA_INICIO = {
  eyebrow: 'Responsabilidad Civil',
  title: 'Cotiza y contrata en línea',
  description: 'Haz una cotización nueva o trae la que ya tienes con su código para elegir tu opción y pagar.',
};

const VISTA_CONSULTA = {
  eyebrow: 'Tu cotización',
  title: 'Elige, paga y recibe tu póliza',
  description: 'Revisa las opciones de tu cotización, elige una y paga en línea: la póliza se emite al confirmarse el pago.',
};

/** Link público (COTIZADOR_PUBLICO=1): solo el formulario de Pastora, sin volver al cotizador. */
const SOLO_PASTORA = import.meta.env.VITE_SOLO_PASTORA === '1';

/** Cascarón visual RCV: aurora + progreso + stepper píldora + cabecera + ayuda + toasts. */
export function ModuleShell({ children }: { children: ReactNode }) {
  const step = useWizardStore((s) => s.step);
  const vista = useWizardStore((s) => s.vista);
  const setVista = useWizardStore((s) => s.setVista);
  const producto = useCotizacionStore((s) => s.producto);
  const personalizado = useParametrosStore((s) => esPersonalizado(s));
  // Pastora es una vista aparte como Parámetros: sin stepper del cotizador.
  const pastora = vista === 'pastora';
  // Toda vista que no es el asistente va sin stepper (Parámetros, Pastora, Cotizaciones, portada y cotización guardada).
  const parametros = vista !== 'cotizador';
  const current = pastora ? VISTA_PASTORA : vista === 'parametros' ? VISTA_PARAMETROS : vista === 'cotizaciones' ? VISTA_COTIZACIONES
    : vista === 'inicio' ? VISTA_INICIO : vista === 'consulta' ? VISTA_CONSULTA : MODULE_STEPS.find((s) => s.n === step) ?? MODULE_STEPS[0];

  // Dirección de la transición entre pasos: avanzar entra por la derecha, volver por la izquierda.
  const anterior = useRef(step);
  const dir = step >= anterior.current ? 'lm-paso-der' : 'lm-paso-izq';
  anterior.current = step;
  const conLateral = !parametros && step >= 2 && step <= 4;
  const volver = vista === 'cotizaciones' || vista === 'consulta';

  return (
    <div className="min-h-screen relative">
      <Toaster />
      <AuroraBackground />

      <header className="lm-hero no-imprimir">
        <img src={isotipo} alt="" aria-hidden="true" className="lm-hero__iso" />
        <div className={`lm-wrap pt-6 sm:pt-8 ${parametros ? 'pb-10' : 'pb-24 sm:pb-28'}`}>
          <div className="flex items-center justify-between gap-4 flex-wrap">
            <span className="lm-logo-chip"><img src={logo} alt="La Mundial de Seguros" width={170} height={52} className="h-10 sm:h-12 w-auto" /></span>
            {!SOLO_PASTORA && !MODO_CLIENTE && (
              <div className="flex items-center gap-2 flex-wrap">
                <button type="button" className="lm-pill max-sm:hidden"
                  onClick={() => toast.info('¿Necesitas ayuda?', 'Las actividades restringidas se cotizan aquí, sujetas a aprobación de la mesa técnica. Límites mayores o tasas fuera de rango se cotizan con el Área Técnica de La Mundial.')}>
                  <HelpCircle size={16} /> ¿Necesitas ayuda?
                </button>
                <button type="button" className={`lm-pill ${volver ? 'lm-pill--on' : ''}`}
                  onClick={() => { setVista(volver ? 'cotizador' : 'cotizaciones'); window.scrollTo({ top: 0 }); }}>
                  {volver ? <ArrowLeft size={16} /> : <FolderSearch size={16} />}
                  {volver ? 'Volver al cotizador' : 'Cotizaciones'}
                </button>
                <button type="button" className={`lm-pill ${vista === 'parametros' ? 'lm-pill--on' : ''}`}
                  onClick={() => { setVista(vista === 'parametros' ? 'cotizador' : 'parametros'); window.scrollTo({ top: 0 }); }}>
                  {vista === 'parametros' ? <ArrowLeft size={16} /> : <Settings2 size={16} />}
                  {vista === 'parametros' ? 'Volver al cotizador' : 'Parámetros'}
                </button>
                {/* Pastora oculta en el cotizador: se abre solo con ?vista=pastora o con el link público (COTIZADOR_PUBLICO=1). */}
                {pastora && <button type="button" className="lm-pill lm-pill--on"
                  onClick={() => { setVista('cotizador'); window.scrollTo({ top: 0 }); }}>
                  <ArrowLeft size={16} /> Volver al cotizador
                </button>}
              </div>
            )}
            {/* Vista cliente: desde cualquier pantalla se vuelve a la portada (nueva cotización o traer una por código). */}
            {!SOLO_PASTORA && MODO_CLIENTE && vista !== 'inicio' && (
              <button type="button" className="lm-pill" onClick={() => { setVista('inicio'); window.scrollTo({ top: 0 }); }}>
                <Home size={16} /> Inicio
              </button>
            )}
          </div>

          <div key={parametros ? vista : step} className="mt-8 sm:mt-10 lm-paso-der">
            <p className="lm-eyebrow">{current.eyebrow}</p>
            <h1 className="mt-3">{current.title}</h1>
            <p className="lm-desc mt-3 leading-relaxed">{MODO_CLIENTE && !parametros && step === 1 && vista === 'cotizador' ? 'Elige el seguro de Responsabilidad Civil que necesitas.' : current.description}</p>
            <p className="text-[0.85rem] text-[#B9C4F0] mt-4 font-medium flex items-center gap-2 flex-wrap">
              <span>{MODULE_META.brandName} · {MODULE_META.productName}{producto && !parametros ? ` · ${NOMBRE_PRODUCTO[producto]}` : ''}</span>
              {personalizado && <Badge tone="warn">Tarifa personalizada</Badge>}
              {!SOLO_PASTORA && <span className="inline-flex"><SesionSso /></span>}
            </p>
          </div>
        </div>
      </header>

      <main className={`lm-wrap pb-16 relative z-10 ${parametros ? 'pt-8' : '-mt-16 sm:-mt-[4.5rem]'}`}>
        {!parametros && <div className="no-imprimir mb-7"><TopStepper /></div>}

        <div className={`lm-grid ${conLateral ? 'lm-grid--lateral' : ''}`}>
          <div className="min-w-0">
            <div key={parametros ? vista : step} className={`${dir} lm-paso`}>{children}</div>
          </div>
          {conLateral && <ResumenLateral />}
        </div>

        <footer className="no-imprimir hidden md:flex items-center gap-2 mt-10 lm-pie">
          <ShieldCheck size={16} className="text-[#0E8F5B]" />
          <span className="font-medium">
            {personalizado ? 'Tarifa personalizada en este navegador' : 'Tarifa oficial La Mundial de Seguros'} · la cotización no constituye emisión de póliza
          </span>
        </footer>
      </main>
    </div>
  );
}
