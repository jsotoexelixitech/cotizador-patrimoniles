import type { ReactNode } from 'react';
import { ArrowLeft, Calculator, FolderSearch, HelpCircle, Home, Plus, Settings2, ShieldCheck } from 'lucide-react';
import * as Tooltip from '@radix-ui/react-tooltip';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { Toaster } from './Toaster';
import { Badge } from './ui/Badge';
import { ConTip } from './ui/Tip';
import { Guiado } from './shell/Guiado';
import type { IdPantalla } from '../flujo/pantallas';
import logo from '../assets/logo-la-mundial.png';
import { ocultarLogoLm } from '../marca';
import { SesionSso } from './SesionSso';
import { SelectorIntermediario } from './SelectorIntermediario';
import { MODULE_META, MODULE_STEPS } from '../config/module.config';
import { useWizardStore, type Vista } from '../store/wizardStore';
import { useParametrosStore } from '../store/parametrosStore';
import { toast } from '../store/toastStore';
import { MODO_CLIENTE } from '../config/modoCliente';
import { usePuedeParametros } from '../store/sesionStore';
import { nuevaCotizacion } from '../store/nuevaCotizacion';

const VISTAS: Partial<Record<Vista, { eyebrow: string; title: string; description: string }>> = {
  parametros: {
    eyebrow: 'Configuración · Tarifa', title: 'Parámetros del cotizador',
    description: 'Rangos de tasa, primas mínimas, factores, topes, sublímites, coberturas y condiciones que usa el cálculo.',
  },
  pastora: {
    eyebrow: 'Emisión · Ramo 25', title: 'Pastora: ganado de engorde',
    description: 'Póliza de biomasa ganadera: suma asegurada = kg iniciales × precio por kg. La prima la calcula nest-api.',
  },
  cotizaciones: {
    eyebrow: 'Historial · Exélixi Nexus', title: 'Cotizaciones',
    description: 'Busca por código, tomador, fecha o estado; abre el detalle, mándala a pagar o reábrela en el cotizador.',
  },
  consulta: {
    eyebrow: 'Tu cotización', title: 'Elige, paga y recibe tu póliza',
    description: 'Revisa las opciones de tu cotización, elige una y paga en línea: la póliza se emite al confirmarse el pago.',
  },
};

/** Link público (COTIZADOR_PUBLICO=1): solo el formulario de Pastora, sin volver al cotizador. */
const SOLO_PASTORA = import.meta.env.VITE_SOLO_PASTORA === '1';

const ir = (setVista: (v: Vista) => void, v: Vista) => { setVista(v); window.scrollTo({ top: 0 }); };

/** Navegación superior de la vista técnica: Cotizar · Cotizaciones · Parámetros, con raya activa deslizante. */
function Navegacion() {
  const vista = useWizardStore((s) => s.vista);
  const setVista = useWizardStore((s) => s.setVista);
  const puedeParametros = usePuedeParametros();
  const items: { v: Vista; t: string; Icon: typeof Calculator; activa: boolean }[] = [
    { v: 'cotizador', t: 'Cotizar', Icon: Calculator, activa: vista === 'cotizador' },
    { v: 'cotizaciones', t: 'Cotizaciones', Icon: FolderSearch, activa: vista === 'cotizaciones' || vista === 'consulta' },
    { v: 'parametros', t: 'Parámetros', Icon: Settings2, activa: vista === 'parametros' },
  ];
  return (
    <nav className="ap-nav" aria-label="Secciones">
      {items.filter((i) => i.v !== 'parametros' || puedeParametros).map(({ v, t, Icon, activa }) => (
        <button key={v} type="button" className="ap-nav__btn" aria-current={activa ? 'page' : undefined} aria-label={t} onClick={() => ir(setVista, v)}>
          <Icon size={17} /><span>{t}</span>
          {activa && <motion.i layoutId="ap-nav-raya" className="ap-nav__raya" transition={{ type: 'spring', stiffness: 480, damping: 38 }} />}
        </button>
      ))}
    </nav>
  );
}

/**
 * Cascarón de la aplicación: barra superior fina (logo, navegación, sesión, ayuda) y, según la vista, el flujo guiado del
 * cotizador, la portada del cliente a pantalla completa o una vista con cabecera (Cotizaciones, Parámetros…).
 */
export function ModuleShell({ children, pantallaDe }: { children: ReactNode; pantallaDe: (id: IdPantalla) => ReactNode }) {
  const vista = useWizardStore((s) => s.vista);
  const step = useWizardStore((s) => s.step);
  const setVista = useWizardStore((s) => s.setVista);
  const sinGuardar = useParametrosStore((s) => !!s.borrador);
  const asistente = vista === 'cotizador';
  const portada = vista === 'inicio';
  const cab = VISTAS[vista];

  return (
    <MotionConfig reducedMotion="user">
      <Tooltip.Provider delayDuration={200}>
        <div className="ap">
          <Toaster />
          <header className="ap-barra no-imprimir">
            <div className="ap-barra__in">
              <div className="ap-marca">
                {!ocultarLogoLm() && (
                  <>
                    <img src={logo} alt="La Mundial de Seguros" width={170} height={52} />
                    <span className="ap-marca__sep" aria-hidden="true" />
                  </>
                )}
                <span className="ap-marca__txt">{MODULE_META.productName}</span>
              </div>
              {!SOLO_PASTORA && !MODO_CLIENTE && <Navegacion />}
              <div className={`ap-extra ${SOLO_PASTORA || MODO_CLIENTE ? 'ml-auto' : ''}`}>
                {sinGuardar && <Badge tone="warn">Sin guardar</Badge>}
                {!SOLO_PASTORA && <span className="ap-sesion inline-flex"><SesionSso /></span>}
                {!SOLO_PASTORA && !MODO_CLIENTE && <SelectorIntermediario />}
                {!SOLO_PASTORA && !MODO_CLIENTE && (
                  <ConTip texto="¿Necesitas ayuda?">
                    <button type="button" className="ap-icono-btn" aria-label="¿Necesitas ayuda?"
                      onClick={() => toast.info('¿Necesitas ayuda?', 'Las actividades restringidas se cotizan aquí, sujetas a aprobación de la mesa técnica. Límites mayores o tasas fuera de rango se cotizan con el Área Técnica de La Mundial.')}>
                      <HelpCircle size={20} />
                    </button>
                  </ConTip>
                )}
                {/* Pastora no está en la navegación: se abre con ?vista=pastora; desde ahí se vuelve al cotizador. */}
                {!SOLO_PASTORA && !MODO_CLIENTE && vista === 'pastora' && (
                  <button type="button" className="lm-btn lm-btn--secondary lm-btn--sm" onClick={() => ir(setVista, 'cotizador')}><ArrowLeft size={15} /> Volver al cotizador</button>
                )}
                {/* Vista técnica (Sys2000): empezar otra cotización sin cerrar sesión. A mitad del asistente pide confirmar
                    porque lo escrito aún no está guardado; en el último paso la cotización ya quedó con su código. */}
                {!SOLO_PASTORA && !MODO_CLIENTE && vista !== 'parametros' && vista !== 'pastora' && !(vista === 'cotizador' && step === 1) && (
                  <button type="button" className="lm-btn lm-btn--primary lm-btn--sm"
                    onClick={() => {
                      const aMedias = vista === 'cotizador' && step < MODULE_STEPS.length;
                      if (aMedias && !window.confirm('¿Empezar una cotización nueva? Se borra lo que llevas en esta.')) return;
                      nuevaCotizacion();
                    }}>
                    <Plus size={15} /> Nueva cotización
                  </button>
                )}
                {/* Vista cliente: desde cualquier pantalla se vuelve a la portada (nueva cotización o traer una por código). */}
                {!SOLO_PASTORA && MODO_CLIENTE && vista !== 'inicio' && (
                  <button type="button" className="lm-btn lm-btn--secondary lm-btn--sm" onClick={() => ir(setVista, 'inicio')}><Home size={15} /> Inicio</button>
                )}
              </div>
            </div>
          </header>

          <AnimatePresence mode="wait" initial={false}>
            <motion.main key={vista} className="flex-1 flex flex-col"
              initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}>
              {portada ? children : asistente ? <Guiado pantallaDe={pantallaDe} /> : (
                <div className="ap-cuerpo" data-vista={vista}>
                  {cab && (
                    <header className="ap-cab">
                      <p className="lm-sobre">{cab.eyebrow}</p>
                      <h1 className="lm-titulo">{cab.title}</h1>
                      <p className="lm-bajada">{cab.description}</p>
                    </header>
                  )}
                  {children}
                </div>
              )}
            </motion.main>
          </AnimatePresence>

          {/* En el flujo guiado esta nota va en el panel del recorrido: la pantalla cabe sin scroll. */}
          <footer className="ap-pie no-imprimir" data-guiado={asistente || undefined}>
            <div className="ap-pie__in">
              <ShieldCheck size={15} className="text-[#0B7A4E] flex-none" />
              <span>Tarifa oficial {MODULE_META.brandName} · la cotización no constituye emisión de póliza</span>
            </div>
          </footer>
        </div>
      </Tooltip.Provider>
    </MotionConfig>
  );
}
