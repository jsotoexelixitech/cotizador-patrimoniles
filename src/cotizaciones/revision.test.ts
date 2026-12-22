import { describe, expect, it } from 'vitest';
import {
  errorSumaMaxima, motivoOpcionBloqueada, sumaDeCotizacion, umbralesRevision, SUMA_MAXIMA_DEFECTO, REVISION_DESDE_DEFECTO,
  type RevisionPublica,
} from './revision';

const datos = (limites: number[], elegida?: string, moneda = 'USD') => ({
  moneda, ...(elegida ? { opcionElegida: elegida } : {}),
  alternativas: limites.map((limite, i) => ({ opcion: ['I', 'II', 'III'][i], limite, prima: 10 })),
});
const rev = (x: Partial<RevisionPublica> = {}): RevisionPublica => ({
  requerida: true, suma: 2_000_000, desde: 1_000_000, maxima: 4_000_000, solicitadaEn: '2026-12-01T00:00:00Z', resolucion: null, ...x,
});

describe('revisión técnica · reglas de suma', () => {
  it('umbrales por defecto 1.000.000 / 4.000.000 y configurables; incoherentes vuelven al defecto', () => {
    expect(umbralesRevision()).toEqual({ desde: REVISION_DESDE_DEFECTO, maxima: SUMA_MAXIMA_DEFECTO });
    expect(umbralesRevision({ COTIZADOR_REVISION_DESDE: '500000', COTIZADOR_SUMA_MAXIMA: '2000000' })).toEqual({ desde: 500_000, maxima: 2_000_000 });
    expect(umbralesRevision({ COTIZADOR_REVISION_DESDE: '9000000' })).toEqual({ desde: 1_000_000, maxima: 4_000_000 });
    expect(umbralesRevision({ COTIZADOR_SUMA_MAXIMA: 'abc' }).maxima).toBe(4_000_000);
  });

  it('suma = límite de la opción elegida o, sin elegida, la mayor', () => {
    expect(sumaDeCotizacion(datos([500_000, 1_500_000, 2_500_000], 'II'))).toBe(1_500_000);
    expect(sumaDeCotizacion(datos([500_000, 1_500_000, 2_500_000]))).toBe(2_500_000);
    expect(sumaDeCotizacion({})).toBe(0);
  });

  it('el tope: 4.000.000 pasa, más no cotiza; en Bs. lo decide Nexus con la tasa', () => {
    expect(errorSumaMaxima(datos([4_000_000], 'I'))).toBeNull();
    expect(errorSumaMaxima(datos([4_000_001], 'I'))).toMatch(/supera el máximo que se cotiza/);
    expect(errorSumaMaxima(datos([900_000_000], 'I', 'Bs.'))).toBeNull();
  });

  it('opción bloqueada: sin revisión guardada no; sobre el umbral sin aprobar sí; aprobada pasa; sobre el tope nunca', () => {
    expect(motivoOpcionBloqueada(null, 'USD', 3_000_000)).toBeNull();
    expect(motivoOpcionBloqueada(rev(), 'USD', 900_000)).toBeNull();
    expect(motivoOpcionBloqueada(rev(), 'USD', 1_000_001)).toMatch(/Técnica/);
    const aprobada = rev({ resolucion: { estado: 'aprobada', por: 'Ana', en: '2026-12-02T00:00:00Z', motivo: null } });
    expect(motivoOpcionBloqueada(aprobada, 'USD', 3_000_000)).toBeNull();
    expect(motivoOpcionBloqueada(aprobada, 'USD', 4_000_001)).toMatch(/máxima/);
  });

  it('Bs.: convierte con la tasa implícita (suma / sumaUsd); sin tasa exige aprobación', () => {
    const r = rev({ suma: 200_000_000, sumaUsd: 2_000_000 });
    expect(motivoOpcionBloqueada(r, 'Bs.', 50_000_000)).toBeNull();
    expect(motivoOpcionBloqueada(r, 'Bs.', 150_000_000)).toMatch(/Técnica/);
    expect(motivoOpcionBloqueada(rev({ suma: 1000, sumaUsd: null }), 'Bs.', 1)).toMatch(/Técnica/);
  });
  it('actividad restringida: bloquea hasta que la mesa técnica apruebe (también la guardada sin revisión o sin motivo)', () => {
    expect(motivoOpcionBloqueada(null, 'USD', 50_000, true)).toMatch(/mesa técnica/);
    expect(motivoOpcionBloqueada(rev({ requerida: false }), 'USD', 50_000, true)).toMatch(/mesa técnica/);
    expect(motivoOpcionBloqueada(rev({ motivo: 'actividad' }), 'USD', 50_000)).toMatch(/mesa técnica/);
    const aprobada = rev({ motivo: 'actividad', resolucion: { estado: 'aprobada', por: 'Ana', en: '2026-12-02T00:00:00Z', motivo: null } });
    expect(motivoOpcionBloqueada(aprobada, 'USD', 50_000, true)).toBeNull();
    const rechazada = rev({ motivo: 'actividad', resolucion: { estado: 'rechazada', por: 'Ana', en: '2026-12-02T00:00:00Z', motivo: 'no' } });
    expect(motivoOpcionBloqueada(rechazada, 'USD', 50_000, true)).toMatch(/mesa técnica/);
  });
});
