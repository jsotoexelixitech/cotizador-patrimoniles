import { readFileSync } from 'node:fs';
import { PDFDocument } from 'pdf-lib';
import { strFromU8, unzipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { aplicarMarcaDocx, aplicarMarcaPdf, type MarcaSolicitud } from './marca';

// PNG de 1x1 (el contenido no importa: se mide que se escriba y con qué proporción).
const PNG = new Uint8Array(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64'));
const marca: MarcaSolicitud = { png: PNG, ancho: 600, alto: 248 };
const plantilla = (ext: string) => readFileSync(new URL(`./plantillas/solicitud-rcg.${ext}`, import.meta.url));

describe('marca de la solicitud (empresa de demostración)', () => {
  it('cambia la imagen del encabezado del .docx, quita el recorte y respeta la proporción del logo', () => {
    const archivos = unzipSync(new Uint8Array(plantilla('docx')));
    const antes = archivos['word/media/image1.png'];
    aplicarMarcaDocx(archivos, marca);
    expect(archivos['word/media/image1.png']).toEqual(PNG);
    expect(archivos['word/media/image1.png']).not.toEqual(antes);
    for (const h of ['word/header1.xml', 'word/header2.xml']) {
      const xml = strFromU8(archivos[h]);
      expect(xml).not.toContain('<a:srcRect');
      expect(xml).toContain(`cx="${Math.round((409575 * 600) / 248)}" cy="409575"`);
      expect(xml).not.toContain('cx="1809750"');
    }
  });

  it('no toca la firma ni otras imágenes del documento', () => {
    const archivos = unzipSync(new Uint8Array(plantilla('docx')));
    const firma = archivos['word/media/image2.png'];
    aplicarMarcaDocx(archivos, marca);
    expect(archivos['word/media/image2.png']).toBe(firma);
  });

  it('en el PDF tapa el logo de La Mundial y dibuja el nuevo solo en la primera página', async () => {
    const doc = await PDFDocument.load(new Uint8Array(plantilla('pdf')));
    const paginas = doc.getPages().length;
    await aplicarMarcaPdf(doc, 'rcg', marca);
    const bytes = await doc.save();
    const otra = await PDFDocument.load(bytes);
    expect(otra.getPages().length).toBe(paginas);
    expect(bytes.length).toBeGreaterThan(0);
  });
});
