// Correo de la cotización en la VISTA CLIENTE (link público). El navegador del cliente ya no llega a
// POST /nest/api/v1/mail/send con la key del servidor (se podía mandar cualquier correo de marca a cualquier destino).
// Este middleware atiende esa ruta para las peticiones de cliente y arma él mismo el correo:
//  - plantilla fija (armarPayloadCorreo): asunto, textos y campos salen de aquí, nunca del navegador;
//  - destinatario = correo del tomador de la cotización YA guardada en Nexus (se busca por su código);
//  - del navegador solo se acepta el código de la cotización y el PDF adjunto (se valida que sea un PDF y su tamaño);
//  - límite por IP y por cotización.
// La vista admin / intermediario (sesión de Sys2000) sigue por el proxy /nest de vite.config.ts.
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Plugin } from 'vite';
import { armarPayloadCorreo, MAX_ADJUNTO_BYTES } from '../src/correo/correoCotizacion';

export const RUTA_MAIL = /^\/nest\/api\/v1\/mail\/send(\?|$)/;
/** Cuerpo JSON con el PDF en base64 (8 MB decodificados ≈ 10,7 MB) más margen. */
const MAX_CUERPO = 12 * 1024 * 1024;
const CODIGO_RE = /^[A-Za-z0-9-]{4,40}$/;
/** Vigencia de la cotización guardada en Nexus (15 días continuos). */
const VIGENCIA_DIAS = 15;
const NOMBRES: Record<string, string> = { rcg: 'Responsabilidad Civil General' };

export interface OpcionesCorreoCliente {
  /** NEST_API_URL sin / final. */
  nest: string;
  nestApiKey?: string;
  /** NEXUS_API_URL sin / final. */
  nexus: string;
  nexusApiKey?: string;
  habilitado: boolean;
  sinBase: (url: string) => string;
  esCliente: (req: IncomingMessage) => boolean;
  /** Envíos permitidos por IP y por cotización en la ventana (por defecto 5 y 3 cada 10 min). */
  maxPorIp?: number;
  maxPorCodigo?: number;
  ventanaMs?: number;
  fetch?: typeof fetch;
  ahora?: () => number;
}

function responder(res: ServerResponse, status: number, message: string) {
  res.statusCode = status;
  res.setHeader('content-type', 'application/json; charset=utf-8');
  res.end(JSON.stringify({ success: false, message }));
}

function leerCuerpo(req: IncomingMessage): Promise<Buffer | null> {
  return new Promise((resolve, reject) => {
    const partes: Buffer[] = [];
    let total = 0;
    let excedido = false;
    req.on('data', (c: Buffer) => {
      total += c.length;
      if (total > MAX_CUERPO) excedido = true;
      else partes.push(c);
    });
    req.on('end', () => resolve(excedido ? null : Buffer.concat(partes)));
    req.on('error', reject);
  });
}

/** IP del cliente: detrás de Apache (loopback) el último salto de X-Forwarded-For; si no, la del socket. */
export function ipDe(req: IncomingMessage): string {
  const socket = req.socket?.remoteAddress ?? '';
  const local = socket === '127.0.0.1' || socket === '::1' || socket === '::ffff:127.0.0.1';
  const xff = String(req.headers['x-forwarded-for'] ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  return (local && xff.length ? xff[xff.length - 1] : socket) || 'desconocida';
}

/** Contador por clave en ventana fija (memoria del proceso: un solo servidor del cotizador). */
export function crearLimite(max: number, ventanaMs: number, ahora: () => number = Date.now) {
  const usos = new Map<string, { n: number; hasta: number }>();
  return (clave: string): boolean => {
    const t = ahora();
    if (usos.size > 5000) for (const [k, v] of usos) if (v.hasta <= t) usos.delete(k);
    const u = usos.get(clave);
    if (!u || u.hasta <= t) {
      usos.set(clave, { n: 1, hasta: t + ventanaMs });
      return true;
    }
    u.n += 1;
    return u.n <= max;
  };
}

export function crearCorreoCliente(o: OpcionesCorreoCliente) {
  const ventana = o.ventanaMs ?? 10 * 60 * 1000;
  const porIp = crearLimite(o.maxPorIp ?? 5, ventana, o.ahora);
  const porCodigo = crearLimite(o.maxPorCodigo ?? 3, ventana, o.ahora);
  const pedir = o.fetch ?? fetch;

  async function enviar(req: IncomingMessage, res: ServerResponse) {
    if (!porIp(ipDe(req))) return responder(res, 429, 'Demasiados envíos. Espera unos minutos y vuelve a intentar.');
    const crudo = await leerCuerpo(req);
    if (!crudo) return responder(res, 413, 'El PDF de la cotización es demasiado grande.');
    let json: { to?: unknown; fields?: unknown; attachments?: unknown };
    try {
      const v: unknown = JSON.parse(crudo.toString('utf8'));
      json = v && typeof v === 'object' ? (v as typeof json) : {};
    } catch {
      return responder(res, 400, 'La solicitud no es un JSON válido.');
    }
    // Del navegador solo salen el código de la cotización y el PDF.
    const campos = Array.isArray(json.fields) ? (json.fields as { label?: unknown; value?: unknown }[]) : [];
    const codigo = String(campos.find((f) => f?.label === 'Cotización')?.value ?? '').trim().toUpperCase();
    if (!CODIGO_RE.test(codigo)) return responder(res, 400, 'Falta el código de la cotización.');
    const adjunto = (Array.isArray(json.attachments) ? json.attachments[0] : null) as { contentBase64?: unknown } | null;
    const pdf = Buffer.from(String(adjunto?.contentBase64 ?? ''), 'base64');
    if (pdf.length < 5 || pdf.subarray(0, 5).toString('latin1') !== '%PDF-') return responder(res, 400, 'El adjunto no es un PDF.');
    if (pdf.length > MAX_ADJUNTO_BYTES) return responder(res, 413, 'El PDF de la cotización es demasiado grande.');
    if (!porCodigo(codigo)) return responder(res, 429, 'Esta cotización ya se envió varias veces. Espera unos minutos.');

    // Destinatario: el tomador de la cotización guardada (Nexus), no lo que diga el navegador.
    let cot: { codigo?: string; producto?: string; tomador?: { nombre?: string | null; correo?: string | null } } | null = null;
    try {
      const r = await pedir(`${o.nexus}/api/cotizaciones-rc/${encodeURIComponent(codigo)}`, {
        headers: { ...(o.nexusApiKey ? { 'x-api-key': o.nexusApiKey } : {}), 'x-cotizador-origen': 'cliente' },
        signal: AbortSignal.timeout(15_000),
      });
      if (r.status === 404 || r.status === 410) return responder(res, 403, 'La cotización no existe o ya venció: no se puede enviar por correo.');
      if (!r.ok) return responder(res, 502, 'No se pudo consultar la cotización guardada.');
      cot = ((await r.json()) as { data?: typeof cot }).data ?? null;
    } catch {
      return responder(res, 502, 'Sin conexión con Exélixi Nexus.');
    }
    const destino = String(cot?.tomador?.correo ?? '').trim().toLowerCase();
    if (!destino) return responder(res, 403, 'La cotización no tiene correo del tomador.');
    const pedido = String(json.to ?? '').trim().toLowerCase();
    if (pedido && pedido !== destino) {
      return responder(res, 403, 'La cotización solo se envía al correo del tomador registrado en ella.');
    }
    let payload;
    try {
      payload = armarPayloadCorreo({
        correo: destino, nombre: String(cot?.tomador?.nombre ?? ''), numero: codigo,
        producto: NOMBRES[String(cot?.producto ?? '')] ?? 'Responsabilidad Civil', vigenciaDias: VIGENCIA_DIAS,
        pdf: new Uint8Array(pdf), nombreArchivo: `Cotizacion_${codigo}.pdf`,
      });
    } catch (e) {
      return responder(res, 400, (e as Error).message);
    }
    let r: Response;
    try {
      r = await pedir(`${o.nest}/api/v1/mail/send`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', ...(o.nestApiKey ? { apikey: o.nestApiKey } : {}) },
        body: JSON.stringify(payload), signal: AbortSignal.timeout(120_000),
      });
    } catch {
      return responder(res, 502, 'Sin conexión con nest-api.');
    }
    res.statusCode = r.status;
    res.setHeader('content-type', r.headers.get('content-type') ?? 'application/json');
    res.end(Buffer.from(await r.arrayBuffer()));
  }

  return (req: IncomingMessage, res: ServerResponse, next: () => void) => {
    if (!o.habilitado || req.method !== 'POST' || !RUTA_MAIL.test(o.sinBase(req.url ?? '')) || !o.esCliente(req)) return next();
    enviar(req, res).catch((e: Error) => {
      console.error(`[cotizador] error al enviar el correo de la cotización: ${e.message}`);
      if (!res.headersSent) responder(res, 500, 'No se pudo enviar la cotización.');
    });
  };
}

/** Plugin: va antes del proxy /nest; en vista cliente es la ÚNICA forma de enviar correo. */
export function correoCliente(o: OpcionesCorreoCliente): Plugin {
  const middleware = crearCorreoCliente(o);
  return {
    name: 'cotizador-correo-cliente',
    configureServer(server) { server.middlewares.use(middleware); },
    configurePreviewServer(server) { server.middlewares.use(middleware); },
  };
}
