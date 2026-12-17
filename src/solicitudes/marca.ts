// Marca de la solicitud de la empresa de demostración de Nexus. Los formatos aprobados (.docx y .pdf) traen el logo de
// La Mundial en el encabezado; con una sesión de la empresa de demostración (la confirma el servidor: sesion.marcaDemo)
// se cambia por el logo de esa empresa, tomado de Nexus por GET {base}/sso/marca-logo. Para La Mundial y cualquier otra
// empresa no se toca nada.
import type { PDFDocument } from 'pdf-lib';
import { strFromU8, strToU8 } from 'fflate';

export interface MarcaSolicitud {
  /** Logo en PNG. */
  png: Uint8Array;
  ancho: number;
  alto: number;
}

/** Caja del logo en la primera página de cada formato (puntos, origen abajo a la izquierda; sale de la plantilla en PDF). */
export const CAJA_LOGO_PDF: Record<'rcg' | 'rcp' | 'rce', { x: number; y: number; w: number; h: number }> = {
  rcg: { x: 23.05, y: 742.75, w: 142.5, h: 32.25 },
  rcp: { x: 23.05, y: 742.75, w: 142.5, h: 32.25 },
  rce: { x: 28.45, y: 742.75, w: 142.5, h: 32.25 },
};

/**
 * Cambia el logo del encabezado del .docx: la imagen y su tamaño (el de La Mundial viene recortado de una imagen
 * cuadrada; el nuevo se muestra entero y con su proporción, a la misma altura). Modifica `archivos` (unzipSync).
 */
export function aplicarMarcaDocx(archivos: Record<string, Uint8Array>, m: MarcaSolicitud): void {
  for (const nombre of Object.keys(archivos)) {
    if (!/^word\/header\d+\.xml$/.test(nombre)) continue;
    const xml = strFromU8(archivos[nombre]);
    const ext = /<wp:extent cx="(\d+)" cy="(\d+)"\/>/.exec(xml);
    const rel = /<a:blip r:embed="([^"]+)"/.exec(xml);
    if (!ext || !rel || !xml.includes('<a:srcRect')) continue;
    const rels = archivos[nombre.replace('word/', 'word/_rels/') + '.rels'];
    const destino = rels && new RegExp(`Id="${rel[1]}"[^>]*Target="([^"]+)"|Target="([^"]+)"[^>]*Id="${rel[1]}"`).exec(strFromU8(rels));
    const ruta = destino && (destino[1] ?? destino[2]);
    if (!ruta) continue;
    const cy = Number(ext[2]);
    const cx = Math.round((cy * m.ancho) / m.alto);
    const nuevo = xml.replace(/<a:srcRect[^>]*\/>/g, '').split(`cx="${ext[1]}" cy="${ext[2]}"`).join(`cx="${cx}" cy="${cy}"`);
    archivos[nombre] = strToU8(nuevo);
    archivos[`word/${ruta}`] = m.png;
  }
}

/** Tapa el logo de La Mundial de la primera página del PDF y dibuja el de la empresa dentro de la misma caja. */
export async function aplicarMarcaPdf(doc: PDFDocument, ramo: keyof typeof CAJA_LOGO_PDF, m: MarcaSolicitud): Promise<void> {
  const { rgb } = await import('pdf-lib');
  const caja = CAJA_LOGO_PDF[ramo];
  const pagina = doc.getPages()[0];
  pagina.drawRectangle({ x: caja.x - 1, y: caja.y - 1, width: caja.w + 2, height: caja.h + 2, color: rgb(1, 1, 1), borderWidth: 0 });
  const imagen = await doc.embedPng(m.png);
  const escala = Math.min(caja.w / m.ancho, caja.h / m.alto);
  pagina.drawImage(imagen, { x: caja.x, y: caja.y, width: m.ancho * escala, height: m.alto * escala });
}

const ANCHO_MAX = 600;
let pendiente: Promise<MarcaSolicitud | null> | null = null;

/** Logo de la empresa de demostración (navegador): lo pide al servidor con la sesión SSO y lo pasa a PNG. null si no hay. */
export function cargarMarcaDemo(pedir: () => Promise<Response>): Promise<MarcaSolicitud | null> {
  if (!pendiente) {
    pendiente = (async () => {
      const res = await pedir();
      if (!res.ok) return null;
      const imagen = await createImageBitmap(await res.blob());
      const escala = Math.min(1, ANCHO_MAX / imagen.width);
      const ancho = Math.max(1, Math.round(imagen.width * escala));
      const alto = Math.max(1, Math.round(imagen.height * escala));
      const lienzo = new OffscreenCanvas(ancho, alto);
      lienzo.getContext('2d')!.drawImage(imagen, 0, 0, ancho, alto);
      const png = new Uint8Array(await (await lienzo.convertToBlob({ type: 'image/png' })).arrayBuffer());
      return { png, ancho, alto };
    })().catch(() => null);
    // Un fallo no se recuerda para siempre: el próximo intento vuelve a pedirlo.
    pendiente.then((r) => { if (!r) pendiente = null; });
  }
  return pendiente;
}
