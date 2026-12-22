// SSO de Nexus: quién cotiza. Desde Sys2000 (SysIP) el intermediario entra con `?nexus_token=` (sso-delegate de Nexus,
// target `cotizador-rc`); el servidor del cotizador valida ese token (servidor/sesionSso.ts) y de él, y solo de él,
// salen el productor y el usuario que llevan la cotización guardada y la emisión (modo intermediario). Sin token es la
// landing web de La Mundial (modo web): productor La Mundial directo, como siempre.
// Módulo puro (sin React, window ni import.meta.env): lo usan el servidor (decide) y la pantalla (solo muestra).

/** Productor de la venta directa de La Mundial (canal web) cuando no se configura VITE_RCG_PLANES_CPRODUCTOR. */
export const PRODUCTOR_WEB_POR_DEFECTO = 80080;

/** Usuario de Sys2000 que entró por el SSO, tal como viene en la metadata del nexus_token ya validado. */
export interface ActorSso {
  cusuario: string | null;
  /** Productor del token; null = el usuario no trae productor propio (se usa el de La Mundial directo). */
  cproductor: number | null;
  crol: string | null;
  email: string | null;
  /** Nombre del usuario en Sys2000 (xusuario). */
  nombre: string | null;
  /** Login de Sys2000 (xlogin). */
  login: string | null;
  /** Nombre del canal o productor (xcanal) o el canal. */
  canal: string | null;
  empresaId: number;
  submoduloId: number;
}

export type ModoSesion = 'web' | 'intermediario';

/**
 * Intermediario que un usuario TÉCNICO elige para la emisión (en vez del productor de su sesión), ya validado por el
 * servidor contra nest-api (existe y está activo). `nombre` es maproduc.xproductor.
 */
export interface IntermediarioElegido { cproductor: number; nombre: string }

/**
 * Campo del body (navegador → servidor del cotizador) con el código del intermediario elegido. Es distinto de
 * `productor`/`cproductor`, que el servidor descarta siempre: solo se respeta `productor_elegido` y únicamente si el
 * actor del nexus_token validado es técnico y el intermediario existe y está activo. En otro caso se ignora.
 */
export const CAMPO_PRODUCTOR_ELEGIDO = 'productor_elegido';

/** Respuesta de GET {base}/sso/sesion. */
export interface SesionCotizador {
  modo: ModoSesion;
  /** Productor con el que se guarda y se emite. */
  productor: number;
  actor: ActorSso | null;
  /** Solo el área Técnica ve y usa Parámetros; lo decide el servidor (src/sso/tecnica.ts). Sin token: false. */
  puedeParametros: boolean;
  /** Puede elegir el intermediario de la emisión: Técnica, o un usuario del SSO sin productor en el token. Lo decide el servidor. */
  puedeElegirProductor: boolean;
  /** Usuario del SSO sin productor: no se guarda ni se emite con el de La Mundial directo hasta que elija uno. */
  requiereProductor: boolean;
}

/**
 * ¿Puede este usuario del SSO elegir el intermediario de la emisión? Técnica siempre; el resto solo si su token no trae
 * productor (no tiene uno propio con que emitir). Un intermediario con productor propio emite siempre con el suyo.
 */
export const puedeElegirProductor = (actor: Pick<ActorSso, 'cproductor'> | null, esTecnico: boolean): boolean => !!actor && (esTecnico || actor.cproductor === null);

/** Creador que se guarda con la cotización en Nexus (cotizaciones-rc). La cotización web no lleva creador. */
export interface CreadorCotizacion {
  modo: 'intermediario';
  cusuario: string | null;
  cproductor: number | null;
  crol: string | null;
  email: string | null;
  nombre: string | null;
  login: string | null;
  canal: string | null;
  /** Solo si un técnico eligió otro intermediario (validado por el servidor): «emitida por [creador] para [intermediario]». */
  intermediario?: IntermediarioElegido;
}

type Obj = Record<string, unknown>;
const esObj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v);

/** Texto corto o null (los códigos de Sys2000 llegan como número o como texto). */
const texto = (v: unknown, max = 150): string | null => {
  if (typeof v !== 'string' && typeof v !== 'number') return null;
  const s = String(v).trim();
  return s ? s.slice(0, max) : null;
};

/** Entero positivo o null. */
export const enteroPositivo = (v: unknown): number | null => {
  const s = typeof v === 'number' ? String(v) : typeof v === 'string' ? v.trim() : '';
  if (!/^\d{1,10}$/.test(s)) return null;
  const n = Number(s);
  return n > 0 ? n : null;
};

/** Actor a partir de la metadata de un nexus_token cuya firma ya se verificó. */
export function actorDeMetadata(meta: unknown, empresaId: number, submoduloId: number): ActorSso {
  const m = esObj(meta) ? meta : {};
  return {
    cusuario: texto(m.cusuario, 40),
    // Sin cproductor propio, el productor del token es el canal «P» (citem) que manda el SSO de SysIP.
    cproductor: enteroPositivo(m.cproductor) ?? (texto(m.centidad, 5)?.toUpperCase() === 'P' ? enteroPositivo(m.citem) : null),
    crol: texto(m.crol, 40),
    email: texto(m.email, 150),
    nombre: texto(m.xusuario, 150),
    login: texto(m.xlogin, 80),
    canal: texto(m.xcanal, 150) ?? texto(m.canal, 50),
    empresaId,
    submoduloId,
  };
}

/** Productor efectivo: el del token validado o, sin token (o sin productor en el token), el de La Mundial directo. */
export const productorDe = (actor: ActorSso | null, productorWeb: number): number => actor?.cproductor ?? productorWeb;

export function sesionDeActor(actor: ActorSso | null, productorWeb: number, puedeParametros = false): SesionCotizador {
  return {
    modo: actor ? 'intermediario' : 'web', productor: productorDe(actor, productorWeb), actor, puedeParametros: !!actor && puedeParametros,
    puedeElegirProductor: puedeElegirProductor(actor, puedeParametros), requiereProductor: !!actor && actor.cproductor === null,
  };
}

export function creadorDe(actor: ActorSso | null, elegido?: IntermediarioElegido | null): CreadorCotizacion | null {
  if (!actor) return null;
  const { cusuario, cproductor, crol, email, nombre, login, canal } = actor;
  return { modo: 'intermediario', cusuario, cproductor, crol, email, nombre, login, canal, ...(elegido ? { intermediario: elegido } : {}) };
}

/** Código de intermediario que el navegador pidió con `productor_elegido` (entero positivo) o null. */
export const productorElegidoDe = (body: unknown): number | null => (esObj(body) ? enteroPositivo(body[CAMPO_PRODUCTOR_ELEGIDO]) : null);

/** Códigos pedidos en los bodies de `datos.emisiones` de una cotización (sin repetir). */
export function productoresElegidosEnCotizacion(cuerpo: unknown): number[] {
  const emisiones = esObj(cuerpo) && esObj(cuerpo.datos) ? cuerpo.datos.emisiones : null;
  if (!esObj(emisiones)) return [];
  const ids = Object.values(emisiones).flatMap((v) => (Array.isArray(v) ? v : [v])).map(productorElegidoDe).filter((n): n is number => n !== null);
  return [...new Set(ids)];
}

/** Límites de DatoBienDto en nest-api (etiqueta 60, valor 190). */
const MAX_ETIQUETA = 60;
const MAX_VALOR = 190;
const ETIQUETA_EMITIDO_POR = 'Emitido por';
const ETIQUETA_INTERMEDIARIO = 'Intermediario';
const recortar = (v: string, max: number) => v.replace(/\s+/g, ' ').trim().slice(0, max).trim();

/** «Emitido por»: nombre o login del actor y su usuario de Sys2000. */
export const textoEmitidoPor = (a: Pick<ActorSso, 'nombre' | 'login' | 'cusuario'>): string =>
  `${nombreActor(a)}${a.cusuario && (a.nombre || a.login) ? ` (usuario ${a.cusuario})` : ''}`;

/**
 * datos_bien de la emisión con «Emitido por» y, si el técnico eligió otro intermediario, «Intermediario». Se agregan al
 * final de los datos existentes y se descartan los que el navegador mande con esas mismas etiquetas (no se suplantan).
 */
export function datosBienConEmisor(existentes: unknown, actor: ActorSso, elegido?: IntermediarioElegido | null): { etiqueta: string; valor: string }[] {
  const previos = (Array.isArray(existentes) ? existentes : []).filter((d): d is { etiqueta: string; valor: string } =>
    esObj(d) && typeof d.etiqueta === 'string' && typeof d.valor === 'string'
    && ![ETIQUETA_EMITIDO_POR, ETIQUETA_INTERMEDIARIO].includes(d.etiqueta.trim()));
  const nuevos = [{ etiqueta: ETIQUETA_EMITIDO_POR, valor: textoEmitidoPor(actor) }];
  if (elegido) nuevos.push({ etiqueta: ETIQUETA_INTERMEDIARIO, valor: `${elegido.cproductor} - ${elegido.nombre}` });
  return [...previos, ...nuevos.map((d) => ({ etiqueta: recortar(d.etiqueta, MAX_ETIQUETA), valor: recortar(d.valor, MAX_VALOR) }))];
}

/** Cómo se muestra el intermediario: nombre, si no el login, si no el código de usuario. */
export const nombreActor = (a: Pick<ActorSso, 'nombre' | 'login' | 'cusuario'>): string =>
  a.nombre ?? a.login ?? (a.cusuario ? `usuario ${a.cusuario}` : 'usuario de Sys2000');

/** cusuario como número si es numérico (Sis2000), si no como texto. */
const cusuarioSis = (v: string): number | string => (/^\d{1,10}$/.test(v) ? Number(v) : v);

/**
 * Productor y usuario de una emisión: los del token (intermediario) o los de La Mundial directo (web). El valor que
 * traiga el body del navegador se descarta siempre. `clave`: `productor` (riesgos-generales/emision) o `cproductor`
 * (partner patrimonial /emit). `elegido`: intermediario que un técnico pidió con `productor_elegido` y que el servidor ya
 * validó (el llamador decide si el actor es técnico); `productor_elegido` nunca llega a nest-api. Con actor, la emisión
 * de riesgos-generales lleva «Emitido por» (y «Intermediario») en datos_bien.
 */
export function conActorEnEmision(body: Obj, actor: ActorSso | null, productorWeb: number, clave: 'productor' | 'cproductor' = 'productor', elegido?: IntermediarioElegido | null): Obj {
  const { cusuario: _descartado, [CAMPO_PRODUCTOR_ELEGIDO]: _pedido, ...resto } = body;
  const usado = actor ? elegido ?? null : null;
  return {
    ...resto,
    [clave]: usado?.cproductor ?? productorDe(actor, productorWeb),
    ...(actor?.cusuario ? { cusuario: cusuarioSis(actor.cusuario) } : {}),
    ...(actor && clave === 'productor' ? { datos_bien: datosBienConEmisor(resto.datos_bien, actor, usado) } : {}),
  };
}

/**
 * POST /api/cotizaciones-rc: aplica la sesión al cuerpo antes de firmarlo y mandarlo a Nexus. `creador` sale del
 * token validado (o se quita: cotización web) y cada body de emisión de `datos.emisiones` lleva el productor y el
 * usuario de la sesión, así Nexus emite con ellos cuando el cliente paga. Devuelve un objeto nuevo.
 */
export function aplicarSesionACotizacion(cuerpo: unknown, actor: ActorSso | null, productorWeb: number, elegidos?: ReadonlyMap<number, IntermediarioElegido>): unknown {
  if (!esObj(cuerpo)) return cuerpo;
  const { creador: _descartado, ...resto } = cuerpo;
  const elegidoDe = (b: unknown) => { const id = productorElegidoDe(b); return id !== null && elegidos ? elegidos.get(id) ?? null : null; };
  const creador = creadorDe(actor, actor ? productoresElegidosEnCotizacion(cuerpo).map((id) => elegidos?.get(id)).find(Boolean) : null);
  const salida: Obj = { ...resto, ...(creador ? { creador } : {}) };
  const datos = resto.datos;
  if (esObj(datos) && esObj(datos.emisiones)) {
    const emisiones = Object.fromEntries(Object.entries(datos.emisiones).map(([opcion, v]) => {
      const aplicar = (b: unknown) => (esObj(b) ? conActorEnEmision(b, actor, productorWeb, 'productor', elegidoDe(b)) : b);
      return [opcion, Array.isArray(v) ? v.map(aplicar) : aplicar(v)];
    }));
    salida.datos = { ...datos, emisiones };
  }
  return salida;
}

/** Ramo de Pastora: su formulario admin deja escribir el productor a propósito; sin SSO no se toca. */
const RAMO_PASTORA = 25;

/**
 * Emisión directa por nest-api (solo QA). Con sesión de intermediario: siempre su productor y usuario. Sin sesión: el
 * productor de La Mundial directo, salvo Pastora (formulario admin con productor propio). null = no se toca.
 */
export function aplicarSesionAEmision(cuerpo: unknown, actor: ActorSso | null, productorWeb: number, clave: 'productor' | 'cproductor', elegido?: IntermediarioElegido | null): Obj | null {
  if (!esObj(cuerpo)) return null;
  const cramo = clave === 'cproductor' && esObj(cuerpo.keys) ? Number(cuerpo.keys.cramo) : Number(cuerpo.cramo);
  if (!actor && cramo === RAMO_PASTORA) return null;
  return conActorEnEmision(cuerpo, actor, productorWeb, clave, elegido);
}
