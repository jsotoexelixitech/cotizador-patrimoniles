import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { PDFDocument } from 'pdf-lib';
import { describe, expect, it } from 'vitest';
import { anexosDeCotizacion } from '../cotizaciones/anexoEmision';
import { datosCotizacionRc, type DatosCotizacion, type EstadoCotizador } from '../cotizaciones/snapshot';
import { solicitudRc } from '../cotizaciones/solicitud';
import { actividadesDeClase, cotizarRc, PARAMETROS_RC } from '../tarifas/rcp-rce';
import { agregarAnexosEmision, camposPendientes, generarPdfAnexoEmision, vigenciaDeEmision, type DatosAnexoEmision } from './anexoEmision';
import { generarPdfAnexosPoliza } from './cotizacionRcgPdf';

const dir = join(__dirname, 'assets');
const leer = (f: string) => new Uint8Array(readFileSync(join(dir, f)));
const assets = { logo: leer('rc-logo.png'), pie: leer('rc-pie.png'), marcaAgua: leer('rc-marca-agua.png'), sello: leer('sello-la-mundial.png') };
const logoJpg = leer('logo-la-mundial.jpg');

const salida = (archivo: string, bytes: Uint8Array) => {
  if (!process.env.PDF_SALIDA_ANEXO) return;
  mkdirSync(process.env.PDF_SALIDA_ANEXO, { recursive: true });
  writeFileSync(join(process.env.PDF_SALIDA_ANEXO, archivo), bytes);
};

const comun = {
  asegurado: 'Constructora Ejemplo, C.A.', tipoDoc: 'J', documento: '123456789', correo: 'a@b.com', intermediario: 'Corretaje Ejemplo',
  ubicacion: 'Av. Francisco de Miranda, Torre Uno, Chacao, Caracas', sucursal: 'Caracas', emisor: 'Ana', correoEmisor: 'ana@lm.com',
  apellido: '', telefono: '04121234567', apartamento: '', representanteNombre: '', representanteCedula: '',
};
const contrato = { esContrato: true, numero: 'CT-2026-45', objeto: 'Remodelación de la sede principal', coasegurado: 'Banco Ejemplo, S.A.', vigencia: 'Anual' };

const rcg: DatosCotizacion = {
  version: 1, producto: 'rcg', nombreProducto: 'Responsabilidad Civil General',
  tomador: { nombre: comun.asegurado, tipoDoc: 'J', documento: '123456789', rif: 'J-123456789', correo: 'a@b.com', telefono: '', ubicacion: comun.ubicacion },
  riesgo: { indole: 'Contratistas', actividad: 'Obras civiles', esContrato: true }, moneda: 'USD', opcionElegida: 'II',
  alternativas: [{ opcion: 'I', limite: 50000, prima: 400 }, { opcion: 'II', limite: 100000, prima: 700 }],
  coberturas: [
    { nombre: 'Predios y Operaciones', montos: [50000, 100000] },
    { nombre: 'Riesgo de Vecinos', montos: [0, 20000] },
    { nombre: 'Responsabilidad Civil Cruzada', montos: [0, 0] },
  ],
  deducible: '(Daños Materiales): 10% sobre el monto de la pérdida indemnizable, con un mínimo de USD 100,00.', condiciones: [], notaIgtf: true,
  mesaTecnica: false, vigenciaDias: 15, emisiones: { II: { productor: 80080 } }, sinPagoEnLinea: [],
  estado: { producto: 'rcg', comun, contrato, rcg: {}, rc: {} } as unknown as EstadoCotizador,
};

const clase = 0;
const form = (k: 'p' | 'e') => ({ tasa: String(k === 'p' ? PARAMETROS_RC.clases[clase][1] : PARAMETROS_RC.actividades[actividadesDeClase(clase)[0]][1]), ajuste: '0', opcion: 'II' as const, adicionales: k === 'p' ? [false, false] : [false, false, false], opcionalesVes: [] });
const estadoRc = {
  producto: 'rc', comun, contrato,
  rc: { modo: 'both', moneda: 'USD', tasaBcv: '', base: 'total', monto: '1000000', empleados: '25', claseSel: String(clase), claseRelacionada: '', actividad: String(actividadesDeClase(clase)[0]), indole: 'Oficinas', sumaDeseada: '', p: form('p'), e: form('e') },
} as unknown as EstadoCotizador;
const cotRc = cotizarRc(solicitudRc(estadoRc));
const rcAmbas = datosCotizacionRc(estadoRc, cotRc, { vigenciaDias: 15 });

describe('Anexo de Emisión', () => {
  it('vigencia como nest-api: fecha UTC de la emisión y un año después', () => {
    expect(vigenciaDeEmision(new Date('2026-12-11T15:00:00Z'))).toEqual({ desde: '11/12/2026', hasta: '11/12/2027', fecha: '11 de diciembre de 2026.' });
    // 9 p. m. en Caracas ya es el día siguiente en UTC: igual que fdesde de nest-api.
    expect(vigenciaDeEmision(new Date('2026-12-12T01:30:00Z')).desde).toBe('12/12/2026');
    // Vigencia fijada en la cotización (meses): hasta = desde + meses, con el fin de mes de nest-api (sumarMeses).
    expect(vigenciaDeEmision(new Date('2026-12-11T15:00:00Z'), 3)).toEqual({ desde: '11/12/2026', hasta: '11/03/2027', fecha: '11 de diciembre de 2026.' });
    expect(vigenciaDeEmision(new Date('2026-12-11T15:00:00Z'), 1).hasta).toBe('11/01/2027');
    expect(vigenciaDeEmision(new Date('2026-08-31T15:00:00Z'), 6).hasta).toBe('28/02/2027');
  });

  it('RCG: datos de la opción elegida, coberturas con monto y código del productor', () => {
    const [a] = anexosDeCotizacion(rcg, 'II');
    expect(a).toMatchObject({ ramo: 'rcg', limite: 100000, prima: 700, codigo: '80080', coasegurado: 'Banco Ejemplo, S.A.', numeroContrato: 'CT-2026-45' });
    expect(a.coberturas).toEqual(['Predios y Operaciones', 'Riesgo de Vecinos']);
    expect(a.cnpoliza).toBeUndefined();
  });

  it('RCP + RCE: un anexo por póliza con límites por persona; la prima de cada una suma la de la opción', () => {
    expect(cotRc.errores).toEqual([]);
    const anexos = anexosDeCotizacion(rcAmbas, 'II');
    expect(anexos.map((x) => x.ramo)).toEqual(['rcp', 'rce']);
    const alt = rcAmbas.alternativas.find((x) => x.opcion === 'II')!;
    expect(anexos[0].prima + anexos[1].prima).toBeCloseTo(alt.prima, 2);
    for (const x of anexos) {
      expect(x.limitePersona).toBeGreaterThan(0);
      expect(x.limiteVarias).toBeGreaterThanOrEqual(x.limitePersona!);
      expect(x.empleados).toBe(25);
    }
    // Ya emitidas: número y vigencia por ramo.
    const emitidas = anexosDeCotizacion(rcAmbas, 'II', { polizas: [{ cramo: 37, cnpoliza: 'E-1', emitidaEn: '2026-12-11T14:00:00Z' }, { cramo: 27, cnpoliza: 'P-1', emitidaEn: '2026-12-11T14:00:00Z' }] });
    expect(emitidas.map((x) => x.cnpoliza)).toEqual(['P-1', 'E-1']);
  });

  it('sin póliza: deja los campos (póliza, desde, hasta, fecha) marcados por ramo para Nexus', async () => {
    const doc = await PDFDocument.create();
    const campos = await agregarAnexosEmision(doc, anexosDeCotizacion(rcAmbas, 'II'), assets);
    const bytes = await doc.save();
    salida('anexo-rcp-rce-sin-poliza.pdf', bytes);
    const leido = await PDFDocument.load(bytes);
    const marcados = camposPendientes(leido);
    expect(marcados).toEqual(campos);
    for (const cramo of [27, 37]) {
      expect(marcados.filter((c) => c.cramo === cramo).map((c) => c.campo).sort()).toEqual(['desde', 'fecha', 'hasta', 'poliza']);
    }
    for (const c of marcados) expect(c.pag).toBeLessThan(leido.getPageCount());
  });

  it('con póliza: sale lleno y sin marca; va antes del condicionado', async () => {
    const [a] = anexosDeCotizacion(rcg, 'II', { polizas: [{ cramo: 28, cnpoliza: '28-1-2026-000123', emitidaEn: '2026-12-11T14:00:00Z' }] });
    const doc = await PDFDocument.create();
    expect(await agregarAnexosEmision(doc, [a], assets)).toEqual([]);
    expect(camposPendientes(doc)).toEqual([]);
    salida('anexo-rcg-emitida.pdf', await doc.save());
  });

  it('anexo suelto de la pantalla final: lleno, sin campos pendientes y con el número de póliza en el título', async () => {
    const emitida = { polizas: [{ cramo: 27, cnpoliza: 'P-1', emitidaEn: '2026-12-11T14:00:00Z' }, { cramo: 37, cnpoliza: 'E-1', emitidaEn: '2026-12-11T14:00:00Z' }] };
    for (const a of [...anexosDeCotizacion(rcAmbas, 'II', emitida), ...anexosDeCotizacion(rcg, 'II', { polizas: [{ cramo: 28, cnpoliza: 'G-1', emitidaEn: '2026-12-11T14:00:00Z' }] })]) {
      const pdf = await PDFDocument.load(await generarPdfAnexoEmision(a, assets));
      expect(a.cnpoliza).toBeTruthy();
      expect(pdf.getTitle()).toContain(a.cnpoliza);
      expect(pdf.getPageCount()).toBeGreaterThanOrEqual(1);
      expect(camposPendientes(pdf)).toEqual([]);
    }
  });

  it('PDF de condicionado y anexos: el anexo va primero; sin condicionados no lleva constancia', async () => {
    const datos: DatosAnexoEmision[] = anexosDeCotizacion(rcg, 'II');
    const conAnexo = await PDFDocument.load(await generarPdfAnexosPoliza({ cotizacion: 'RCG-1', asegurado: comun.asegurado, rif: 'J-1', fecha: new Date() }, [], logoJpg, { datos, assets }));
    expect(conAnexo.getPageCount()).toBeGreaterThanOrEqual(1);
    expect(conAnexo.getTitle()).toContain('RCG-1');
    expect(camposPendientes(conAnexo).length).toBe(4);
    salida('anexo-rcg-sin-poliza.pdf', await conAnexo.save());
  });
});
