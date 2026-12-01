import { ArrowRight, BadgeCheck, CalendarClock, CreditCard, Headset } from 'lucide-react';
import { useRef } from 'react';
import { motion } from 'motion/react';
import { Coreo, useEspera } from '../anim/Coreo';
import { Button } from '../components/ui/Button';
import { IlustraRc, IlustraRcg } from '../components/Ilustraciones';
import { useWizardStore } from '../store/wizardStore';
import { TraerPorCodigo } from './ProductoStep';

/** Portada de la vista cliente: cotizar de nuevo o traer una cotización por su código para elegir opción y pagar. */
export function InicioClienteView() {
  const setVista = useWizardStore((w) => w.setVista);
  const cotizar = () => { setVista('cotizador'); window.scrollTo({ top: 0 }); };
  // Misma entrada coreografiada que la portada del asistente (GSAP en chunk aparte).
  const raiz = useRef<HTMLDivElement>(null);
  const [espera, listo, tarde] = useEspera();

  return (
    <div ref={raiz} className={espera ? 'hero coreo-espera' : 'hero'}>
      {!tarde && <Coreo tipo="portada" alcance={raiz} onListo={listo} />}
      <div className="hero__in">
        <div>
          <p data-c="sobre" className="lm-sobre">Responsabilidad Civil</p>
          <h1 data-c="titulo">Tu negocio protegido, <em>cotizado en minutos.</em></h1>
          <p data-c="bajada" className="hero__bajada">
            Cuéntanos de tu negocio y elige la suma asegurada. En pocos pasos tendrás tres opciones con su prima anual y un código para volver cuando quieras.
          </p>
          <div data-c="bajada" className="mt-7 flex flex-wrap items-center gap-4">
            <Button variant="primary" size="lg" onClick={cotizar} className="!min-h-[56px] !px-7 !text-[1.05rem]">Cotizar ahora <ArrowRight size={18} /></Button>
            <span className="text-[0.9rem] text-slate-500">En pocos pasos, desde cualquier dispositivo</span>
          </div>
          <ul className="hero__puntos max-[719px]:!hidden">
            <li data-c="punto"><BadgeCheck size={20} /><span>Tres opciones de suma asegurada para comparar.</span></li>
            <li data-c="punto"><CalendarClock size={20} /><span>Tu cotización se guarda 15 días con un código.</span></li>
            <li data-c="punto"><CreditCard size={20} /><span>Pagas en línea y recibes tu póliza de inmediato.</span></li>
          </ul>
        </div>

        <div className="grid gap-5">
          <div data-c="tarjeta" className="flex min-w-0 max-[719px]:!hidden">
          <motion.button type="button" onClick={cotizar} className="prod__t w-full !flex-row max-[719px]:!flex-col overflow-hidden" aria-label="Nueva cotización"
            whileHover={{ y: -5 }} whileTap={{ scale: 0.99 }} transition={{ type: 'spring', stiffness: 420, damping: 30 }}>
            <div className="grid grid-cols-2 min-[720px]:w-[46%] flex-none">
              <div className="prod__arte !rounded-none !aspect-auto min-h-[200px] flex items-center px-2 !bg-[linear-gradient(135deg,#EEF2FD,#DCE4F8)]"><IlustraRcg entera /></div>
              <div className="prod__arte !rounded-none !aspect-auto min-h-[200px] flex items-center px-2 !bg-[linear-gradient(135deg,#EEF2FD,#DCE4F8)]"><IlustraRc entera /></div>
            </div>
            <div className="prod__cuerpo">
              <p className="lm-sub !text-[#2E6DBF]">Empieza aquí</p>
              <p className="prod__nom">Nueva cotización</p>
              <p className="prod__desc">Responsabilidad Civil General para tu negocio o RC Patronal / Empresarial para tu equipo de trabajo.</p>
              <div className="prod__pie"><span>Cotizar ahora</span><ArrowRight size={18} /></div>
            </div>
          </motion.button>
          </div>

          <section data-c="tarjeta" className="lm-panel p-6">
            <p className="lm-sub !text-[#2E6DBF]">Continúa donde quedaste</p>
            <h2 className="prod__nom">Ya tengo un código de cotización</h2>
            <p className="text-[0.95rem] text-slate-500 mt-2 leading-relaxed">
              Trae tu cotización, elige una de las tres opciones, paga en línea y recibe tu póliza. El código vale 15 días.
            </p>
            <div className="mt-2"><TraerPorCodigo boton="Traer mi cotización" /></div>
          </section>

          <p data-c="nota" className="flex items-start gap-2.5 text-[0.9rem] text-slate-500 px-1"><Headset size={18} className="flex-none mt-0.5 text-[#2E6DBF]" />¿Dudas? Tu asesor de seguros de La Mundial te acompaña en cada paso.</p>
        </div>
      </div>
    </div>
  );
}
