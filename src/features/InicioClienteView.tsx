import { ArrowRight, BadgeCheck, CalendarClock, CreditCard, Headset, KeyRound } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { Coreo, useEspera } from '../anim/Coreo';
import { IlustraRc, IlustraRcg } from '../components/Ilustraciones';
import { Escena } from '../components/shell/Escena';
import { useEscritorio } from '../components/shell/EscenaCotizacion';
import { Raymundo } from '../components/shell/Raymundo';
import type { TipoEscena, VarianteLocal } from '../flujo/escena';
import { avanzarDesde } from '../flujo/useFlujo';
import { useCotizacionStore, type Producto } from '../store/cotizacionStore';
import { useWizardStore } from '../store/wizardStore';
import { TraerPorCodigo } from './ProductoStep';

/** Saludo de Raymundo en la portada (sin términos internos). */
const SALUDO = '¡Hola! Soy Raymundo, tu asesor de seguros de La Mundial. Cotiza la protección de tu negocio en minutos.';

/** «Lo que protegemos»: cada ~4 s la escena cambia de local (o al equipo con casco), con su escudo y sus coberturas. */
const MUESTRAS: { tipo: TipoEscena; variante: VarianteLocal; suma: number; coberturas: string[] }[] = [
  { tipo: 'negocio', variante: 'oficina', suma: 40_000, coberturas: ['Predios y operaciones', 'Defensa legal', 'Daños a vecinos'] },
  { tipo: 'negocio', variante: 'comercio', suma: 90_000, coberturas: ['Predios y operaciones', 'Defensa legal', 'Gastos médicos', 'Alimentos y bebidas'] },
  { tipo: 'negocio', variante: 'servicios', suma: 160_000, coberturas: ['Predios y operaciones', 'Defensa legal', 'Gastos médicos', 'Vigilantes', 'Eventos sociales'] },
  { tipo: 'negocio', variante: 'salud', suma: 300_000, coberturas: ['Predios y operaciones', 'Defensa legal', 'Gastos médicos', 'Incendio y explosión', 'Daños por agua'] },
  { tipo: 'negocio', variante: 'industria', suma: 600_000, coberturas: ['Predios y operaciones', 'Defensa legal', 'Gastos médicos', 'Incendio y explosión', 'Contaminación', 'Contratistas'] },
  { tipo: 'equipo', variante: 'industria', suma: 250_000, coberturas: ['Responsabilidad patronal', 'Gastos médicos', 'Defensa legal', 'Daño económico'] },
];
const CADA_MS = 4000;

/** Escena de la portada: alterna las muestras con calma; con movimiento reducido queda fija. */
function EscenaPortada() {
  const quieto = !!useReducedMotion();
  const [i, setI] = useState(0);
  useEffect(() => {
    if (quieto) return;
    const t = window.setInterval(() => setI((x) => (x + 1) % MUESTRAS.length), CADA_MS);
    return () => window.clearInterval(t);
  }, [quieto]);
  const m = MUESTRAS[i];
  return <Escena tipo={m.tipo} variante={m.variante} suma={m.suma} limites={[5000, 1_000_000]} coberturas={m.coberturas} />;
}

interface Opcion { id: Producto; para: string; nombre: string; desc: string; Arte: () => React.ReactNode }
const OPCIONES: Opcion[] = [
  { id: 'rcg', para: 'Para tu negocio', nombre: 'RC General', desc: 'Cubre los daños que tu actividad cause a terceros. Compara tres opciones.', Arte: IlustraRcg },
  { id: 'rc', para: 'Para tu equipo de trabajo', nombre: 'RC Patronal / Empresarial', desc: 'Protege tu responsabilidad como patrono frente a tus trabajadores.', Arte: IlustraRc },
];

/** Portada de la vista cliente: Raymundo te recibe, la escena muestra lo que protegemos y eliges directo tu producto. */
export function InicioClienteView() {
  const setVista = useWizardStore((w) => w.setVista);
  const setProducto = useCotizacionStore((s) => s.setProducto);
  const [elegido, setElegido] = useState<Producto | null>(null);
  const escritorio = useEscritorio();
  // Misma entrada coreografiada que antes (GSAP en chunk aparte).
  const raiz = useRef<HTMLDivElement>(null);
  const [espera, listo, tarde] = useEspera();
  const quieto = !!useReducedMotion();

  /** Igual que el paso Producto: fija el producto y avanza a la pantalla siguiente; deja ver la selección un instante. */
  const elegir = (id: Producto) => {
    if (elegido) return;
    setElegido(id);
    window.setTimeout(() => {
      setProducto(id);
      setVista('cotizador');
      window.scrollTo({ top: 0 });
      window.setTimeout(() => avanzarDesde('producto'), 0);
    }, quieto ? 0 : 380);
  };

  return (
    <div ref={raiz} className={`${espera ? 'hero coreo-espera' : 'hero'} pt`}>
      {!tarde && <Coreo tipo="portada" alcance={raiz} onListo={listo} />}
      <div className="pt__fondo" aria-hidden="true">
        <span className="pt__rombo pt__rombo--a" /><span className="pt__rombo pt__rombo--b" /><span className="pt__rombo pt__rombo--c" /><span className="pt__rombo pt__rombo--d" />
      </div>
      <div className="pt__in">
        <div className="pt__izq">
          <p data-c="sobre" className="lm-sobre">Responsabilidad Civil</p>
          <h1 data-c="titulo">Tu negocio protegido, <em>cotizado en minutos.</em></h1>
          {!escritorio && <div className="pt__ray"><Raymundo variante="inline" texto={SALUDO} /></div>}
          <p data-c="bajada" className="hero__bajada">Elige qué quieres proteger: en pocos pasos tendrás tres opciones con su prima anual.</p>

          <div className="pt__prod" role="group" aria-label="¿Qué quieres cotizar?">
            {OPCIONES.map((o) => (
              <div data-c="tarjeta" key={o.id} className="flex min-w-0">
                <motion.button type="button" onClick={() => elegir(o.id)} className="prod__t pt__t" data-activa={elegido === o.id || undefined} data-pulso={elegido === o.id || undefined}
                  aria-label={`Cotizar ${o.nombre}, ${o.para.toLowerCase()}`} disabled={!!elegido && elegido !== o.id}
                  whileHover={{ y: -6 }} whileTap={{ scale: 0.985 }} transition={{ type: 'spring', stiffness: 420, damping: 30 }}>
                  <span className="prod__arte pt__arte"><o.Arte /></span>
                  <span className="prod__cuerpo pt__cuerpo">
                    <span className="pt__para">{o.para}</span>
                    <span className="prod__nom pt__nom">{o.nombre}</span>
                    <span className="prod__desc pt__desc">{o.desc}</span>
                    <span className="prod__pie"><span>Cotizar ahora</span><ArrowRight size={18} /></span>
                  </span>
                </motion.button>
              </div>
            ))}
          </div>
        </div>

        {escritorio && (
          <motion.div className="pt__der" initial={quieto ? false : { opacity: 0, x: 28 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.7, delay: 0.25, ease: [0.22, 1, 0.36, 1] }}>
            <p className="pt__lema">Lo que protegemos</p>
            <EscenaPortada />
            <Raymundo variante="escena" texto={SALUDO} />
          </motion.div>
        )}
      </div>

      <div className="pt__pie">
        <section data-c="cod" className="pt__cod" aria-label="Ya tengo un código">
          <span className="pt__cod-ico"><KeyRound size={20} /></span>
          <div className="pt__cod-txt"><h2>¿Ya tienes un código?</h2><p>Trae tu cotización, elige una opción y paga en línea.</p></div>
          <div className="pt__cod-form"><TraerPorCodigo boton="Traer mi cotización" /></div>
        </section>
        <ul className="pt__chips">
          <li data-c="punto"><BadgeCheck size={18} /><span>Tres opciones para comparar</span></li>
          <li data-c="punto"><CalendarClock size={18} /><span>Tu código vale 15 días</span></li>
          <li data-c="punto"><CreditCard size={18} /><span>Pagas en línea y recibes tu póliza</span></li>
          <li data-c="punto"><Headset size={18} /><span>Tu asesor te acompaña</span></li>
        </ul>
      </div>
    </div>
  );
}
