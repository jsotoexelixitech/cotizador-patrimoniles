// Consulta del beneficiario final: ruta propia del servidor del cotizador (como clienteBusqueda). Solo J, solo lo mínimo,
// el nombre del BF solo con sesión de Sys2000, límite por IP en la vista cliente; el proxy /nest sigue bloqueando la ruta.
import { createHmac } from 'node:crypto';
import { createServer as crearHttp, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createServer as crearVite, type ViteDevServer } from 'vite';
import { consultaDeRespuesta, consultarBfEnNest } from './consultaBf';
import { rutaNestBloqueada } from './rutasNest';

const SECRETO = 'tenant-secret-de-prueba-con-32-caracteres!!';
const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64url');
function token(payload: Record<string, unknown>) {
  const h = b64({ alg: 'HS256', typ: 'JWT' });
  const p = b64(payload);
  return `${h}.${p}.${createHmac('sha256', SECRETO).update(`${h}.${p}`).digest('base64url')}`;
}
const ahora = Math.floor(Date.now() / 1000);
const valido = () => token({ type: 'tenant_access', empresaId: 7, submoduloId: 40, iat: ahora, exp: ahora + 3600, metadata: { cusuario: '20364172', cproductor: '1051', xlogin: 'aperez' } });

const CON_BF = { status: true, data: { activo: true, existe: true, cci_rif: 123456789, cid: 'J-12345678-9', tipo: 'J', nombre: 'INVERSIONES EJEMPLO, C.A.', tiene_bf: true, beneficiario_final: { cid: 'V-12•••678', tipo: 'N', nombre: 'ANA GOMEZ' } } };

describe('consultaDeRespuesta: solo lo mínimo', () => {
  it('con BF: activo, tieneBf y el nombre del BF; nunca la razón social ni el documento', () => {
    const c = consultaDeRespuesta(CON_BF);
    expect(c).toEqual({ activo: true, tieneBf: true, bfNombre: 'ANA GOMEZ' });
    expect(JSON.stringify(c)).not.toMatch(/INVERSIONES|12•••|123456789/);
  });
  it('sin BF, apagado o respuesta rara', () => {
    expect(consultaDeRespuesta({ status: true, data: { activo: true, existe: false, tiene_bf: false } })).toEqual({ activo: true, tieneBf: false });
    expect(consultaDeRespuesta({ status: true, data: { activo: false } })).toEqual({ activo: false, tieneBf: false });
    expect(consultaDeRespuesta({ data: { existe: true } })).toBeNull();
    expect(consultaDeRespuesta('x')).toBeNull();
  });
});

describe('consultarBfEnNest', () => {
  it('POST con la key del servidor; sin key o con error HTTP devuelve null', async () => {
    const vistos: { url: string; key: unknown; body: unknown }[] = [];
    const falso = (async (url: string, init: RequestInit) => {
      vistos.push({ url, key: (init.headers as Record<string, string>).apikey, body: JSON.parse(String(init.body)) });
      return new Response(JSON.stringify(CON_BF), { status: 200 });
    }) as unknown as typeof fetch;
    expect(await consultarBfEnNest({ nest: 'http://nest', nestApiKey: 'K', fetch: falso }, 'J', '123456789')).toMatchObject({ tieneBf: true });
    expect(vistos).toEqual([{ url: 'http://nest/api/v1/beneficiario-final/consulta', key: 'K', body: { tipo_cedula: 'J', rif: '123456789' } }]);
    expect(await consultarBfEnNest({ nest: 'http://nest', fetch: falso }, 'J', '1')).toBeNull();
    const prohibido = (async () => new Response('{}', { status: 403 })) as unknown as typeof fetch;
    expect(await consultarBfEnNest({ nest: 'http://nest', nestApiKey: 'K', fetch: prohibido }, 'J', '1')).toBeNull();
  });
});

describe('servidor real: GET /bf/consulta y guarda antes de pagar', () => {
  let nest: Server;
  let nexus: Server;
  let vite: ViteDevServer;
  let base = '';
  const consultas: unknown[] = [];
  const posts: string[] = [];
  let respuestaNest: { status: number; body: unknown } = { status: 200, body: CON_BF };
  let cot: unknown = null;
  const entorno = ['NEST_API_URL', 'NEST_API_KEY', 'NEXUS_API_URL', 'NEXUS_API_KEY', 'TENANT_TOKEN_SECRET'];
  const previo = Object.fromEntries(entorno.map((k) => [k, process.env[k]]));

  beforeAll(async () => {
    nest = crearHttp((req, res) => {
      let b = '';
      req.on('data', (c) => { b += c; });
      req.on('end', () => {
        if (/sis2000/.test(req.url ?? '')) { res.statusCode = 404; res.end('{}'); return; }
        consultas.push({ url: req.url, apikey: req.headers.apikey, body: b ? JSON.parse(b) : null });
        res.statusCode = respuestaNest.status;
        res.setHeader('content-type', 'application/json');
        res.end(JSON.stringify(respuestaNest.body));
      });
    });
    nexus = crearHttp((req, res) => {
      res.setHeader('content-type', 'application/json');
      if (req.method === 'GET') return res.end(JSON.stringify({ success: true, data: cot }));
      posts.push(`${req.method} ${req.url}`);
      req.resume();
      res.end(JSON.stringify({ success: true, data: { checkoutUrl: 'https://pago.test/x' } }));
    });
    await Promise.all([nest, nexus].map((s) => new Promise<void>((ok) => s.listen(0, '127.0.0.1', ok))));
    process.env.NEST_API_URL = `http://127.0.0.1:${(nest.address() as AddressInfo).port}`;
    process.env.NEST_API_KEY = 'KEY-NEST-PRUEBA';
    process.env.NEXUS_API_URL = `http://127.0.0.1:${(nexus.address() as AddressInfo).port}`;
    process.env.NEXUS_API_KEY = 'KEY-NEXUS-PRUEBA';
    process.env.TENANT_TOKEN_SECRET = SECRETO;
    vite = await crearVite({
      configFile: join(process.cwd(), 'vite.config.ts'), mode: 'test', logLevel: 'silent', cacheDir: mkdtempSync(join(tmpdir(), 'cotiz-vite-')),
      server: { host: '127.0.0.1', port: 0, strictPort: false, hmr: false, ws: false, watch: null },
    });
    await vite.listen();
    base = `http://127.0.0.1:${(vite.httpServer!.address() as AddressInfo).port}`;
  }, 60_000);

  afterAll(async () => {
    await vite?.close();
    await Promise.all([nest, nexus].map((s) => new Promise((ok) => s?.close(ok))));
    for (const k of entorno) { if (previo[k] === undefined) delete process.env[k]; else process.env[k] = previo[k]; }
  });

  it('con sesión de Sys2000: tieneBf y el nombre del BF; consulta nest-api con la key del servidor', async () => {
    consultas.length = 0;
    const r = await fetch(`${base}/bf/consulta?tipo=J&documento=123456789`, { headers: { 'x-nexus-token': valido() } });
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ success: true, data: { activo: true, tieneBf: true, bfNombre: 'ANA GOMEZ' } });
    expect(consultas).toEqual([{ url: '/api/v1/beneficiario-final/consulta', apikey: 'KEY-NEST-PRUEBA', body: { tipo_cedula: 'J', rif: '123456789' } }]);
  });

  it('vista cliente (sin sesión): solo activo y tieneBf, nunca el nombre', async () => {
    const r = await fetch(`${base}/bf/consulta?tipo=J&documento=123456789`);
    expect(r.status).toBe(200);
    const cuerpo = await r.json();
    expect(cuerpo).toEqual({ success: true, data: { activo: true, tieneBf: true } });
    expect(JSON.stringify(cuerpo)).not.toMatch(/ANA|GOMEZ|INVERSIONES/);
  });

  it('solo J, documento válido, solo GET y token inválido = 401', async () => {
    expect((await fetch(`${base}/bf/consulta?tipo=V&documento=12345678`)).status).toBe(400);
    expect((await fetch(`${base}/bf/consulta?tipo=J&documento=12`)).status).toBe(400);
    expect((await fetch(`${base}/bf/consulta?tipo=J&documento=123456789`, { method: 'POST' })).status).toBe(405);
    expect((await fetch(`${base}/bf/consulta?tipo=J&documento=123456789`, { headers: { 'x-nexus-token': 'malo' } })).status).toBe(401);
  });

  it('el proxy /nest no deja pasar la ruta de nest-api', () => {
    expect(rutaNestBloqueada('/nest/api/v1/beneficiario-final/consulta')).toBe(true);
  });

  const pagar = (ruta = 'checkout') => fetch(`${base}/nexus/api/cotizaciones-rc/RCG-2026-000001-ABCD/${ruta}`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ opcion: 'I', returnUrl: 'https://x.test' }),
  });
  const COMPLETO = { telefono: '0412 1234567', direccion: 'Av. Principal' };
  const ANA = { tipo_cedula: 'V', rif: '12345678', nombre: 'ANA', apellido: 'GOMEZ' };
  const abierta = (emision: Record<string, unknown>, tipoDoc = 'J') => ({
    estado: 'cotizada', datos: { tomador: { nombre: 'Empresa', tipoDoc, documento: '123456789', correo: 'a@b.com', ubicacion: 'x', ...COMPLETO }, emisiones: { I: { cramo: 28, ...emision } } },
  });

  it('J sin BF registrado y cotización sin bloque: 400 y el checkout no llega a Nexus (tampoco emitir como pendiente)', async () => {
    respuestaNest = { status: 200, body: { status: true, data: { activo: true, existe: true, tiene_bf: false } } };
    cot = abierta({});
    posts.length = 0;
    const r = await pagar();
    expect(r.status).toBe(400);
    expect((await r.json() as { message: string }).message).toMatch(/sin beneficiario final registrado/);
    expect((await pagar('emitir-pendiente')).status).toBe(400);
    expect(posts).toEqual([]);
  });

  it('J sin BF registrado y cotización con BF completo (o J-J-V): pasa', async () => {
    respuestaNest = { status: 200, body: { status: true, data: { activo: true, existe: false, tiene_bf: false } } };
    cot = abierta({ beneficiario_final: ANA });
    posts.length = 0;
    expect((await pagar()).status).toBe(200);
    cot = abierta({ beneficiario_final: { tipo_cedula: 'J', rif: '987654321', nombre: 'OTRA SA', beneficiario_final: ANA } });
    expect((await pagar()).status).toBe(200);
    expect(posts).toHaveLength(2);
  });

  it('J con BF registrado distinto del cotizado y sin reemplazar: 400; sin bloque o el mismo: pasa', async () => {
    respuestaNest = { status: 200, body: CON_BF };
    posts.length = 0;
    cot = abierta({ beneficiario_final: { tipo_cedula: 'V', rif: '23456789', nombre: 'LUIS', apellido: 'PEREZ' } });
    expect((await pagar()).status).toBe(400);
    cot = abierta({ beneficiario_final: { tipo_cedula: 'V', rif: '23456789', nombre: 'LUIS', apellido: 'PEREZ', reemplazar: true } });
    expect((await pagar()).status).toBe(200);
    cot = abierta({});
    expect((await pagar()).status).toBe(200);
    cot = abierta({ beneficiario_final: ANA });
    expect((await pagar()).status).toBe(200);
    expect(posts).toHaveLength(3);
  });

  it('exigencia apagada en nest-api (activo: false): no se pide nada', async () => {
    respuestaNest = { status: 200, body: { status: true, data: { activo: false } } };
    cot = abierta({});
    expect((await pagar()).status).toBe(200);
  });

  it('no se pudo consultar (403 sin permiso): sin BF completo no se cobra; con BF completo pasa', async () => {
    respuestaNest = { status: 403, body: { message: 'sin permiso' } };
    posts.length = 0;
    cot = abierta({});
    const r = await pagar();
    expect(r.status).toBe(400);
    expect((await r.json() as { message: string }).message).toMatch(/No se pudo verificar/);
    cot = abierta({ beneficiario_final: ANA });
    expect((await pagar()).status).toBe(200);
  });

  it('tomador persona natural: ni se consulta; una ya pagada no se toca', async () => {
    consultas.length = 0;
    cot = abierta({}, 'V');
    expect((await pagar()).status).toBe(200);
    expect(consultas).toEqual([]);
    cot = { ...(abierta({}) as object), estado: 'pagada' };
    expect((await pagar()).status).toBe(200);
    expect(consultas).toEqual([]);
  });
});
