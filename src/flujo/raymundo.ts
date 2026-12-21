import type { IdPantalla } from './pantallas';

/**
 * Textos de Raymundo, el asistente que acompaña cada pantalla del flujo guiado. Solo presentación: aquí se editan los
 * mensajes. Tono cercano, tuteando; sin nombres internos de sistemas, sin «vendedor» y sin sugerir culpa del cliente.
 */
export const RAYMUNDO_NOMBRE = 'Raymundo';
export const RAYMUNDO_CARGO = 'tu asesor de seguros de La Mundial';

/** Un mensaje por pantalla del flujo. */
export const MENSAJES: Record<IdPantalla, string> = {
  producto: '¡Hola! Soy Raymundo. Cuéntame de tu negocio y en pocos pasos tendrás tu cotización. Elige el seguro para empezar.',
  modo: 'Puedes cotizar la cobertura Patronal, la Empresarial o las dos juntas. Con las dos, haces un solo pago.',
  identidad: 'Dime a nombre de quién va la cotización: con el nombre y el RIF o la cédula es suficiente.',
  contacto: 'Dime a qué correo te enviamos la cotización y cómo contactarte: tu teléfono y tu dirección. Cuidamos tus datos como si fueran nuestros.',
  elabora: 'Estos datos saldrán impresos en el documento de la cotización.',
  fianza: '¿Tu cotización responde a un contrato adjudicado? Si no, solo marca «No» y seguimos.',
  clase: 'Elige la categoría que mejor describa tu negocio. Si dudas, escoge la más parecida: en el siguiente paso me das más detalle.',
  actividad: 'Cuéntame en tus palabras a qué se dedica el negocio. Entre más claro, más justa será tu cotización.',
  'clase-rc': 'Dime a qué se dedica la empresa. Primero la categoría y luego la actividad exacta.',
  nomina: 'Con la nómina de tu empresa calculamos tu prima. Si no tienes la cifra exacta, una aproximada nos sirve.',
  riesgo: 'Describe qué quieres asegurar. Esa descripción quedará en tu cotización y en la póliza.',
  suma: 'Elige cuánto quieres asegurar. Mueve el deslizador y mira cómo cambia tu prima al instante.',
  opcion: 'Tienes tres opciones: cubren lo mismo y cambian la suma y la prima. Elige la que mejor te quede.',
  'suma-rc': 'Si quieres una suma por trabajador, escríbela aquí. Si no, te propongo los límites según tu nómina.',
  patronal: 'Esta es la cobertura Patronal: protege a tu empresa frente a sus trabajadores. Elige la opción que prefieras.',
  empresarial: 'La cobertura Empresarial va en exceso de la Patronal. Elige la opción que prefieras.',
  planes: 'Estos son los planes con su prima ya calculada. Elige el que mejor te quede.',
  combo: 'Arma tu combo: marca las coberturas que quieres y escribe su suma asegurada. Las obligatorias ya van incluidas.',
  resumen: 'Tu cotización está lista. Puedes descargarla, enviarla a tu correo o seguir al pago cuando quieras.',
};

/** Pantalla «resumen» cuando ya existe el código de la cotización (éxito). */
export const MENSAJE_EXITO = '¡Listo! Ya tienes tu cotización y su código. Guárdalo: con él puedes volver durante 15 días, elegir tu opción y pagar en línea.';

/** Pantalla de consulta de una cotización por su código. */
export const MENSAJE_POR_CODIGO = 'Aquí está tu cotización. Revisa los detalles y, cuando estés listo, continúa al pago. Si tienes dudas, tu asesor de seguros de La Mundial te acompaña.';

/** Cuando falta un dato obligatorio y no hay texto de la validación. */
export const MENSAJE_FALTA_DATO = 'Casi listo: falta un dato para poder seguir. Revisa los campos marcados y continuamos.';

/** Reacciones breves a lo que el usuario elige. */
export const REACCIONES = {
  fianzaSi: 'Perfecto, con un contrato adjudicado cambian algunas coberturas. Te pido unos datos más del contrato.',
  juridico: 'Si es una empresa, al emitir te pediremos los datos de su representante legal.',
  opcion: (op: string) => `Vas con la Opción ${op}.`,
  modo: { p: 'Solo Patronal: buena elección si quieres proteger a tu empresa frente a sus trabajadores.', e: 'Solo Empresarial: la cobertura que va en exceso de la Patronal.', both: 'Las dos juntas: dos pólizas con un solo pago.' },
  plan: (nombre: string) => `Elegiste ${nombre}. Su prima y sus coberturas aparecen arriba.`,
} as const;

export interface ContextoRaymundo {
  /** J/G: persona jurídica o gobierno. */
  juridico: boolean;
  contrato: boolean;
  opcionRcg: 'I' | 'II' | 'III';
  opcionP: string;
  opcionE: string;
  modo: 'p' | 'e' | 'both';
  producto: string | null;
  plan: string;
  codigo: boolean;
}

const OPCION_ELEGIDA = new Set(['I', 'II', 'III']);

/** Mensaje de la pantalla, con la reacción a lo elegido cuando aplica. */
export function mensajeRaymundo(id: IdPantalla, c: ContextoRaymundo): string {
  const base = MENSAJES[id];
  switch (id) {
    case 'modo': return c.producto === 'rc' ? `${base} ${REACCIONES.modo[c.modo]}` : base;
    case 'identidad': return c.juridico ? `${base} ${REACCIONES.juridico}` : base;
    case 'fianza': return c.contrato ? REACCIONES.fianzaSi : base;
    case 'opcion': return OPCION_ELEGIDA.has(c.opcionRcg) ? `${base} ${REACCIONES.opcion(c.opcionRcg)}` : base;
    case 'patronal': return c.opcionP && OPCION_ELEGIDA.has(c.opcionP) ? `${base} ${REACCIONES.opcion(c.opcionP)}` : base;
    case 'empresarial': return c.opcionE && OPCION_ELEGIDA.has(c.opcionE) ? `${base} ${REACCIONES.opcion(c.opcionE)}` : base;
    case 'planes': return c.plan ? `${base} ${REACCIONES.plan(c.plan)}` : base;
    case 'resumen': return c.codigo ? MENSAJE_EXITO : base;
    default: return base;
  }
}

const INTERNO = /sis\s?2000|nexus|sysip|ex[eé]lixi|\bqa\b|nest-?api|\bsp\b|log de/i;
/** Texto de un error de validación apto para mostrar al cliente (sin nombres internos); si no, el genérico. */
export const textoFalta = (detalle?: string): string => {
  const d = (detalle ?? '').trim();
  return d && !INTERNO.test(d) ? `Casi listo: ${d.charAt(0).toLowerCase()}${d.slice(1)}` : MENSAJE_FALTA_DATO;
};
