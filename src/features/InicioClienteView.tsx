import { ArrowRight, BadgeCheck, CalendarClock, CreditCard, Headset } from 'lucide-react';
import { motion } from 'motion/react';
import { Button } from '../components/ui/Button';
import { IlustraRc, IlustraRcg } from '../components/Ilustraciones';
import { useWizardStore } from '../store/wizardStore';
import { TraerPorCodigo } from './ProductoStep';

const entra = { o: { opacity: 0, y: 18 }, v: { opacity: 1, y: 0, transition: { duration: 0.5, ease: [0.22, 1, 0.36, 1] as const } } };

/** Portada de la vista cliente: cotizar de nuevo o traer una cotización por su código para elegir opción y pagar. */
export function InicioClienteView() {
  const setVista = useWizardStore((w) => w.setVista);
  const cotizar = () => { setVista('cotizador'); window.scrollTo({ top: 0 }); };

  return (
    <div className="hero">
      <div className="hero__in">
        <motion.div initial="o" animate="v" variants={{ v: { transition: { staggerChildren: 0.08 } } }}>
          <motion.p variants={entra} className="lm-sobre">Responsabilidad Civil</motion.p>
          <motion.h1 variants={entra}>Tu negocio protegido, <em>cotizado en minutos.</em></motion.h1>
          <motion.p variants={entra} className="hero__bajada">
            Cuéntanos de tu negocio y elige la suma asegurada. En pocos pasos tendrás tres opciones con su prima anual y un código para volver cuando quieras.
          </motion.p>
          <motion.div variants={entra} className="mt-7 flex flex-wrap items-center gap-4">
            <Button variant="primary" size="lg" onClick={cotizar} className="!min-h-[56px] !px-7 !text-[1.05rem]">Cotizar ahora <ArrowRight size={18} /></Button>
            <span className="text-[0.9rem] text-slate-500">En pocos pasos, desde cualquier dispositivo</span>
          </motion.div>
          <motion.ul variants={entra} className="hero__puntos">
            <li><BadgeCheck size={20} /><span>Tres opciones de suma asegurada para comparar.</span></li>
            <li><CalendarClock size={20} /><span>Tu cotización se guarda 15 días con un código.</span></li>
            <li><CreditCard size={20} /><span>Pagas en línea y recibes tu póliza de inmediato.</span></li>
          </motion.ul>
        </motion.div>

        <div className="grid gap-5">
          <motion.button type="button" onClick={cotizar} className="prod__t !flex-row max-[719px]:!flex-col overflow-hidden" aria-label="Nueva cotización"
            initial={{ opacity: 0, y: 28 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15, duration: 0.55, ease: [0.22, 1, 0.36, 1] }} whileHover={{ y: -5 }} whileTap={{ scale: 0.99 }}>
            <div className="grid grid-cols-2 min-[720px]:w-[46%] flex-none">
              <div className="prod__arte !rounded-none !aspect-auto min-h-[200px]"><IlustraRcg /></div>
              <div className="prod__arte !rounded-none !aspect-auto min-h-[200px]"><IlustraRc /></div>
            </div>
            <div className="prod__cuerpo">
              <p className="lm-sub !text-[#2E6DBF]">Empieza aquí</p>
              <p className="prod__nom">Nueva cotización</p>
              <p className="prod__desc">Responsabilidad Civil General para tu negocio o RC Patronal / Empresarial para tu equipo de trabajo.</p>
              <div className="prod__pie"><span>Cotizar ahora</span><ArrowRight size={18} /></div>
            </div>
          </motion.button>

          <motion.section className="lm-panel p-6" initial={{ opacity: 0, y: 28 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.25, duration: 0.55, ease: [0.22, 1, 0.36, 1] }}>
            <p className="lm-sub !text-[#2E6DBF]">Continúa donde quedaste</p>
            <h2 className="prod__nom">Ya tengo un código de cotización</h2>
            <p className="text-[0.95rem] text-slate-500 mt-2 leading-relaxed">
              Trae tu cotización, elige una de las tres opciones, paga en línea y recibe tu póliza. El código vale 15 días.
            </p>
            <div className="mt-2"><TraerPorCodigo boton="Traer mi cotización" /></div>
          </motion.section>

          <p className="flex items-start gap-2.5 text-[0.9rem] text-slate-500 px-1"><Headset size={18} className="flex-none mt-0.5 text-[#2E6DBF]" />¿Dudas? Tu asesor de seguros de La Mundial te acompaña en cada paso.</p>
        </div>
      </div>
    </div>
  );
}
