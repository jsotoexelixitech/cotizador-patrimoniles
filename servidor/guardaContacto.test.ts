// Pagar o emitir una cotización abierta exige teléfono y dirección guardados (legitimación de capitales): el servidor
// del cotizador lo comprueba contra Nexus antes de dejar pasar el checkout; las ya pagadas no se tocan.
import { createServer as crearHttp, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createServer as crearVite, type ViteDevServer } from 'vite';

const tomadorCon = (x: Record<string, unknown>) => ({ nombre: 'Empresa', documento: '123456789', correo: 'a@b.com', telefono: '', ubicacion: 'Galpón 4', ...x });
const COMPLETO = { telefono: '0412 1234567', direccion: 'Av. Principal' };

describe('servidor real: guarda de contacto antes de pagar o emitir', () => {
  let nexus: Server;
  let vite: ViteDevServer;
  let base = '';
  const posts: string[] = [];
  let cot: unknown = null;
  const entorno = ['NEST_API_URL', 'NEXUS_API_URL', 'NEXUS_API_KEY'];
  const previo = Object.fromEntries(entorno.map((k) => [k, process.env[k]]));

  beforeAll(async () => {
    nexus = crearHttp((req, res) => {
      res.setHeader('content-type', 'application/json');
      if (req.method === 'GET') {
        if (!cot) { res.statusCode = 404; return res.end('{"success":false,"message":"no existe"}'); }
        return res.end(JSON.stringify({ success: true, data: cot }));
      }
      posts.push(`${req.method} ${req.url}`);
      req.resume();
      res.end(JSON.stringify({ success: true, data: { checkoutUrl: 'https://pago.test/x' } }));
    });
    await new Promise<void>((ok) => nexus.listen(0, '127.0.0.1', ok));
    process.env.NEXUS_API_URL = `http://127.0.0.1:${(nexus.address() as AddressInfo).port}`;
    process.env.NEXUS_API_KEY = 'KEY-NEXUS-PRUEBA';
    process.env.NEST_API_URL = 'http://127.0.0.1:9';
    vite = await crearVite({
      configFile: join(process.cwd(), 'vite.config.ts'), mode: 'test', logLevel: 'silent', cacheDir: mkdtempSync(join(tmpdir(), 'cotiz-vite-')),
      server: { host: '127.0.0.1', port: 0, strictPort: false, hmr: false, ws: false, watch: null },
    });
    await vite.listen();
    base = `http://127.0.0.1:${(vite.httpServer!.address() as AddressInfo).port}`;
  }, 60_000);

  afterAll(async () => {
    await vite?.close();
    await new Promise((ok) => nexus?.close(ok));
    for (const k of entorno) { if (previo[k] === undefined) delete process.env[k]; else process.env[k] = previo[k]; }
  });

  const pagar = (ruta = 'checkout') => fetch(`${base}/nexus/api/cotizaciones-rc/RCG-2026-000001-ABCD/${ruta}`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ opcion: 'I', returnUrl: 'https://x.test' }),
  });

  it('cotización abierta sin teléfono ni dirección: 400 y el checkout no llega a Nexus', async () => {
    cot = { estado: 'cotizada', datos: { tomador: tomadorCon({}) } };
    posts.length = 0;
    const r = await pagar();
    expect(r.status).toBe(400);
    expect((await r.json() as { message: string }).message).toMatch(/teléfono[\s\S]*dirección/);
    expect((await pagar('emitir-pendiente')).status).toBe(400);
    expect(posts).toEqual([]);
  });

  it('con asegurado distinto también se piden los suyos', async () => {
    cot = { estado: 'cotizada', datos: { tomador: tomadorCon(COMPLETO), asegurado: { nombre: 'Jorge', rif: 'V-12345678' } } };
    posts.length = 0;
    const r = await pagar();
    expect(r.status).toBe(400);
    expect((await r.json() as { message: string }).message).toMatch(/del asegurado/);
    expect(posts).toEqual([]);
  });

  it('con el contacto completo (tomador y asegurado) pasa a Nexus', async () => {
    cot = { estado: 'pendiente_pago', datos: { tomador: tomadorCon(COMPLETO), asegurado: { nombre: 'Jorge', ...COMPLETO } } };
    posts.length = 0;
    expect((await pagar()).status).toBe(200);
    expect(posts).toEqual(['POST /api/cotizaciones-rc/RCG-2026-000001-ABCD/checkout']);
  });

  it('una cotización ya pagada no se bloquea (se emite con lo guardado, con el respaldo de la ubicación)', async () => {
    cot = { estado: 'pagada', datos: { tomador: tomadorCon({}) } };
    posts.length = 0;
    expect((await pagar()).status).toBe(200);
    expect(posts).toHaveLength(1);
  });

  it('código inexistente: responde Nexus, no la guarda', async () => {
    cot = null;
    posts.length = 0;
    expect((await pagar()).status).toBe(200);
  });
});
