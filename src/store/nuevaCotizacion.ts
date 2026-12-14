// «Nueva cotización» desde cualquier pantalla de la vista técnica (Sys2000): limpia el asistente, los datos del tomador
// y del riesgo y los planes, y abre el paso 1. Lo ya guardado no se pierde: la cotización con su código y las pólizas
// emitidas siguen en Cotizaciones (Exélixi Nexus).
import { useCotizacionStore } from './cotizacionStore';
import { usePlanesStore } from './planesStore';
import { useWizardStore } from './wizardStore';

export function nuevaCotizacion(): void {
  useCotizacionStore.getState().reset();
  usePlanesStore.getState().reset();
  const w = useWizardStore.getState();
  w.reset();
  w.setVista('cotizador');
  window.scrollTo({ top: 0 });
}
