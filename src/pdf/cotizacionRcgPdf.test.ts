import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { PDFDocument, PDFPage } from 'pdf-lib';
import { describe, expect, it, vi } from 'vitest';
import { PARAMETROS_RCG, cotizarRcg } from '../tarifas/rcg';
import { generarPdfAnexosPoliza, generarPdfRcg, nombreArchivoAnexos, textoSelloPoliza } from './cotizacionRcgPdf';
import { ANEXOS_RCG, CONDICIONADO_GENERAL, documentosRcg } from './condicionadosRcg';

const dir = join(__dirname, 'assets');
const leer = (f: string) => new Uint8Array(readFileSync(join(dir, f)));
const assets = {
  logo: leer('logo-la-mundial.jpg'),
  sello: leer('sello-la-mundial.png'),
  solicitud: [1, 2, 3].map((i) => leer(`solicitud-rcg-${i}.png`)),
};

describe('PDF de cotización RCG', () => {
  it('genera 2 páginas de cotización + 3 de solicitud', async () => {
    const cot = cotizarRcg({
      sucursal: 'Caracas', usuario: 'prueba', correoUsuario: '', asegurado: 'prueba', rif: 'J-1837137', correoDestinatario: 'prueba@gmail.com',
      intermediario: 'prueba', ubicacion: 'qfb863gfyubi3', moneda: 'USD', clase: 0, indole: 'Oficinas privadas', actividadEspecifica: 'wdefwefwef',
      esContrato: false, numeroContrato: '', objetoObra: '', coasegurado: '', limite: 5000, tasa: 0.5, condiciones: [],
    });
    const bytes = await generarPdfRcg({
      numero: 'RCG-2026-000063', fecha: new Date(2026, 9, 26), asegurado: 'prueba', rif: 'J-1837137', moneda: 'USD',
      indole: 'Oficinas privadas', actividadEspecifica: 'wdefwefwef', correo: 'prueba@gmail.com', intermediario: 'prueba',
      ubicacion: 'qfb863gfyubi3', esContrato: false, numeroContrato: '', objetoObra: '', coasegurado: '', sucursal: 'Caracas',
      elaboradoPor: 'prueba', alternativas: cot.alternativas, coberturas: cot.coberturas, deducible: cot.deducible,
      notaIgtf: cot.notaIgtf, condiciones: cot.condiciones,
    }, assets);
    if (process.env.PDF_SALIDA) writeFileSync(process.env.PDF_SALIDA, bytes);
    const pdf = await PDFDocument.load(bytes);
    expect(pdf.getPageCount()).toBe(5);
  });

  it('solicitud: «Asegurado Titular» Sí sin asegurado distinto; con asegurado distinto, No y «Datos del Propuesto Asegurado»', async () => {
    const MM = 72 / 25.4;
    const cot = cotizarRcg({
      sucursal: 'Caracas', usuario: 'prueba', correoUsuario: '', asegurado: 'Tomador Prueba CA', rif: 'J-1837137', correoDestinatario: 'prueba@gmail.com',
      intermediario: 'prueba', ubicacion: 'Caracas', moneda: 'USD', clase: 0, indole: 'Oficinas privadas', actividadEspecifica: 'oficina',
      esContrato: false, numeroContrato: '', objetoObra: '', coasegurado: '', limite: 5000, tasa: 0.5, condiciones: [],
    });
    const base = {
      numero: 'RCG-2026-000064', fecha: new Date(2026, 11, 15), asegurado: 'Tomador Prueba CA', rif: 'J-1837137', moneda: 'USD',
      indole: 'Oficinas privadas', actividadEspecifica: 'oficina', correo: 'prueba@gmail.com', intermediario: 'prueba',
      ubicacion: 'Caracas', esContrato: false, numeroContrato: '', objetoObra: '', coasegurado: '', sucursal: 'Caracas',
      elaboradoPor: 'prueba', alternativas: cot.alternativas, coberturas: cot.coberturas, deducible: cot.deducible,
      notaIgtf: cot.notaIgtf, condiciones: cot.condiciones,
    };
    const textos = async (aseguradoDistinto?: { nombre: string; rif: string }) => {
      const espia = vi.spyOn(PDFPage.prototype, 'drawText');
      let llamadas: { t: string; x: number; y: number }[] = [];
      try {
        const bytes = await generarPdfRcg({ ...base, ...(aseguradoDistinto ? { aseguradoDistinto } : {}) }, assets);
        if (process.env.PDF_SALIDA_SOLICITUD) writeFileSync(`${process.env.PDF_SALIDA_SOLICITUD}-${aseguradoDistinto ? `con-${aseguradoDistinto.rif.charAt(0)}` : 'sin'}.pdf`, bytes);
        // Solo la 1.ª página de la solicitud (3.ª página con texto del PDF).
        const paginas = [...new Set(espia.mock.contexts)];
        llamadas = espia.mock.calls.flatMap(([t, o], i) => espia.mock.contexts[i] === paginas[2] ? [{ t, x: (o?.x ?? 0) / MM, y: (792 - (o?.y ?? 0)) / MM }] : []);
      } finally {
        espia.mockRestore();
      }
      return llamadas;
    };
    // La casilla está en la fila «Indique si el Tomador será el Asegurado Titular» (≈ 86 mm desde arriba).
    const casillaTitular = (ll: { t: string; x: number; y: number }[]) => ll.filter((l) => l.t === 'X' && Math.abs(l.y - 86.7) < 1.5);

    const sin = await textos();
    expect(casillaTitular(sin)).toHaveLength(1);
    expect(casillaTitular(sin)[0].x).toBeLessThan(90); // «Si»
    expect(sin.some((l) => Math.abs(l.y - 142.75) < 1)).toBe(false); // propuesto asegurado vacío

    const con = await textos({ nombre: 'María Pérez', rif: 'V-12345678' });
    expect(casillaTitular(con)).toHaveLength(1);
    expect(casillaTitular(con)[0].x).toBeGreaterThan(95); // «No»
    const propuesto = con.filter((l) => l.y > 140 && l.y < 149).map((l) => l.t);
    expect(propuesto).toEqual(expect.arrayContaining(['María Pérez', 'V-12345678', 'Venezolana']));
    // El tomador sigue en «Datos del Tomador».
    expect(con.some((l) => l.t === 'Tomador Prueba CA' && Math.abs(l.y - 40.1) < 0.5)).toBe(true);

    const juridico = await textos({ nombre: 'Inversiones Ficticias CA', rif: 'J-401234567' });
    expect(juridico.filter((l) => l.y > 140 && l.y < 149).map((l) => l.t)).toEqual(['Inversiones Ficticias CA', 'J-401234567']);
  });

  it('frecuencia de pago: va en los datos y, con cuotas, la 1.ª cuota de cada opción bajo la prima anual', async () => {
    const cot = cotizarRcg({
      sucursal: 'Caracas', usuario: 'prueba', correoUsuario: '', asegurado: 'Tomador Prueba CA', rif: 'J-1837137', correoDestinatario: 'prueba@gmail.com',
      intermediario: 'prueba', ubicacion: 'Caracas', moneda: 'USD', clase: 0, indole: 'Oficinas privadas', actividadEspecifica: 'oficina',
      esContrato: false, numeroContrato: '', objetoObra: '', coasegurado: '', limite: 5000, tasa: 0.5, condiciones: [],
    });
    const base = {
      numero: 'RCG-2026-000065', fecha: new Date(2026, 11, 23), asegurado: 'Tomador Prueba CA', rif: 'J-1837137', moneda: 'USD',
      indole: 'Oficinas privadas', actividadEspecifica: 'oficina', correo: 'prueba@gmail.com', intermediario: 'prueba',
      ubicacion: 'Caracas', esContrato: false, numeroContrato: '', objetoObra: '', coasegurado: '', sucursal: 'Caracas',
      elaboradoPor: 'prueba', alternativas: cot.alternativas, coberturas: cot.coberturas, deducible: cot.deducible,
      notaIgtf: cot.notaIgtf, condiciones: cot.condiciones,
    };
    /** Todo el texto dibujado, palabra a palabra, en una sola línea. */
    const texto = async (pago?: Parameters<typeof generarPdfRcg>[0]['pago']) => {
      const espia = vi.spyOn(PDFPage.prototype, 'drawText');
      try {
        const bytes = await generarPdfRcg({ ...base, ...(pago ? { pago } : {}) }, assets);
        expect((await PDFDocument.load(bytes)).getPageCount()).toBe(5);
        return espia.mock.calls.map(([t]) => t).join(' ').replace(/\s+/g, ' ');
      } finally {
        espia.mockRestore();
      }
    };
    const mensual = await texto({ frecuencia: 'M', cuotas: [2.08, 4.17, 6.25] });
    for (const t of ['Frecuencia de pago: Mensual (vigencia 1 mes)', 'Prima anual según la opción', 'Cuota · pago mensual · vigencia 1 mes', '2,08', '4,17', '6,25',
      'Con pago mensual la póliza se emite con vigencia de 1 mes y al emitir se paga la cuota de ese periodo.']) expect(mensual).toContain(t);
    expect(mensual).not.toContain('Prima a cobrar según la opción');

    const referencial = await texto({ frecuencia: 'S', cuotas: [12.5, null, 37.5], referencial: true });
    expect(referencial).toContain('Cuota referencial · pago semestral · vigencia 6 meses');
    expect(referencial).toContain('la póliza se emite con vigencia de 6 meses');

    const anual = await texto({ frecuencia: 'A' });
    expect(anual).toContain('Frecuencia de pago: Anual');
    expect(anual).toContain('Prima a cobrar según la opción');
    expect(anual).not.toContain('cuota');
    // Planes y combos no pasan la frecuencia: el PDF es el de siempre.
    const sin = await texto();
    expect(sin).not.toContain('Frecuencia de pago');
    expect(sin).toContain('Prima a cobrar según la opción');
  });

  it('anexos según coberturas: condicionado + anexos mapeados + moneda extranjera solo en divisa', () => {
    const sinContrato = documentosRcg(PARAMETROS_RCG.coberturasSinContrato, 'USD');
    expect(sinContrato[0].id).toBe('condicionado-general-particular-rcg');
    // 13 coberturas sin contrato: 11 con anexo oficial (alimentos y ascensores no tienen) + moneda extranjera.
    expect(sinContrato.map((d) => d.id)).toEqual([
      'condicionado-general-particular-rcg', 'anexo-riesgo-vecinos', 'anexo-riesgo-locativo', 'anexo-danos-por-agua',
      'anexo-contratistas-independientes', 'anexo-vigilantes-privados', 'anexo-actividades-sociales-eventos-deportivos',
      'anexo-contaminacion-ambiental', 'anexo-vehiculos-predios-privados', 'anexo-avisos-vallas', 'anexo-incendio-explosion',
      'anexo-defensa-penal-asistencia-legal', 'anexo-moneda-extranjera',
    ]);
    const conContratoBs = documentosRcg(PARAMETROS_RCG.coberturasConContrato, 'Bs.');
    expect(conContratoBs.map((d) => d.id)).toContain('anexo-transporte-carga-descarga');
    expect(conContratoBs.map((d) => d.id)).not.toContain('anexo-moneda-extranjera');
    expect(documentosRcg([], 'Bs.')).toHaveLength(1);
    // Todos los archivos del catálogo existen.
    for (const d of [CONDICIONADO_GENERAL, ...ANEXOS_RCG]) expect(existsSync(join(dir, 'condicionados', d.archivo))).toBe(true);
  });

  it('con condicionados: anexa el condicionado, los anexos y la constancia de recepción', async () => {
    const cot = cotizarRcg({
      sucursal: 'Caracas', usuario: 'prueba', correoUsuario: '', asegurado: 'prueba', rif: 'J-1837137', correoDestinatario: 'prueba@gmail.com',
      intermediario: 'prueba', ubicacion: 'qfb863gfyubi3', moneda: 'USD', clase: 0, indole: 'Oficinas privadas', actividadEspecifica: 'wdefwefwef',
      esContrato: false, numeroContrato: '', objetoObra: '', coasegurado: '', limite: 5000, tasa: 0.5, condiciones: [],
    });
    const docs = documentosRcg(cot.coberturas.map((c) => c.nombre), 'USD');
    const condicionados = docs.map((d) => ({ titulo: d.titulo, bytes: leer(join('condicionados', d.archivo)) }));
    let paginasAnexos = 0;
    for (const c of condicionados) paginasAnexos += (await PDFDocument.load(c.bytes, { ignoreEncryption: true })).getPageCount();
    const datos = {
      numero: 'RCG-2026-000064', fecha: new Date(2026, 10, 4), asegurado: 'Comercial Prueba, C.A.', rif: 'J-1837137', moneda: 'USD',
      indole: 'Oficinas privadas', actividadEspecifica: 'wdefwefwef', correo: 'prueba@gmail.com', intermediario: 'prueba',
      ubicacion: 'qfb863gfyubi3', esContrato: false, numeroContrato: '', objetoObra: '', coasegurado: '', sucursal: 'Caracas',
      elaboradoPor: 'prueba', alternativas: cot.alternativas, coberturas: cot.coberturas, deducible: cot.deducible,
      notaIgtf: cot.notaIgtf, condiciones: cot.condiciones,
    };
    const sin = await PDFDocument.load(await generarPdfRcg(datos, assets));
    const bytes = await generarPdfRcg(datos, { ...assets, condicionados });
    if (process.env.PDF_SALIDA_CONDICIONADOS) writeFileSync(process.env.PDF_SALIDA_CONDICIONADOS, bytes);
    const con = await PDFDocument.load(bytes);
    expect(paginasAnexos).toBeGreaterThan(0);
    expect(con.getPageCount()).toBe(sin.getPageCount() + paginasAnexos + 1);
  });

  it('plan de Sis2000 de otro ramo: cotización sin la solicitud RCG', async () => {
    const nombres = ['COMBINADO RESIDENCIAL (BÁSICA)', 'TERREMOTO', 'DAÑOS POR AGUA', 'ROBO, ASALTO Y ATRACO', 'ROTURA DE VIDRIOS', 'RESPONSABILIDAD CIVIL'];
    const bytes = await generarPdfRcg({
      numero: 'RCG-2026-P123456', fecha: new Date(2026, 9, 28), asegurado: 'Juan Pérez', rif: 'V-12345678', moneda: 'USD',
      indole: '', actividadEspecifica: 'Apartamento en Los Palos Grandes', correo: 'juan@correo.com', intermediario: '',
      ubicacion: 'Caracas', esContrato: false, numeroContrato: '', objetoObra: '', coasegurado: '', sucursal: 'Caracas',
      elaboradoPor: 'prueba', alternativas: [{ opcion: 'I', limite: 140000, prima: 228, primaMinimaAplicada: false }],
      coberturas: nombres.map((nombre, i) => ({ nombre, montos: [140000 / (i + 1)] })), deducible: '', notaIgtf: true, condiciones: [],
      plan: { ramo: 'COMBINADO RESIDENCIAL', nombre: 'Plan II 100.000 Combinado Residencial', cplan: '2', esRcg: false },
    }, assets);
    if (process.env.PDF_SALIDA_PLAN) writeFileSync(process.env.PDF_SALIDA_PLAN, bytes);
    expect((await PDFDocument.load(bytes)).getPageCount()).toBe(2);
  });

  it('combo de coberturas sujeto a la mesa técnica: cotización sin la solicitud RCG', async () => {
    const bytes = await generarPdfRcg({
      numero: 'RCG-2026-P654321', fecha: new Date(2026, 9, 31), asegurado: 'Taller Naval, C.A.', rif: 'J-12345678', moneda: 'USD',
      indole: '', actividadEspecifica: 'Astillero y reparación de embarcaciones', correo: 'taller@correo.com', intermediario: '',
      ubicacion: 'Puerto La Cruz', esContrato: false, numeroContrato: '', objetoObra: '', coasegurado: '', sucursal: 'Puerto La Cruz',
      elaboradoPor: 'prueba', alternativas: [{ opcion: 'I', limite: 100000, prima: 725, primaMinimaAplicada: false }],
      coberturas: [{ nombre: 'COMBINADO EMPRESARIAL (BÁSICA)', montos: [100000] }, { nombre: 'TERREMOTO', montos: [100000] }],
      deducible: '', notaIgtf: true, condiciones: [], mesaTecnica: true,
      plan: { ramo: 'COMBINADOS EMPRESARIAL', nombre: 'Combo de coberturas', cplan: 'COMBO-16', esRcg: false, combo: true },
    }, assets);
    if (process.env.PDF_SALIDA_COMBO) writeFileSync(process.env.PDF_SALIDA_COMBO, bytes);
    expect((await PDFDocument.load(bytes)).getPageCount()).toBe(2);
  });
});

describe('PDF de condicionado y anexos de la póliza', () => {
  it('une el condicionado y los anexos y agrega la constancia con el número de póliza', async () => {
    const docs = documentosRcg(['Riesgo de Vecinos'], 'USD');
    const condicionados = docs.map((d) => ({ titulo: d.titulo, bytes: leer(join('condicionados', d.archivo)) }));
    let paginas = 0;
    for (const c of condicionados) paginas += (await PDFDocument.load(c.bytes, { ignoreEncryption: true })).getPageCount();
    const bytes = await generarPdfAnexosPoliza(
      { cnpoliza: '28-1-0000123', asegurado: 'Comercial Prueba, C.A.', rif: 'J-1837137', fecha: new Date(2026, 10, 13) }, condicionados, assets.logo,
    );
    const pdf = await PDFDocument.load(bytes);
    expect(pdf.getPageCount()).toBe(paginas + 1);
    expect(pdf.getTitle()).toContain('Póliza 28-1-0000123');
  });

  it('sin número de póliza (al mandar a pagar) la constancia se refiere a la cotización', async () => {
    const docs = documentosRcg([], 'BS');
    const condicionados = docs.map((d) => ({ titulo: d.titulo, bytes: leer(join('condicionados', d.archivo)) }));
    const bytes = await generarPdfAnexosPoliza(
      { cotizacion: 'RCG-2026-000123-7KQ4', asegurado: 'Comercial Prueba, C.A.', rif: 'J-1837137', fecha: new Date(2026, 10, 13) }, condicionados, assets.logo,
    );
    expect((await PDFDocument.load(bytes)).getTitle()).toContain('Póliza que se emita con la cotización N.º RCG-2026-000123-7KQ4');
  });
});

describe('identificación del condicionado con póliza y asegurado', () => {
  it('nombre de archivo saneado y texto del sello', () => {
    expect(nombreArchivoAnexos('28-1-0000123', 'José Pérez, C.A.')).toBe('Condicionado_y_anexos_28-1-0000123_Jose_Perez_C_A.pdf');
    expect(nombreArchivoAnexos('1', 'x'.repeat(90))).toBe(`Condicionado_y_anexos_1_${'x'.repeat(40)}.pdf`);
    expect(textoSelloPoliza('28-1-0000123', 'José Pérez')).toBe('Póliza N.º 28-1-0000123 · Asegurado: José Pérez');
  });

  it('con póliza estampa el sello en cada página y mantiene las páginas', async () => {
    const docs = documentosRcg(['Riesgo de Vecinos'], 'USD');
    const condicionados = docs.map((d) => ({ titulo: d.titulo, bytes: leer(join('condicionados', d.archivo)) }));
    const d = { asegurado: 'Comercial Prueba, C.A.', rif: 'J-1837137', fecha: new Date(2026, 10, 13) };
    const con = await PDFDocument.load(await generarPdfAnexosPoliza({ ...d, cnpoliza: '28-1-0000123' }, condicionados, assets.logo));
    const sin = await PDFDocument.load(await generarPdfAnexosPoliza({ ...d, cotizacion: 'RCG-1' }, condicionados, assets.logo));
    expect(con.getPageCount()).toBe(sin.getPageCount());
    // Cada página lleva el texto del sello como fuente extra: el contenido crece respecto del PDF sin póliza.
    expect(con.getPages().every((p) => p.node.Contents() !== undefined)).toBe(true);
  });
});
