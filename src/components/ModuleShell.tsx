import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowLeft, Calculator, FolderSearch, HelpCircle, Home, Settings2, ShieldCheck } from 'lucide-react';
import * as Tooltip from '@radix-ui/react-tooltip';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { Toaster } from './Toaster';
import { Badge } from './ui/Badge';
import { ConTip } from './ui/Tip';
import { Asistente } from './shell/Asistente';
import { Coreo } from '../anim/Coreo';
import logo from '../assets/logo-la-mundial.png';
import { SesionSso } from './SesionSso';
import { MODULE_META, MODULE_STEPS } from '../config/module.config';
import { useWizardStore, type Vista } from '../store/wizardStore';
import { esPersonalizado, useParametrosStore } from '../store/parametrosStore';
import { toast } from '../store/toastStore';
import { MODO_CLIENTE } from '../config/modoCliente';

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

/** Vista cliente: bajadas sin términos internos ni de tarifa. */
const BAJADA_CLIENTE: Record<number, string> = {
  2: 'Datos de la persona o empresa a asegurar.',
  3: 'Cuéntanos la actividad del negocio a asegurar.',
  4: 'Compara las opciones y elige la que mejor te protege.',
  5: 'Revisa tu cotización, descárgala y continúa cuando quieras.',
};

/** Link público (COTIZADOR_PUBLICO=1): solo el formulario de Pastora, sin volver al cotizador. */
const SOLO_PASTORA = import.meta.env.VITE_SOLO_PASTORA === '1';

const ir = (setVista: (v: Vista) => void, v: Vista) => { setVista(v); window.scrollTo({ top: 0 }); };

/** Navegación superior de la vista técnica: Cotizar · Cotizaciones · Parámetros, con raya activa deslizante. */
function Navegacion() {
  const vista = useWizardStore((s) => s.vista);
  const setVista = useWizardStore((s) => s.setVista);
  const items: { v: Vista; t: string; Icon: typeof Calculator; activa: boolean }[] = [
    { v: 'cotizador', t: 'Cotizar', Icon: Calculator, activa: vista === 'cotizador' },
    { v: 'cotizaciones', t: 'Cotizaciones', Icon: FolderSearch, activa: vista === 'cotizaciones' || vista === 'consulta' },
    { v: 'parametros', t: 'Parámetros', Icon: Settings2, activa: vista === 'parametros' },
  ];
  return (
    <nav className="ap-nav" aria-label="Secciones">
      {items.map(({ v, t, Icon, activa }) => (
        <button key={v} type="button" className="ap-nav__btn" aria-current={activa ? 'page' : undefined} aria-label={t} onClick={() => ir(setVista, v)}>
          <Icon size={17} /><span>{t}</span>
          {activa && <motion.i layoutId="ap-nav-raya" className="ap-nav__raya" transition={{ type: 'spring', stiffness: 480, damping: 38 }} />}
        </button>
      ))}
    </nav>
  );
}

/**
 * Cascarón de la aplicación: barra superior fina (logo, navegación, sesión, ayuda) y, según la vista, el asistente de tres
 * zonas, una portada a pantalla completa (paso 1 e inicio del cliente) o una vista con cabecera (Cotizaciones, Parámetros…).
 */
export function ModuleShell({ children }: { children: ReactNode }) {
  const step = useWizardStore((s) => s.step);
  const vista = useWizardStore((s) => s.vista);
  const setVista = useWizardStore((s) => s.setVista);
  const personalizado = useParametrosStore((s) => esPersonalizado(s));
  const asistente = vista === 'cotizador';
  const portada = (asistente && step === 1) || vista === 'inicio';
  const paso = MODULE_STEPS.find((s) => s.n === step) ?? MODULE_STEPS[0];
  const cab = VISTAS[vista];

  // Dirección de la transición entre pasos: avanzar entra por la derecha, volver por la izquierda.
  const anterior = useRef(step);
  const dir = step >= anterior.current ? 1 : -1;
  anterior.current = step;

  // El paso que sale se va rápido (no retrasa al que entra); el que entra llega con resorte y sus bloques, escalonados (CSS).
  const cuerpoPaso = useRef<HTMLDivElement>(null);
  // El escalonado de bloques solo vale al llegar al paso: lo que aparezca después (campos condicionales) no espera.
  const [llegando, setLlegando] = useState(false);
  useEffect(() => {
    setLlegando(true);
    const t = window.setTimeout(() => setLlegando(false), 750);
    return () => window.clearTimeout(t);
  }, [step]);
  const centro = (
    <AnimatePresence mode="wait" custom={dir} initial={false}>
      <motion.div key={step} ref={cuerpoPaso} custom={dir} className={llegando ? 'paso paso--llega' : 'paso'}
        variants={{
          entra: (d: number) => ({ opacity: 0, x: 44 * d }),
          quieto: { opacity: 1, x: 0, transition: { x: { type: 'spring', stiffness: 300, damping: 32, mass: 0.9 }, opacity: { duration: 0.24 } } },
          sale: (d: number) => ({ opacity: 0, x: -28 * d, transition: { duration: 0.14, ease: 'easeIn' } }),
        }}
        initial="entra" animate="quieto" exit="sale">
        {/* Bloques y filas bajo el pliegue: se descubren al hacer scroll (GSAP ScrollTrigger, chunk aparte). */}
        <Coreo tipo="revelado" alcance={cuerpoPaso} />
        <header className="ap-cab">
          <p className="lm-sobre">Paso {step} de {MODULE_STEPS.length}</p>
          <h1 className="lm-titulo">{paso.title}</h1>
          <p className="lm-bajada">{MODO_CLIENTE ? BAJADA_CLIENTE[step] ?? paso.description : paso.description}</p>
        </header>
        {children}
      </motion.div>
    </AnimatePresence>
  );

  return (
    <MotionConfig reducedMotion="user">
      <Tooltip.Provider delayDuration={200}>
        <div className="ap">
          <Toaster />
          <header className="ap-barra no-imprimir">
            <div className="ap-barra__in">
              <div className="ap-marca">
                <img src={logo} alt="La Mundial de Seguros" width={170} height={52} />
                <span className="ap-marca__sep" aria-hidden="true" />
                <span className="ap-marca__txt">{MODULE_META.productName}</span>
              </div>
              {!SOLO_PASTORA && !MODO_CLIENTE && <Navegacion />}
              <div className={`ap-extra ${SOLO_PASTORA || MODO_CLIENTE ? 'ml-auto' : ''}`}>
                {personalizado && <Badge tone="warn">Tarifa personalizada</Badge>}
                {!SOLO_PASTORA && <span className="ap-sesion inline-flex"><SesionSso /></span>}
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
                {/* Vista cliente: desde cualquier pantalla se vuelve a la portada (nueva cotización o traer una por código). */}
                {!SOLO_PASTORA && MODO_CLIENTE && vista !== 'inicio' && (
                  <button type="button" className="lm-btn lm-btn--secondary lm-btn--sm" onClick={() => ir(setVista, 'inicio')}><Home size={15} /> Inicio</button>
                )}
              </div>
            </div>
          </header>

          <AnimatePresence mode="wait" initial={false}>
            <motion.main key={portada ? `portada-${vista}` : asistente ? 'asistente' : vista} className="flex-1 flex flex-col"
              initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}>
              {portada ? children : asistente ? (
                <div className="ap-cuerpo con-bm"><Asistente>{centro}</Asistente></div>
              ) : (
                <div className="ap-cuerpo">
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

          <footer className="ap-pie no-imprimir">
            <div className="ap-pie__in">
              <ShieldCheck size={15} className="text-[#0B7A4E] flex-none" />
              <span>{personalizado ? 'Tarifa personalizada en este navegador' : `Tarifa oficial ${MODULE_META.brandName}`} · la cotización no constituye emisión de póliza</span>
            </div>
          </footer>
        </div>
      </Tooltip.Provider>
    </MotionConfig>
  );
}
