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

  it('el servidor confirma Técnica: lo que tenía en su navegador queda como borrador, sin afectar la tarifa', async () => {
    const { acceso, useParametrosStore, PARAMETROS_RCG } = await cargar(true);
    acceso.confirmarTecnica(true);
    expect(acceso.parametrosPermitidos()).toBe(true);
    expect(useParametrosStore.getState().borrador?.rcg.limiteMax).toBe(1);
    expect(useParametrosStore.getState().rcg.limiteMax).toBe(PARAMETROS_RCG.limiteMax);
  });

  it('sin token (vista admin local) conserva el acceso total', async () => {
    const { acceso, useParametrosStore, PARAMETROS_RCG } = await cargar(false);
    expect(acceso.parametrosPermitidos()).toBe(true);
    expect(useParametrosStore.getState().borrador?.rcg.limiteMax).toBe(1);
    expect(useParametrosStore.getState().rcg.limiteMax).toBe(PARAMETROS_RCG.limiteMax);
  });
});

describe('Tarifa compartida desde el servidor', () => {
  const responde = (status: number, cuerpo: unknown) => new Response(JSON.stringify(cuerpo), { status });

  it('cargar() pone la tarifa del servidor y mueve la tasa propuesta, pero respeta la escrita', async () => {
    const { useParametrosStore } = await cargar(true);
    const { useCotizacionStore } = await import('./cotizacionStore');
    const { parametrosOficiales } = await import('../tarifas/parametrosCompartidos');
    const p = parametrosOficiales();
    p.rcg.clases[0] = { ...p.rcg.clases[0], min: 0.25, max: 80 };
    vi.stubGlobal('fetch', vi.fn(async () => responde(200, { success: true, data: { ...p, version: 1, actualizado: null, actualizadoPor: 'Técnica' } })));
    await useParametrosStore.getState().cargar();
    expect(useParametrosStore.getState().rcg.clases[0].max).toBe(80);
    expect(useCotizacionStore.getState().rcg.tasa).toBe('40.13');
    useCotizacionStore.getState().setRcg({ tasa: '3' });
    p.rcg.clases[0] = { ...p.rcg.clases[0], max: 10 };
    vi.stubGlobal('fetch', vi.fn(async () => responde(200, { success: true, data: { ...p, version: 2, actualizado: null, actualizadoPor: 'Técnica' } })));
    await useParametrosStore.getState().cargar();
    expect(useCotizacionStore.getState().rcg.tasa).toBe('3');
  });

  it('editar solo cambia el borrador; publicar lo envía y deja a todos con lo mismo', async () => {
    const { useParametrosStore, PARAMETROS_RCG } = await cargar(false);
    useParametrosStore.getState().descartar();
    useParametrosStore.getState().setRcg({ vigenciaDias: 30 });
    expect(useParametrosStore.getState().rcg.vigenciaDias).toBe(PARAMETROS_RCG.vigenciaDias);
    let enviado: { base: number; rcg: unknown; rc: unknown } | null = null;
    vi.stubGlobal('fetch', vi.fn(async (_: string, i: RequestInit) => { enviado = JSON.parse(String(i.body)); return responde(200, { success: true, data: { ...enviado, version: 1, actualizado: 'x', actualizadoPor: 'y' } }); }));
    await useParametrosStore.getState().publicar();
    expect(enviado).toMatchObject({ base: 0, rcg: { vigenciaDias: 30 } });
    expect(useParametrosStore.getState()).toMatchObject({ borrador: null, version: 1, rcg: { vigenciaDias: 30 } });
  });
});
