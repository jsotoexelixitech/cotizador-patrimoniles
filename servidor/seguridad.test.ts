// Fallas de seguridad corregidas: H4 (mail/send abierto en vista cliente) y H5 (rutas del canal sin firma).
import { createHmac } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { Readable } from 'node:stream';
import { describe, expect, it, vi } from 'vitest';
import { crearCorreoCliente, type OpcionesCorreoCliente } from './correoCliente';
import { CABECERA_FIRMA, CABECERA_TS, cabecerasFirmaRuta, rutaFirmada } from './proxyNexus';

const PDF = Buffer.concat([Buffer.from('%PDF-1.7\n'), Buffer.alloc(64, 1)]).toString('base64');
const cuerpoCliente = (x: Record<string, unknown> = {}) => ({
  to: 'tomador@cliente.test', template: 'branded',
  data: { subject: 'Asunto del navegador', title: 'Título del navegador', intro: 'Texto libre del navegador', ctaUrl: 'https://malo.test' },
  fields: [{ label: 'Cotización', value: 'RCG-ABC123' }],
  attachments: [{ filename: 'x.pdf', contentBase64: PDF, contentType: 'application/pdf' }],
  ...x,
});

function peticion(body: unknown, { url = '/nest/api/v1/mail/send', ip = '10.0.0.9', method = 'POST' } = {}) {
  const req = Readable.from([Buffer.from(JSON.stringify(body))]) as unknown as IncomingMessage;
  Object.assign(req, { method, url, headers: {}, socket: { remoteAddress: ip } });
  return req;
}
function respuesta() {
  const r = { statusCode: 200, headersSent: false, cuerpo: '', setHeader: vi.fn(), end: (b?: Buffer | string) => { r.cuerpo = b ? b.toString() : ''; r.headersSent = true; fin(); } };
  let fin = () => {};
  const listo = new Promise<void>((ok) => { fin = ok; });
  return { res: r as unknown as ServerResponse, r, listo };
}

function montar(x: Partial<OpcionesCorreoCliente> = {}, cot: unknown = { codigo: 'RCG-ABC123', producto: 'rcg', tomador: { nombre: 'Ana Pérez', correo: 'Tomador@Cliente.test' } }) {
  const llamadas: { url: string; init?: RequestInit }[] = [];
  const fetchFalso = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
    llamadas.push({ url: String(url), init });
    if (String(url).includes('/api/cotizaciones-rc/')) {
      return cot ? new Response(JSON.stringify({ success: true, data: cot }), { status: 200 }) : new Response('{}', { status: 404 });
    }
    return new Response(JSON.stringify({ success: true }), { status: 201, headers: { 'content-type': 'application/json' } });
  }) as unknown as typeof fetch;
  const mw = crearCorreoCliente({
    nest: 'http://nest.test', nestApiKey: 'KEY-NEST', nexus: 'http://nexus.test', nexusApiKey: 'KEY-NEXUS', habilitado: true,
    sinBase: (u) => u, esCliente: () => true, fetch: fetchFalso, ...x,
  });
  const enviar = async (body: unknown, o?: Parameters<typeof peticion>[1]) => {
    const { res, r, listo } = respuesta();
    const next = vi.fn();
    mw(peticion(body, o), res, next);
    if (!next.mock.calls.length) await listo;
    return { r, next };
  };
  const aNest = () => llamadas.filter((l) => l.url === 'http://nest.test/api/v1/mail/send');
  return { enviar, aNest, llamadas };
}

describe('H4 · correo en vista cliente: solo plantilla fija al tomador de la cotización guardada', () => {
  it('no reenvía el correo del navegador: destinatario, asunto y textos salen del servidor', async () => {
    const { enviar, aNest } = montar();
    const { r } = await enviar(cuerpoCliente());
    expect(r.statusCode).toBe(201);
    const enviado = JSON.parse(String(aNest()[0].init?.body));
    expect(enviado.to).toBe('tomador@cliente.test');
    expect(enviado.data.subject).toBe('La Mundial de Seguros | Cotización N.º RCG-ABC123');
    expect(JSON.stringify(enviado)).not.toMatch(/navegador|malo\.test/);
    expect(enviado.data.ctaUrl).toBeUndefined();
    expect(enviado.attachments).toHaveLength(1);
    expect(enviado.attachments[0].filename).toBe('Cotizacion_RCG-ABC123.pdf');
  });

  it('otro destinatario, cotización inexistente, sin código o adjunto que no es PDF: no sale ningún correo', async () => {
    const casos: [unknown, unknown, number][] = [
      [cuerpoCliente({ to: 'victima@otro.test' }), undefined, 403],
      [cuerpoCliente(), null, 403],
      [cuerpoCliente({ fields: [] }), undefined, 400],
      [cuerpoCliente({ attachments: [{ contentBase64: Buffer.from('<html>').toString('base64') }] }), undefined, 400],
    ];
    for (const [body, cot, status] of casos) {
      const { enviar, aNest } = cot === undefined ? montar() : montar({}, cot);
      const { r } = await enviar(body);
      expect(r.statusCode).toBe(status);
      expect(aNest()).toHaveLength(0);
    }
  });

  it('límite por IP y por cotización', async () => {
    const { enviar, aNest } = montar({ maxPorIp: 2, maxPorCodigo: 10 });
    expect((await enviar(cuerpoCliente())).r.statusCode).toBe(201);
    expect((await enviar(cuerpoCliente())).r.statusCode).toBe(201);
    expect((await enviar(cuerpoCliente())).r.statusCode).toBe(429);
    expect((await enviar(cuerpoCliente(), { ip: '10.0.0.10' })).r.statusCode).toBe(201);
    expect(aNest()).toHaveLength(3);
    const porCodigo = montar({ maxPorIp: 10, maxPorCodigo: 1 });
    expect((await porCodigo.enviar(cuerpoCliente())).r.statusCode).toBe(201);
    expect((await porCodigo.enviar(cuerpoCliente(), { ip: '10.0.0.11' })).r.statusCode).toBe(429);
  });

  it('la vista admin / intermediario y otras rutas no pasan por aquí (siguen por el proxy)', async () => {
    expect((await montar({ esCliente: () => false }).enviar(cuerpoCliente())).next).toHaveBeenCalled();
    expect((await montar().enviar(cuerpoCliente(), { url: '/nest/api/v1/valrep/planes/riesgos-generales', method: 'GET' })).next).toHaveBeenCalled();
  });
});

describe('H5 · firma de las rutas del canal hacia Nexus', () => {
  const SECRETO = 'secreto-compartido-del-cotizador-de-pruebas-32+';
  it('firma origen, método, ruta (sin query ni prefijo) y timestamp con el contrato de nexus-api', () => {
    const h = cabecerasFirmaRuta(SECRETO, 'post', '/api/cotizaciones-rc/RCG-1/emitir-pendiente', 1765000000000);
    expect(h[CABECERA_TS]).toBe('1765000000000');
    expect(h[CABECERA_FIRMA]).toBe(
      createHmac('sha256', SECRETO).update('admin\nPOST\n/api/cotizaciones-rc/RCG-1/emitir-pendiente\n1765000000000').digest('hex'),
    );
    expect(rutaFirmada('/nexus-api/api/cotizaciones-rc/?vigencia=todas')).toBe('/api/cotizaciones-rc');
    expect(rutaFirmada('/api/cotizaciones-rc/RCG-1?admin=1')).toBe('/api/cotizaciones-rc/RCG-1');
  });
  it('sin secreto no inventa firma', () => {
    expect(cabecerasFirmaRuta(undefined, 'GET', '/api/cotizaciones-rc')).toEqual({});
  });
});
