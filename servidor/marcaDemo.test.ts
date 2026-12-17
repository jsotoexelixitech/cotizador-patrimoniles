import { createHmac } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { describe, expect, it, vi } from 'vitest';
import { configSso, esSesionDemo, logoDemo } from './sesionSso';
import { sesionDeActor } from '../src/sso/actor';

const SECRETO = 'tenant-secret-de-prueba-con-32-caracteres!!';
const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64url');
function token(empresaId: number) {
  const h = b64({ alg: 'HS256', typ: 'JWT' });
  const p = b64({ type: 'tenant_access', empresaId, submoduloId: 59, metadata: { cusuario: '1' }, iat: Math.floor(Date.now() / 1000) });
  return `${h}.${p}.${createHmac('sha256', SECRETO).update(`${h}.${p}`).digest('base64url')}`;
}
const cfg = () => configSso({ TENANT_TOKEN_SECRET: SECRETO, NEXUS_DEMO_EMPRESA_ID: '14', NEXUS_API_URL: 'https://nexus.test/nexus-api/' }, 80080);
const peticion = (t?: string) => ({ headers: t ? { 'x-nexus-token': t } : {} }) as unknown as IncomingMessage;
function respuesta() {
  const r = { statusCode: 0, headers: {} as Record<string, string>, cuerpo: undefined as unknown, headersSent: false,
    setHeader(k: string, v: string) { r.headers[k] = v; }, end(b?: unknown) { r.cuerpo = b; } };
  return r as typeof r & ServerResponse;
}
const imagen = (tipo: string, ok = true) => vi.fn(async () => new Response(new Uint8Array([1, 2, 3]), { status: ok ? 200 : 404, headers: { 'content-type': tipo } })) as unknown as typeof fetch;

describe('marca de la empresa de demostración en el cotizador RC', () => {
  it('solo la sesión de la empresa de demostración es marcaDemo; La Mundial y las demás no', () => {
    const actor = (empresaId: number) => ({ cusuario: '1', cproductor: null, crol: null, email: null, nombre: null, login: null, canal: null, empresaId, submoduloId: 59 });
    expect(esSesionDemo(actor(14), cfg())).toBe(true);
    expect(esSesionDemo(actor(7), cfg())).toBe(false);
    expect(esSesionDemo(null, cfg())).toBe(false);
    expect(esSesionDemo(actor(14), configSso({ TENANT_TOKEN_SECRET: SECRETO }, 80080))).toBe(false);
    expect(sesionDeActor(actor(14), 80080, false, true).marcaDemo).toBe(true);
    expect(sesionDeActor(null, 80080, false, true).marcaDemo).toBe(false);
  });

  it('el logo se entrega solo con la sesión de la empresa de demostración', async () => {
    const f = imagen('image/png');
    const res = respuesta();
    await logoDemo(cfg(), peticion(token(14)), res, f);
    expect(res.statusCode).toBe(200);
    expect(res.headers['content-type']).toBe('image/png');
    expect(f).toHaveBeenCalledWith('https://nexus.test/nexus-api/api/access/marca/14/logo', expect.anything());
  });

  it('La Mundial (otra empresa), sin token o con token inválido no reciben logo', async () => {
    for (const [t, esperado] of [[token(7), 404], [undefined, 404], ['basura', 401]] as const) {
      const f = imagen('image/png');
      const res = respuesta();
      await logoDemo(cfg(), peticion(t), res, f);
      expect(res.statusCode).toBe(esperado);
      expect(f).not.toHaveBeenCalled();
    }
  });

  it('si Nexus no tiene logo o devuelve otra cosa, 404 y las solicitudes salen con La Mundial', async () => {
    for (const f of [imagen('text/html'), imagen('image/png', false), imagen('image/svg+xml')]) {
      const res = respuesta();
      await logoDemo(cfg(), peticion(token(14)), res, f);
      expect(res.statusCode).toBe(404);
    }
  });
});
