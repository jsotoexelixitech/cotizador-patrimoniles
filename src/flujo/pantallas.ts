import type { Modo, MonedaRc } from '../tarifas/rcp-rce';

/**
 * Flujo guiado (solo navegación y presentación): cada paso del asistente se parte en pantallas cortas, una decisión o
 * un grupo pequeño de campos por pantalla. No guarda ni calcula nada: los datos siguen en los mismos stores y las
 * validaciones son las de cada paso, repartidas por pantalla.
 */
export type IdPantalla =
  | 'producto' | 'modo'
  | 'identidad' | 'contacto' | 'elabora' | 'fianza'
  | 'clase' | 'actividad' | 'clase-rc' | 'nomina' | 'riesgo'
  | 'suma' | 'opcion' | 'suma-rc' | 'patronal' | 'empresarial' | 'planes' | 'combo'
  | 'resumen';

export interface Pantalla {
  id: IdPantalla;
  /** Paso del asistente (1–5) al que pertenece: Producto, Tomador, Riesgo, Cotización, Emisión. */
  paso: number;
  /** Nombre corto para el progreso («Paso 3 de 10 · Contacto»). */
  nombre: string;
  titulo: string;
  bajada: string;
  /** Vista cliente: bajada sin términos internos ni de tarifa. */
  bajadaCliente?: string;
  /** Consejo del panel lateral. */
  consejo: string;
}

export interface EstadoFlujo {
  producto: 'rcg' | 'rc' | 'planes' | 'combo' | null;
  modo: Modo;
  moneda: MonedaRc;
  /** Planes: el ramo 28 se clasifica como el RC General. */
  planRcg: boolean;
}

const P: Record<IdPantalla, Omit<Pantalla, 'id'>> = {
  producto: { paso: 1, nombre: 'Producto', titulo: '¿Qué deseas cotizar?', bajada: 'Elige el seguro de Responsabilidad Civil y seguimos con los datos.', consejo: 'Hasta tres opciones de suma asegurada, un código válido por 15 días y pago en línea: la póliza se emite al confirmarse el pago.' },
  modo: { paso: 1, nombre: 'Cobertura', titulo: '¿Patronal, Empresarial o ambas?', bajada: 'Puedes cotizar una sola o las dos en la misma cotización.', consejo: 'Con Patronal + Empresarial salen dos pólizas con un solo pago.' },
  identidad: { paso: 2, nombre: 'Tomador', titulo: '¿Quién es el tomador?', bajada: 'Persona natural o jurídica a cuyo nombre se emite la cotización.', consejo: 'El RIF lleva máximo 9 dígitos: 8 más el dígito verificador. Es obligatorio para emitir. Si el asegurado es otra persona, marca la casilla e indica sus datos.' },
  contacto: { paso: 2, nombre: 'Contacto', titulo: '¿Cómo lo contactamos?', bajada: 'A dónde enviamos la cotización y dónde está el riesgo.', consejo: 'La cotización en PDF se envía a este correo. La ubicación del riesgo va en la póliza.' },
  elabora: { paso: 2, nombre: 'Quién elabora', titulo: '¿Quién elabora la cotización?', bajada: 'Sucursal y responsable que aparecen en el documento.', consejo: 'Estos datos se imprimen en el PDF de la cotización.' },
  fianza: { paso: 2, nombre: 'Contrato', titulo: '¿Está asociada a un contrato adjudicado?', bajada: 'Si la cotización responde a un contrato adjudicado, se piden sus datos.', consejo: 'Con contrato adjudicado cambian las coberturas y se habilitan condiciones especiales.' },
  clase: { paso: 3, nombre: 'Clase de riesgo', titulo: '¿A qué se dedica el negocio?', bajada: 'La clase define el rango de tasa permitido.', bajadaCliente: 'Elige la categoría que mejor describe el negocio a asegurar.', consejo: 'Si la actividad no aparece, elige la clase más parecida: en la siguiente pantalla la describes.' },
  actividad: { paso: 3, nombre: 'Actividad', titulo: 'Cuéntanos la actividad', bajada: 'Índole y actividad específica del negocio a asegurar.', consejo: 'Las actividades restringidas se cotizan igual: quedan sujetas a la aprobación de la mesa técnica.' },
  'clase-rc': { paso: 3, nombre: 'Clasificación', titulo: '¿A qué se dedica la empresa?', bajada: 'La clase común define la tasa patronal; la actividad, la empresarial.', bajadaCliente: 'Cuéntanos la actividad de la empresa a asegurar.', consejo: 'Primero la clase; después se listan solo las actividades de esa clase.' },
  nomina: { paso: 3, nombre: 'Nómina', titulo: '¿Cómo es la nómina?', bajada: 'Base del cálculo de la prima y de los límites por trabajador.', consejo: 'Puedes indicar el salario anual promedio por empleado o la nómina anual total.' },
  riesgo: { paso: 3, nombre: 'Riesgo', titulo: '¿Qué se asegura?', bajada: 'Describe el bien o la actividad asegurada.', consejo: 'Esta descripción aparece en la cotización y en la póliza.' },
  suma: { paso: 4, nombre: 'Suma asegurada', titulo: '¿Qué suma quieres asegurar?', bajada: 'Es la opción I; las opciones II y III salen de ella.', consejo: 'Mueve el deslizador o escribe la suma: la prima se recalcula al instante.' },
  opcion: { paso: 4, nombre: 'Opción', titulo: 'Elige la opción de cobertura', bajada: 'Las opciones cubren lo mismo; cambia la suma asegurada y la prima anual.', consejo: 'Todas las opciones incluyen las mismas coberturas. «Ver todas» muestra el monto de cada una.' },
  'suma-rc': { paso: 4, nombre: 'Suma por trabajador', titulo: '¿Qué suma por trabajador?', bajada: 'Opcional. Déjala vacía para usar los límites que salen de la nómina.', consejo: 'La prima no cambia con la suma: depende de la nómina y la tasa.' },
  patronal: { paso: 4, nombre: 'Patronal', titulo: 'Elige la opción Patronal', bajada: 'Responsabilidad del patrono frente a sus trabajadores.', consejo: 'Las coberturas adicionales se marcan aparte y se suman a la prima de la opción.' },
  empresarial: { paso: 4, nombre: 'Empresarial', titulo: 'Elige la opción Empresarial', bajada: 'Responsabilidad de la empresa frente a sus trabajadores, en exceso de la patronal.', consejo: 'Las coberturas adicionales se marcan aparte y se suman a la prima de la opción.' },
  planes: { paso: 4, nombre: 'Plan', titulo: 'Elige el plan', bajada: 'Primas calculadas en línea para cada plan.', consejo: 'La prima y las coberturas son las del plan elegido.' },
  combo: { paso: 4, nombre: 'Combo', titulo: 'Arma el combo de coberturas', bajada: 'Marca las coberturas y escribe su suma asegurada.', consejo: 'Las coberturas obligatorias van siempre incluidas.' },
  resumen: { paso: 5, nombre: 'Tu cotización', titulo: 'Tu cotización está lista', bajada: 'Descárgala, envíala o continúa al pago cuando quieras.', consejo: 'Con el código se puede volver durante 15 días, elegir una opción y pagar en línea.' },
};

/** Pantallas del flujo, en orden, para lo elegido hasta ahora. Sin producto se asume el recorrido del RC General. */
export function pantallasDe(e: EstadoFlujo, cliente: boolean): Pantalla[] {
  const ids: IdPantalla[] = ['producto'];
  if (e.producto === 'rc') ids.push('modo');
  ids.push('identidad', 'contacto');
  if (!cliente) ids.push('elabora');
  ids.push('fianza');
  if (e.producto === 'rc') {
    ids.push('clase-rc', 'nomina');
    if (e.moneda !== 'VES') ids.push('suma-rc');
    if (e.modo !== 'e') ids.push('patronal');
    if (e.modo !== 'p') ids.push('empresarial');
  } else if (e.producto === 'combo') ids.push('riesgo', 'combo');
  else if (e.producto === 'planes') {
    if (e.planRcg) ids.push('clase', 'actividad');
    else ids.push('riesgo');
    ids.push('planes');
  } else ids.push('clase', 'actividad', 'suma', 'opcion');
  ids.push('resumen');
  return ids.map((id) => ({ id, ...P[id] }));
}

/** Índice (en la lista completa) de la pantalla `sub` del paso; `sub` se recorta a las pantallas que el paso tiene. */
export function indiceDe(pantallas: Pantalla[], paso: number, sub: number): number {
  const delPaso = pantallas.map((p, i) => ({ p, i })).filter((x) => x.p.paso === paso);
  if (!delPaso.length) return 0;
  return delPaso[Math.min(Math.max(sub, 0), delPaso.length - 1)].i;
}

/** Paso y subpantalla de un índice de la lista completa. */
export function posicionDe(pantallas: Pantalla[], indice: number): { paso: number; sub: number } {
  const i = Math.min(Math.max(indice, 0), pantallas.length - 1);
  const paso = pantallas[i].paso;
  return { paso, sub: pantallas.slice(0, i).filter((p) => p.paso === paso).length };
}
