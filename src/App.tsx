import type { ReactNode } from 'react';
import { ModuleShell } from './components/ModuleShell';
import { useWizardStore } from './store/wizardStore';
import { ProductoStep } from './features/ProductoStep';
import { TomadorStep } from './features/TomadorStep';
import { RiesgoStep } from './features/RiesgoStep';
import { CotizacionStep } from './features/CotizacionStep';
import { EmisionStep } from './features/EmisionStep';
import { usePuedeParametros } from './store/sesionStore';
import { ParametrosView } from './features/ParametrosView';
import { PastoraView } from './features/PastoraView';
import { CotizacionesView } from './features/CotizacionesView';
import { CotizacionGuardadaView } from './features/CotizacionGuardadaView';
import { InicioClienteView } from './features/InicioClienteView';
import type { IdPantalla } from './flujo/pantallas';

/** Flujo guiado: cada pantalla la pinta el paso al que pertenece (Producto → Tomador → Riesgo → Cotización → Emisión). */
function pantallaDe(id: IdPantalla): ReactNode {
  switch (id) {
    case 'producto': case 'modo': return <ProductoStep pantalla={id} />;
    case 'identidad': case 'contacto': case 'elabora': case 'fianza': return <TomadorStep pantalla={id} />;
    case 'clase': case 'actividad': case 'clase-rc': case 'nomina': case 'riesgo': return <RiesgoStep pantalla={id} />;
    case 'resumen': return <EmisionStep />;
    default: return <CotizacionStep pantalla={id} />;
  }
}

/**
 * Enrutador por vista: el cotizador (flujo guiado) y, aparte, Parámetros, Pastora, la búsqueda de cotizaciones (admin),
 * la portada del cliente y la cotización guardada (opciones, pago y póliza).
 */
export default function App() {
  const vista = useWizardStore((s) => s.vista);
  const puedeParametros = usePuedeParametros();

  let content: ReactNode = null;
  if (vista === 'parametros' && puedeParametros) content = <ParametrosView />;
  else if (vista === 'pastora') content = <PastoraView />;
  else if (vista === 'cotizaciones') content = <CotizacionesView />;
  else if (vista === 'consulta') content = <CotizacionGuardadaView />;
  else if (vista === 'inicio') content = <InicioClienteView />;

  return <ModuleShell pantallaDe={pantallaDe}>{content}</ModuleShell>;
}
