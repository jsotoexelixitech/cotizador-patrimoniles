import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PDFDocument, PDFName, PDFNumber, PDFRawStream } from 'pdf-lib';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ocultarLogoLm } from './marca';
import { documentosRcg } from './pdf/condicionadosRcg';
import { generarPdfAnexosPoliza, generarPdfRcg } from './pdf/cotizacionRcgPdf';
import { generarPdfRc } from './pdf/cotizacionRcPdf';
import { cotizarRcg } from './tarifas/rcg';
import { TARIFA, actividadesDeClase, cotizarRc, type SolicitudRc } from './tarifas/rcp-rce';

const dir = join(__dirname, 'pdf', 'assets');
const leer = (f: string) => new Uint8Array(readFileSync(join(dir, f)));

/** Imágenes del tamaño del logo de La Mundial (254 × 148 en el JPG del RCG y en el PNG del RCP/RCE; el PNG suma su máscara). */
async function imagenesLogo(bytes: Uint8Array) {
  const pdf = await PDFDocument.load(bytes);
  let n = 0;
  for (const [, obj] of pdf.context.enumerateIndirectObjects()) {
    if (!(obj instanceof PDFRawStream) || obj.dict.get(PDFName.of('Subtype')) !== PDFName.of('Image')) continue;
    const w = obj.dict.get(PDFName.of('Width'));
    const h = obj.dict.get(PDFName.of('Height'));
    if (w instanceof PDFNumber && h instanceof PDFNumber && w.asNumber() === 254 && h.asNumber() === 148) n++;
  }
  return { n, paginas: pdf.getPageCount() };
}

/** Genera el PDF sin la variable y con VITE_OCULTAR_LOGO_LM=1. */
async function sinYConBandera(generar: () => Promise<Uint8Array>) {
  vi.stubEnv('VITE_OCULTAR_LOGO_LM', '');
  const con = await imagenesLogo(await generar());
  vi.stubEnv('VITE_OCULTAR_LOGO_LM', '1');
  const sin = await imagenesLogo(await generar());
  return { con, sin };
}

afterEach(() => { vi.unstubAllEnvs(); });

describe('VITE_OCULTAR_LOGO_LM: logo de La Mundial oculto (temporal, solo QA)', () => {
  it('solo 1 / true / si lo ocultan; vacío o 0 lo dejan', () => {
    for (const v of ['', '0', 'no']) {
      vi.stubEnv('VITE_OCULTAR_LOGO_LM', v);
      expect(ocultarLogoLm()).toBe(false);
    }
    for (const v of ['1', 'true', 'SI', ' sí ']) {
      vi.stubEnv('VITE_OCULTAR_LOGO_LM', v);
      expect(ocultarLogoLm()).toBe(true);
    }
  });

  it('PDF de cotización RCG: sin la variable lleva el logo; con 1 no, y las páginas no cambian', async () => {
    const cot = cotizarRcg({
      sucursal: 'Caracas', usuario: 'prueba', correoUsuario: '', asegurado: 'prueba', rif: 'J-1837137', correoDestinatario: 'prueba@gmail.com',
      intermediario: 'prueba', ubicacion: 'Caracas', moneda: 'USD', clase: 0, indole: 'Oficinas privadas', actividadEspecifica: 'Oficina',
      esContrato: false, numeroContrato: '', objetoObra: '', coasegurado: '', limite: 5000, tasa: 0.5, condiciones: [],
    });
    const assets = { logo: leer('logo-la-mundial.jpg'), sello: leer('sello-la-mundial.png'), solicitud: [1, 2, 3].map((i) => leer(`solicitud-rcg-${i}.png`)) };
    const { con, sin } = await sinYConBandera(() => generarPdfRcg({
      numero: 'RCG-2026-000063', fecha: new Date(2026, 9, 26), asegurado: 'prueba', rif: 'J-1837137', moneda: 'USD',
      indole: 'Oficinas privadas', actividadEspecifica: 'Oficina', correo: 'prueba@gmail.com', intermediario: 'prueba',
      ubicacion: 'Caracas', esContrato: false, numeroContrato: '', objetoObra: '', coasegurado: '', sucursal: 'Caracas',
      elaboradoPor: 'prueba', alternativas: cot.alternativas, coberturas: cot.coberturas, deducible: cot.deducible,
      notaIgtf: cot.notaIgtf, condiciones: cot.condiciones,
    }, assets));
    expect(con.n).toBe(1);
    expect(sin.n).toBe(0);
    expect(sin.paginas).toBe(con.paginas);
  });

  it('PDF de condicionado y anexos (constancia de recepción): igual', async () => {
    const condicionados = documentosRcg(['Riesgo de Vecinos'], 'USD')
      .map((d) => ({ titulo: d.titulo, bytes: leer(join('condicionados', d.archivo)) }));
    const d = { cnpoliza: '28-1-0000123', asegurado: 'Comercial Prueba, C.A.', rif: 'J-1837137', fecha: new Date(2026, 10, 13) };
    const { con, sin } = await sinYConBandera(() => generarPdfAnexosPoliza(d, condicionados, leer('logo-la-mundial.jpg')));
    expect(con.n - sin.n).toBe(1);
    expect(sin.paginas).toBe(con.paginas);
  });

  it('PDF de cotización RCP / RCE: igual', async () => {
    const clase = 1;
    const actividad = actividadesDeClase(clase)[0];
    const producto = { ajuste: 0, opcion: 'II' as const, opcionalesVes: [] };
    const solicitud: SolicitudRc = {
      modo: 'both', moneda: 'USD', tasaBcv: null, base: 'employee', monto: 12000, empleados: 10, clase, otraClase: false, actividad,
      indole: 'Oficinas administrativas', asegurado: 'Empresa de Prueba, C.A.', rif: 'J-12345678-9', correo: 'cliente@empresa.com',
      direccion: 'Caracas', sucursal: 'Caracas', emisor: 'Ana Pérez', correoEmisor: 'a@b.com',
      intermediario: 'Corretaje Ejemplo', esContrato: false, numeroContrato: '', vigenciaContrato: 'Anual', objetoContrato: '',
      p: { ...producto, tasa: TARIFA.p.risks[clase][1], adicionales: [true, true] },
      e: { ...producto, tasa: TARIFA.e.risks[actividad][1], adicionales: [true, false, true] },
    };
    const cotizacion = cotizarRc(solicitud);
    const assets = { logo: leer('rc-logo.png'), pie: leer('rc-pie.png'), marcaAgua: leer('rc-marca-agua.png'), sello: leer('sello-la-mundial.png') };
    const { con, sin } = await sinYConBandera(() => generarPdfRc({ numero: 'RCP-2026-000123', fecha: new Date(2026, 10, 13), solicitud, cotizacion }, assets));
    expect(con.n).toBeGreaterThan(0);
    expect(sin.n).toBe(0);
    expect(sin.paginas).toBe(con.paginas);
  });
});
