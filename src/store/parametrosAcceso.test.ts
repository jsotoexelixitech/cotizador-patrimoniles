// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';

/** Carga el store como si la pestaña se abriera con/sin nexus_token y con parámetros alterados en localStorage. */
async function cargar(conToken: boolean) {
  vi.resetModules();
  const mem = new Map<string, string>([[
    'cotizador-rc.parametros',
    JSON.stringify({ state: { rcg: { limiteMax: 1 }, vistaTecnica: true }, version: 1 }),
  ]]);
  const local = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => { mem.set(k, v); }, removeItem: (k: string) => { mem.delete(k); } };
  const sesion = { getItem: () => (conToken ? 'tok.en.x' : null), setItem: () => undefined };
  vi.stubGlobal('localStorage', local);
  vi.stubGlobal('window', { location: { href: 'https://x.test/', search: '', hostname: 'x.test', pathname: '/', hash: '' }, sessionStorage: sesion, history: { state: null, replaceState: () => undefined } });
  const acceso = await import('../sso/accesoParametros');
  const { useParametrosStore } = await import('./parametrosStore');
  const { PARAMETROS_RCG } = await import('../tarifas/rcg');
  return { acceso, useParametrosStore, PARAMETROS_RCG, mem };
}

afterEach(() => vi.unstubAllGlobals());

describe('Parámetros solo para el área Técnica', () => {
  it('con SSO sin confirmar como Técnica: ignora localStorage, no permite editar y no escribe', async () => {
    const { acceso, useParametrosStore, PARAMETROS_RCG, mem } = await cargar(true);
    const antes = mem.get('cotizador-rc.parametros');
    expect(acceso.parametrosPermitidos()).toBe(false);
    expect(useParametrosStore.getState().rcg.limiteMax).toBe(PARAMETROS_RCG.limiteMax);
    useParametrosStore.getState().setRcg({ limiteMax: 5 });
    expect(useParametrosStore.getState().rcg.limiteMax).toBe(PARAMETROS_RCG.limiteMax);
    expect(() => useParametrosStore.getState().importar({ rcg: { limiteMax: 5 } })).toThrow();
    expect(mem.get('cotizador-rc.parametros')).toBe(antes);
  });

  it('el servidor confirma Técnica: recupera sus parámetros guardados y puede editar', async () => {
    const { acceso, useParametrosStore } = await cargar(true);
    acceso.confirmarTecnica(true);
    expect(acceso.parametrosPermitidos()).toBe(true);
    expect(useParametrosStore.getState().rcg.limiteMax).toBe(1);
  });

  it('sin token (vista admin local) conserva el acceso total', async () => {
    const { acceso, useParametrosStore } = await cargar(false);
    expect(acceso.parametrosPermitidos()).toBe(true);
    expect(useParametrosStore.getState().rcg.limiteMax).toBe(1);
  });
});
