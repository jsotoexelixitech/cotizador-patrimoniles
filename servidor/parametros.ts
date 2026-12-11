// Parámetros de tarifa compartidos (pantalla «Parámetros»): un solo juego para todos, guardado en este servidor.
//   GET  {base}/config/parametros → los vigentes (con los oficiales del código si nadie ha guardado)
//   POST {base}/config/parametros → los guarda el área Técnica { base: versión que editó, rcg, rc }; 409 si otro guardó antes
// Archivo COTIZADOR_PARAMETROS_ARCHIVO (por defecto ~/datos-cotizador-rc/parametros.json), fuera del repositorio para que
// un despliegue no lo toque. Cada guardado deja copia en historial/. Antes se guardaban en el navegador de cada quien.
import { copyFileSync, existsSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import type { Plugin } from 'vite';
import { completarParametros, parametrosOficiales, validarParametros, type ParametrosVigentes } from '../src/tarifas/parametrosCompartidos';
import { actorDeSesion, leerCuerpo, puedeResolverRevision, responderSesionInvalida, sesionResuelta, type ConfigSso } from './sesionSso';

export const archivoParametros = (ruta?: string): string => ruta || join(homedir(), 'datos-cotizador-rc', 'parametros.json');

export class ConflictoParametros extends Error {}

export interface AlmacenParametros {
  leer: () => ParametrosVigentes;
  guardar: (json: unknown, base: number, quien: string) => ParametrosVigentes;
}

/** Lee y guarda el archivo. Si existe pero está dañado lanza: no se vuelve en silencio a la tarifa del código. */
export function almacenParametros(archivo: string): AlmacenParametros {
  let cache: { marca: string; valor: ParametrosVigentes } | null = null;
  const leer = (): ParametrosVigentes => {
    if (!existsSync(archivo)) return { ...parametrosOficiales(), version: 0, actualizado: null, actualizadoPor: null };
    const s = statSync(archivo);
    const marca = `${s.mtimeMs}-${s.size}-${s.ino}`;
    if (cache?.marca === marca) return cache.valor;
    const j = JSON.parse(readFileSync(archivo, 'utf8')) as ParametrosVigentes;
    const valor = { ...validarParametros(completarParametros(j)), version: Number(j.version) || 1, actualizado: j.actualizado ?? null, actualizadoPor: j.actualizadoPor ?? null };
    cache = { marca, valor };
    return valor;
  };
  return {
    leer,
    guardar: (json, base, quien) => {
      const p = validarParametros(json);
      const actual = leer();
      if (actual.version !== base) {
        throw new ConflictoParametros(`${actual.actualizadoPor ?? 'Otra persona'} guardó otros parámetros después de que empezaste a editar.`);
      }
      const nuevo: ParametrosVigentes = { version: actual.version + 1, actualizado: new Date().toISOString(), actualizadoPor: quien, ...p };
      const historial = join(dirname(archivo), 'historial');
      mkdirSync(historial, { recursive: true });
      const tmp = `${archivo}.${process.pid}.tmp`;
      writeFileSync(tmp, JSON.stringify(nuevo, null, 2));
      copyFileSync(tmp, join(historial, `parametros-v${nuevo.version}.json`));
      renameSync(tmp, archivo);
      cache = null;
      return leer();
    },
  };
}

export interface OpcionesParametros {
  almacen: AlmacenParametros;
  sso: ConfigSso;
  sinBase: (url: string) => string;
  esCliente: (req: IncomingMessage) => boolean;
  /** Producción: guardar exige sesión de Sys2000 del área Técnica. */
  exigirSesionTecnica: boolean;
  /** false = link público de Pastora. */
  habilitado: boolean;
}

function responder(res: ServerResponse, status: number, cuerpo: unknown) {
  res.statusCode = status;
  res.setHeader('content-type', 'application/json; charset=utf-8');
  res.setHeader('cache-control', 'no-store');
  res.end(JSON.stringify(cuerpo));
}

export async function atenderParametros(o: OpcionesParametros, req: IncomingMessage, res: ServerResponse) {
  if (req.method === 'GET') {
    try {
      return responder(res, 200, { success: true, data: o.almacen.leer() });
    } catch (e) {
      console.error(`[cotizador] no se pudieron leer los parámetros guardados: ${(e as Error).message}`);
      return responder(res, 500, { success: false, message: 'No se pudo leer la tarifa vigente.' });
    }
  }
  if (req.method !== 'POST') return responder(res, 405, { success: false, message: 'Método no permitido.' });
  const sesion = await sesionResuelta(req, o.sso);
  if (sesion.modo === 'invalida') return responderSesionInvalida(res, sesion);
  if (!puedeResolverRevision(sesion, o.esCliente(req), o.sso, o.exigirSesionTecnica)) {
    return responder(res, 403, { success: false, message: 'Solo el área Técnica de La Mundial puede guardar los parámetros.' });
  }
  const recibido = await leerCuerpo(req);
  if (!recibido) return responder(res, 413, { success: false, message: 'Los parámetros son demasiado grandes.' });
  let json: { base?: unknown } | null;
  try {
    json = JSON.parse(recibido.toString('utf8')) as { base?: unknown } | null;
  } catch {
    return responder(res, 400, { success: false, message: 'Los parámetros no son un JSON válido.' });
  }
  const a = actorDeSesion(sesion);
  const quien = a ? a.nombre || a.login || `Usuario ${a.cusuario}` : 'Administrador (vista local)';
  try {
    validarParametros(json);
  } catch (e) {
    return responder(res, 400, { success: false, message: (e as Error).message });
  }
  try {
    const data = o.almacen.guardar(json, Number(json?.base ?? -1), quien);
    console.log(`[cotizador] parámetros v${data.version} guardados por ${quien} (cusuario ${a?.cusuario ?? '—'})`);
    return responder(res, 200, { success: true, data });
  } catch (e) {
    if (e instanceof ConflictoParametros) return responder(res, 409, { success: false, message: e.message });
    console.error(`[cotizador] no se pudieron guardar los parámetros: ${(e as Error).message}`);
    return responder(res, 500, { success: false, message: 'No se pudieron guardar los parámetros en el servidor.' });
  }
}

export function parametrosCompartidos(o: OpcionesParametros): Plugin {
  const middleware = (req: IncomingMessage, res: ServerResponse, next: () => void) => {
    if (!o.habilitado || !/^\/config\/parametros(\?|$)/.test(o.sinBase(req.url ?? ''))) return next();
    atenderParametros(o, req, res).catch((e: Error) => {
      console.error(`[cotizador] error en parámetros: ${e.message}`);
      if (!res.headersSent) responder(res, 500, { success: false, message: 'No se pudieron procesar los parámetros.' });
    });
  };
  return {
    name: 'cotizador-parametros-compartidos',
    configureServer(server) { server.middlewares.use(middleware); },
    configurePreviewServer(server) { server.middlewares.use(middleware); },
  };
}
