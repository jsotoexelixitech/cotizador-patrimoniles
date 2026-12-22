// Autocompletar por RIF/cédula (iTop R-102267): la ruta propia solo responde con sesión de Sys2000 válida, devuelve solo
// los campos necesarios y comprueba la letra del documento; el proxy genérico /nest no deja pasar /api/v1/client/*.
import { createHmac } from 'node:crypto';
import { createServer as crearHttp, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createServer as crearVite, type ViteDevServer } from 'vite';
import { candidatosCciRif, datosDeCliente } from './clienteBusqueda';
import { normalizarRutaNest, rutaNestBloqueada } from './rutasNest';

const SECRETO = 'tenant-secret-de-prueba-con-32-caracteres!!';
const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64url');
function token(payload: Record<string, unknown>, secreto = SECRETO) {
  const h = b64({ alg: 'HS256', typ: 'JWT' });
  const p = b64(payload);
  return `${h}.${p}.${createHmac('sha256', secreto).update(`${h}.${p}`).digest('base64url')}`;
}
const ahora = Math.floor(Date.now() / 1000);
const valido = () => token({ type: 'tenant_access', empresaId: 7, submoduloId: 40, iat: ahora, exp: ahora + 3600, metadata: { cusuario: '20364172', cproductor: '1051', xlogin: 'aperez' } });

// Lo que devuelve nest-api (incluye datos que NO deben salir del servidor del cotizador).
const respuestaNest = (cid: string, extra: Record<string, unknown> = {}) => ({
  status: true,
  data: {
    client: [{ cci_rif: 12345678, cid, ipersona: cid.startsWith('J') ? 'J' : 'N', xnombre: 'JUAN', xapellido: 'PÉREZ', xcliente: 'JUAN PÉREZ', isexo: 'M', iestado_civil: 'S', fnacimiento: '13-01-1990', iestado: 1, ...extra }],
    clientTel: [{ xtelefono: '123' }, { xtelefono: '04141234567' }],
    clientCorreo: [{ xcorreo: 'no-es-correo' }, { xcorreo: 'juan@correo.com' }],
    clientDir: [{ cestado: 1, cciudad: 128, xavecalle: 'AV PRINCIPAL, EDIF SOL', czonapos: '1010' }],
    clientAtr: [{ cbenefenj: 1, cbenefenj_cid: 'V-****' }],
  },
});

describe('datosDeCliente: solo los campos necesarios y la letra del documento', () => {
  it('devuelve nombre, apellido, teléfono válido, dirección y correo válido; nada más', () => {
    const d = datosDeCliente(respuestaNest('V-12345678'), 'V');
    expect(d).toEqual({ encontrado: true, tipo: 'V', nombre: 'JUAN', apellido: 'PÉREZ', telefono: '04141234567', direccion: 'AV PRINCIPAL, EDIF SOL', correo: 'juan@correo.com' });
    expect(JSON.stringify(d)).not.toMatch(/1990|fnacimiento|isexo|cbenefenj|czonapos/);
  });

  it('Sis2000 busca solo por número: V-123 no devuelve el cliente J-123 (ni al revés)', () => {
    expect(datosDeCliente(respuestaNest('J-123456789'), 'V')).toEqual({ encontrado: false });
    expect(datosDeCliente(respuestaNest('V-12345678'), 'J')).toEqual({ encontrado: false });
    expect(datosDeCliente(respuestaNest('V-12345678'), 'E')).toEqual({ encontrado: false });
    expect(datosDeCliente(respuestaNest('J123456789'), 'J').encontrado).toBe(true);
  });

  it('persona jurídica: razón social y sin apellido; sin letra en el cid se decide por ipersona', () => {
    const j = datosDeCliente(respuestaNest('J-123456789', { xcliente: 'INVERSIONES CARACAS, C.A.' }), 'J');
    expect(j).toMatchObject({ nombre: 'INVERSIONES CARACAS, C.A.' });
    expect(j).not.toHaveProperty('apellido');
    expect(datosDeCliente(respuestaNest('12345678'), 'V').encontrado).toBe(true);
    expect(datosDeCliente(respuestaNest('12345678'), 'J')).toEqual({ encontrado: false });
    expect(datosDeCliente(respuestaNest('12345678', { ipersona: null }), 'V')).toEqual({ encontrado: false });
  });

  it('sin registro o con una respuesta rara no devuelve nada', () => {
    expect(datosDeCliente({ status: true, data: { client: [] } }, 'V')).toEqual({ encontrado: false });
    expect(datosDeCliente(null, 'V')).toEqual({ encontrado: false });
    expect(datosDeCliente('x', 'V')).toEqual({ encontrado: false });
  });

  it('empresa de 9 dígitos: prueba también los 8 primeros (sin verificador)', () => {
    expect(candidatosCciRif('J', '123456789')).toEqual([123456789, 12345678]);
    expect(candidatosCciRif('V', '12345678')).toEqual([12345678]);
    expect(candidatosCciRif('V', '123456789')).toEqual([123456789]);
  });
});

describe('proxy /nest: bloqueo de /api/v1/client/* (normalización)', () => {
  it('bloquea el prefijo con variantes de mayúsculas, barras, puntos y codificación', () => {
    for (const u of [
      '/nest/api/v1/client/search/12345678', '/nest/api/v1/client/search/vehicle-policies?cedula=1', '/nest/API/V1/Client/search/1',
      '/nest/api/v1//client/search/1', '/nest/api/v1/./client/search/1', '/nest/api/v1/valrep/../client/search/1',
      '/nest/api/v1/client%2Fsearch/1', '/nest/api/v1/%63lient/search/1', '/nest/api/v1/client%252Fsearch/1', '/nest/api/v1/client',
      '/nest/api/v1/beneficiario-final/consulta', '/nest/api/v1/%zz',
    ]) expect(rutaNestBloqueada(u), u).toBe(true);
  });

  it('deja pasar lo que usa el cotizador', () => {
    for (const u of [
      '/nest/api/v1/riesgos-generales/coberturas?cramo=28', '/nest/api/v1/riesgos-generales/emision', '/nest/api/v1/valrep/planes/riesgos-generales',
      '/nest/api/v1/mail/send', '/nest/api/v1/partner/starter/patrimonial/emit', '/nest/api/v1/clientes-otro',
    ]) expect(rutaNestBloqueada(u), u).toBe(false);
    expect(normalizarRutaNest('/a//b/./c/../d?x=1')).toBe('/a/b/d');
  });
});

describe('servidor real: ruta /clientes/buscar y bloqueo en el proxy /nest', () => {
  let nest: Server;
  let vite: ViteDevServer;
  let base = '';
  const pedidos: string[] = [];
  let cid = 'V-12345678';
  const entorno = ['NEST_API_URL', 'NEST_API_KEY', 'TENANT_TOKEN_SECRET', 'NEXUS_API_URL'];
  const previo = Object.fromEntries(entorno.map((k) => [k, process.env[k]]));

  beforeAll(async () => {
    nest = crearHttp((req, res) => {
      if (/sis2000/.test(req.url ?? '')) { res.statusCode = 404; res.end('{}'); return; }
      pedidos.push(`${req.method} ${req.url} key=${req.headers.apikey === 'KEY-DE-PRUEBA' ? 'ok' : 'falta'}`);
      res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify(/^\/api\/v1\/client\/search\/\d+$/.test(req.url ?? '') ? respuestaNest(cid) : { status: true, data: [] }));
    });
    await new Promise<void>((ok) => nest.listen(0, '127.0.0.1', ok));
    process.env.NEST_API_URL = `http://127.0.0.1:${(nest.address() as AddressInfo).port}`;
    process.env.NEST_API_KEY = 'KEY-DE-PRUEBA';
    process.env.TENANT_TOKEN_SECRET = SECRETO;
    delete process.env.NEXUS_API_URL;
    vite = await crearVite({
      configFile: join(process.cwd(), 'vite.config.ts'), mode: 'test', logLevel: 'silent', cacheDir: mkdtempSync(join(tmpdir(), 'cotiz-vite-')),
      server: { host: '127.0.0.1', port: 0, strictPort: false, hmr: false, ws: false, watch: null },
    });
    await vite.listen();
    base = `http://127.0.0.1:${(vite.httpServer!.address() as AddressInfo).port}`;
  }, 60_000);

  afterAll(async () => {
    await vite?.close();
    await new Promise((ok) => nest?.close(ok));
    for (const k of entorno) { if (previo[k] === undefined) delete process.env[k]; else process.env[k] = previo[k]; }
  });

  const get = (ruta: string, headers: Record<string, string> = {}) => fetch(`${base}${ruta}`, { headers });

  it('sin sesión (sin token): 403 y nest-api ni se entera', async () => {
    pedidos.length = 0;
    const r = await get('/clientes/buscar?tipo=V&documento=12345678');
    expect(r.status).toBe(403);
    expect(pedidos).toEqual([]);
  });

  it('vista cliente / túnel sin token: tampoco', async () => {
    pedidos.length = 0;
    const r = await get('/clientes/buscar?tipo=V&documento=12345678', { host: 'algo.trycloudflare.com' });
    expect(r.status).toBe(403);
    expect(pedidos).toEqual([]);
  });

  it('token inválido, de otro secreto o vencido: error de sesión, sin consulta', async () => {
    pedidos.length = 0;
    const otro = token({ type: 'tenant_access', empresaId: 7, submoduloId: 40, iat: ahora }, 'otro-secreto-distinto-de-32-caracteres!!');
    expect((await get('/clientes/buscar?tipo=V&documento=12345678', { 'x-nexus-token': otro })).status).toBe(401);
    expect((await get('/clientes/buscar?tipo=V&documento=12345678', { 'x-nexus-token': 'basura' })).status).toBe(401);
    const vencido = token({ type: 'tenant_access', empresaId: 7, submoduloId: 40, iat: ahora - 20 * 3600 });
    expect((await get('/clientes/buscar?tipo=V&documento=12345678', { 'x-nexus-token': vencido })).status).toBe(401);
    expect(pedidos).toEqual([]);
  });

  it('con sesión válida: devuelve solo los campos necesarios, consultando nest-api con la key del servidor', async () => {
    pedidos.length = 0;
    cid = 'V-12345678';
    const r = await get('/clientes/buscar?tipo=V&documento=12345678', { 'x-nexus-token': valido() });
    expect(r.status).toBe(200);
    expect(r.headers.get('cache-control')).toBe('no-store');
    const j = await r.json() as { success: boolean; data: Record<string, unknown> };
    expect(j.data).toEqual({ encontrado: true, tipo: 'V', nombre: 'JUAN', apellido: 'PÉREZ', telefono: '04141234567', direccion: 'AV PRINCIPAL, EDIF SOL', correo: 'juan@correo.com' });
    expect(pedidos).toEqual(['GET /api/v1/client/search/12345678 key=ok']);
  });

  it('la letra no coincide con el cliente encontrado: no devuelve datos de otra persona', async () => {
    cid = 'J-123456789';
    const r = await get('/clientes/buscar?tipo=V&documento=12345678', { 'x-nexus-token': valido() });
    expect((await r.json() as { data: unknown }).data).toEqual({ encontrado: false });
  });

  it('documento inválido: 400 sin consultar; solo GET', async () => {
    pedidos.length = 0;
    for (const q of ['tipo=X&documento=12345678', 'tipo=V&documento=12', 'tipo=V&documento=1234567890', 'tipo=V&documento=000000', 'tipo=V']) {
      expect((await get(`/clientes/buscar?${q}`, { 'x-nexus-token': valido() })).status, q).toBe(400);
    }
    expect((await fetch(`${base}/clientes/buscar?tipo=V&documento=12345678`, { method: 'POST', headers: { 'x-nexus-token': valido() } })).status).toBe(405);
    expect(pedidos).toEqual([]);
  });

  it('el proxy /nest NO deja pasar /api/v1/client/*, ni con sesión ni con variantes; lo demás sí pasa', async () => {
    pedidos.length = 0;
    for (const ruta of [
      '/nest/api/v1/client/search/12345678', '/nest/api/v1/client/search/titular-contacto?cedula=1&placa=A', '/nest/api/v1//client/search/1',
      '/nest/api/v1/client%2Fsearch/1', '/nest/api/v1/valrep/../client/search/1', '/nest/api/v1/beneficiario-final/consulta',
    ]) {
      expect((await get(ruta)).status, ruta).toBe(404);
      expect((await get(ruta, { 'x-nexus-token': valido() })).status, `${ruta} con sesión`).toBe(404);
    }
    expect(pedidos.filter((p) => /client|beneficiario/.test(p))).toEqual([]);
    const ok = await get('/nest/api/v1/valrep/planes/riesgos-generales');
    expect(ok.status).toBe(200);
    expect(pedidos).toContain('GET /api/v1/valrep/planes/riesgos-generales key=ok');
  });
});
