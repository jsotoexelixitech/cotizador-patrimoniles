// «Anexo de Emisión» de La Mundial para RCG (ramo 28), RCP (ramo 27) y RCE (ramo 37): las plantillas Word del área
// técnica (Anexo N° 01 Emisión) en texto vectorial con pdf-lib. Va primero en el PDF «Condicionado y anexos».
// El número de póliza, la vigencia (desde / hasta) y la fecha se conocen recién al emitir: si todavía no hay póliza
// (pago en línea, Nexus emite después) esos campos quedan en blanco con una raya y sus posiciones se guardan en el
// diccionario Info del PDF (clave CAMPOS_ANEXO_CLAVE); Nexus los escribe al emitir y borra la marca.
import { PDFDict, PDFDocument, PDFHexString, PDFName, StandardFonts, rgb, type PDFFont, type PDFImage, type PDFPage, type RGB } from 'pdf-lib';
import { CRAMO_ANEXO } from '../cotizaciones/anexoEmision';
import { ocultarLogoLm } from '../marca';

export type RamoAnexo = 'rcg' | 'rcp' | 'rce';

export interface DatosAnexoEmision {
  ramo: RamoAnexo;
  /** Ya emitida: se imprime; si no, queda el campo para Nexus. */
  cnpoliza?: string;
  /** Fecha de emisión (vigencia desde = ese día, hasta = un año después, igual que nest-api). */
  emitidaEn?: Date;
  /** Meses de vigencia de la póliza cuando la cotización fijó menos de un año (hasta = desde + meses). */
  meses?: number;
  /**
   * Frecuencia de pago en cuotas (Semestral, Trimestral, Mensual): la póliza sale por el periodo (`meses`) y se paga
   * `cuota`; `prima` sigue siendo la anual. Sin ella: pago único (anual o contrato corto).
   */
  frecuencia?: string;
  cuota?: number;
  asegurado: string;
  indole: string;
  direccion: string;
  intermediario: string;
  codigo: string;
  coasegurado: string;
  numeroContrato: string;
  objeto: string;
  ubicacion: string;
  /** Símbolo de la moneda de la póliza (USD, EUR, Bs). */
  moneda: string;
  /** Límite por evento / año póliza. */
  limite: number;
  prima: number;
  /** «No incluye 3 % del IGTF» (divisas). */
  notaIgtf: boolean;
  /** RCG */
  coberturas?: string[];
  deducible?: string;
  /** RCP / RCE */
  nomina?: number;
  empleados?: number;
  limitePersona?: number;
  limiteVarias?: number;
}

export interface AssetsAnexo { logo: Uint8Array; pie: Uint8Array; marcaAgua: Uint8Array; sello: Uint8Array }

/** Campo que Nexus llena al emitir. `cramo` identifica la póliza (RCP + RCE van en el mismo PDF). */
export interface CampoAnexo {
  campo: 'poliza' | 'desde' | 'hasta' | 'fecha';
  cramo: number;
  pag: number;
  x: number;
  y: number;
  size: number;
  ancho: number;
  negrita?: boolean;
}

export const CAMPOS_ANEXO_CLAVE = 'ExelixiCamposAnexo';

const W = 612;
const H = 792;
const L = 56;
const R = 556;
const CW = R - L;
const TOP = 690;
const BOTTOM = 96;

const hex = (h: string): RGB => rgb(parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255);
const C = { navy: hex('#17235b'), tinta: hex('#1e293b'), texto: hex('#334155'), gris: hex('#64748b'), filete: hex('#94a3b8'), suave: hex('#e8eef7') };

const limpiar = (s: unknown) => String(s ?? '')
  .replace(/[  \t\r\n]+/g, ' ')
  .replace(/[‑−]/g, '-')
  .replace(/[^\x20-\x7e\xa0-\xff–—‘’“”•…€]/g, '')
  .replace(/ {2,}/g, ' ')
  .trim();

const importe = (n: number) => Number(n || 0).toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const dos = (n: number) => String(n).padStart(2, '0');

/**
 * Vigencia como la arma nest-api al emitir: desde = fecha UTC de la emisión, hasta = un año después. Con `meses` (la
 * vigencia que fijó la cotización), hasta = desde + meses, respetando el fin de mes igual que nest-api (sumarMeses).
 */
export function vigenciaDeEmision(emitidaEn: Date, meses?: number): { desde: string; hasta: string; fecha: string } {
  const y = emitidaEn.getUTCFullYear();
  const m = emitidaEn.getUTCMonth();
  const d = emitidaEn.getUTCDate();
  let hasta = `${dos(d)}/${dos(m + 1)}/${y + 1}`;
  if (meses && meses > 0) {
    const ultimoDia = new Date(Date.UTC(y, m + meses + 1, 0)).getUTCDate();
    const f = new Date(Date.UTC(y, m + meses, Math.min(d, ultimoDia)));
    hasta = `${dos(f.getUTCDate())}/${dos(f.getUTCMonth() + 1)}/${f.getUTCFullYear()}`;
  }
  return {
    desde: `${dos(d)}/${dos(m + 1)}/${y}`,
    hasta,
    fecha: `${d} de ${MESES[m]} de ${y}.`,
  };
}

const RAMOS: Record<RamoAnexo, string> = {
  rcg: 'Responsabilidad Civil General',
  rcp: 'Responsabilidad Civil Patronal',
  rce: 'Responsabilidad Civil Empresarial',
};

const INTERES: Record<RamoAnexo, string> = {
  rcg: 'Ampara la Responsabilidad Civil General en que pueda incurrir el asegurado frente a terceros por lesiones corporales y/o '
    + 'daños a la propiedad, por los cuales sea legalmente responsable y obligado a pagar mediante sentencia firme y sujeto a los '
    + 'límites, términos y condiciones de la póliza a emitir, derivada de las operaciones que realiza el Asegurado o bajo el contrato indicado.',
  rcp: 'El Asegurador indemnizará hasta el límite de responsabilidad indicado en el Cuadro Póliza Recibo, los montos que el '
    + 'Asegurado esté obligado a pagar a cualesquiera de sus trabajadores o a sus causahabientes, de acuerdo en lo establecido en el '
    + 'Título VII de la Ley Orgánica del Trabajo, las Trabajadoras y los Trabajadores, Ley del Seguro Social Obligatorio y Ley Orgánica '
    + 'de Prevención, Condiciones y Medio Ambiente de Trabajo, por las consecuencias de accidentes laborales ocurridos y enfermedades '
    + 'ocupacionales acontecidas durante la vigencia de la Póliza, y en las cuales el Asegurado tenga responsabilidad, y que le hayan '
    + 'ocasionado al Trabajador, cualesquiera de las siguientes contingencias:',
  rce: 'Responsabilidad Civil General extracontractual frente a terceros, en que pueda incurrir EL ASEGURADO, o sus empleados, socios '
    + 'y directores mientras estén desempeñando funciones inherentes a sus cargos, por lesiones corporales y/o daños materiales, por '
    + 'los cuales sea legalmente responsable y obligado a pagar, que se deriven de la actividad del Asegurado.',
};

const TABLA_RCP: [string, string, string][] = [
  ['Muerte', 'Cinco (5) años de salario', 'Ocho (8) años contados por días continuos'],
  ['Discapacidad Absoluta y Permanente para cualquier actividad', 'Cuatro (4) años de salario', 'Siete (7) años contados por días continuos'],
  ['Discapacidad Total y Permanente para el trabajo habitual', 'Tres (3) años de salario', 'Seis (6) años contados por días continuos'],
  ['Discapacidad Parcial y Permanente mayor del 25 % de su capacidad física e intelectual para su profesión u oficio habitual', 'Dos (2) años de salario', 'Cinco (5) años contados por días continuos'],
  ['Discapacidad Parcial y Permanente menor del 25 % de su capacidad física o intelectual para su profesión u oficio habitual', 'Un (1) año de salario', 'Cuatro (4) años contados por días continuos'],
  ['Discapacidad Temporal', 'Doble salario por los días que dure la incapacidad', 'Un (1) año'],
  ['Gran Discapacidad asociada a la discapacidad absoluta permanente', 'Cinco (5) años de salario', 'Ocho (8) años contados por días continuos'],
  ['Gran Discapacidad asociada a la discapacidad temporal', 'Triple salario por los días que dure la incapacidad', 'Un (1) año'],
  ['Gastos de Entierro', 'Hasta cinco (5) salarios mínimos', ''],
];

const TABLA_RCE: [string, string, string][] = [
  ['Muerte', 'Cinco (5) años de salario', 'Ocho (8) años de salario'],
  ['Discapacidad Absoluta y Permanente para cualquier actividad', 'Cuatro (4) años de salario', 'Siete (7) años de salario'],
  ['Discapacidad Total y Permanente para el trabajo habitual', 'Tres (3) años de salario', 'Seis (6) años de salario'],
  ['Discapacidad Parcial y Permanente (mayor del 25 % de su capacidad física e intelectual para su profesión u oficio habitual)', 'Dos (2) años de salario', 'Cinco (5) años de salario'],
  ['Discapacidad Parcial y Permanente (menor del 25 % de su capacidad física o intelectual para su profesión u oficio habitual)', 'Un (1) año de salario', 'Cuatro (4) años de salario'],
  ['Discapacidad Temporal', 'Doble salario por los días que dure la incapacidad', ''],
  ['Gran Discapacidad + Discapacidad Absoluta y Permanente (el trabajador está obligado a auxiliarse de otras personas)', 'Cinco (5) años de salario', 'Ocho (8) años de salario'],
  ['Secuelas o Deformaciones', 'Cinco (5) años de salario', ''],
];

const EXCLUSIONES: Record<RamoAnexo, string> = {
  rcg: 'Las indicadas en las Condiciones Generales y Particulares y anexo de coberturas de la Póliza de Responsabilidad Civil General, aprobados por la Superintendencia de la Actividad Aseguradora.',
  rcp: 'Las indicadas en las Condiciones Generales y Particulares y anexo de coberturas de la Póliza de Responsabilidad Civil Patronal, aprobados por la Superintendencia de la Actividad Aseguradora.',
  rce: '',
};

const LEY = 'Este seguro se regirá y queda sometido exclusivamente al ordenamiento jurídico y a la jurisdicción de los tribunales de Caracas – Venezuela.';
const DEMAS = 'Todos los demás términos y condiciones aplicables a este Anexo se regirán por lo establecido en los documentos que forman parte '
  + 'del contrato de seguro al cual se adhiere; si surgieren contradicciones con estos prevalecerá lo establecido en este anexo.';

/** Segmento de párrafo: texto (normal o negrita) o un campo de ancho fijo (vigencia). */
type Seg = { t: string; b?: boolean } | { campo: 'desde' | 'hasta'; valor?: string };

interface Ctx {
  doc: PDFDocument;
  regular: PDFFont;
  bold: PDFFont;
  img: Record<Exclude<keyof AssetsAnexo, 'logo'>, PDFImage> & { logo: PDFImage | null };
  campos: CampoAnexo[];
}

/** Dibuja las páginas del anexo de una póliza al final de `doc`. */
function paginasAnexo(ctx: Ctx, d: DatosAnexoEmision) {
  const { doc, regular, bold, img } = ctx;
  const cramo = CRAMO_ANEXO[d.ramo];
  const vig = d.cnpoliza && d.emitidaEn ? vigenciaDeEmision(d.emitidaEn, d.meses) : null;
  const mon = limpiar(d.moneda) || 'USD';
  let page: PDFPage = null as unknown as PDFPage;
  let y = 0;

  const nueva = () => {
    page = doc.addPage([W, H]);
    page.drawImage(img.marcaAgua, { x: 6, y: 94, width: 600, height: 591.36, opacity: 0.6 });
    if (img.logo) page.drawImage(img.logo, { x: L, y: 712, width: 108, height: (108 * img.logo.height) / img.logo.width });
    const titulo = 'Anexo N° 01 – Emisión';
    page.drawText(titulo, { x: R - bold.widthOfTextAtSize(titulo, 13), y: 736, size: 13, font: bold, color: C.navy });
    const ramo = limpiar(RAMOS[d.ramo]);
    page.drawText(ramo, { x: R - regular.widthOfTextAtSize(ramo, 9), y: 722, size: 9, font: regular, color: C.gris });
    page.drawLine({ start: { x: L, y: 704 }, end: { x: R, y: 704 }, thickness: 0.8, color: C.navy });
    page.drawImage(img.pie, { x: 48, y: 18, width: 516, height: 69.79 });
    y = TOP;
  };
  const espacio = (alto: number) => { if (y - alto < BOTTOM) nueva(); };
  const pagActual = () => doc.getPageCount() - 1;
  /** Raya del campo en blanco + marca para Nexus. */
  const campoVacio = (campo: CampoAnexo['campo'], x: number, yy: number, ancho: number, size: number, negrita = false) => {
    page.drawLine({ start: { x, y: yy - 2 }, end: { x: x + ancho, y: yy - 2 }, thickness: 0.6, color: C.tinta });
    ctx.campos.push({ campo, cramo, pag: pagActual(), x: x + 1, y: yy, size, ancho, ...(negrita ? { negrita } : {}) });
  };

  /** Párrafo justificado a la izquierda con negritas y campos de vigencia en línea. */
  const parrafo = (segs: Seg[], o: { size?: number; x?: number; ancho?: number; antes?: number; color?: RGB } = {}) => {
    const size = o.size ?? 9.5;
    const x0 = o.x ?? L;
    const ancho = o.ancho ?? R - x0;
    const lh = size * 1.38;
    y -= o.antes ?? 0;
    type Tok = { w: string; b: boolean } | { campo: 'desde' | 'hasta'; valor?: string };
    const toks: Tok[] = [];
    for (const s of segs) {
      if ('campo' in s) toks.push(s);
      else for (const w of limpiar(s.t).split(' ').filter(Boolean)) toks.push({ w, b: !!s.b });
    }
    const anchoCampo = regular.widthOfTextAtSize('00/00/0000', size) + 8;
    const anchoTok = (t: Tok) => ('campo' in t ? anchoCampo : (t.b ? bold : regular).widthOfTextAtSize(t.w, size));
    const sp = regular.widthOfTextAtSize(' ', size);
    let linea: Tok[] = [];
    let usado = 0;
    const volcar = () => {
      espacio(lh);
      let x = x0;
      for (const t of linea) {
        if ('campo' in t) {
          if (t.valor) page.drawText(t.valor, { x: x + 2, y, size, font: bold, color: C.tinta });
          else campoVacio(t.campo, x + 2, y, anchoCampo - 4, size, true);
        } else page.drawText(t.w, { x, y, size, font: t.b ? bold : regular, color: o.color ?? C.texto });
        x += anchoTok(t) + sp;
      }
      y -= lh;
      linea = [];
      usado = 0;
    };
    for (const t of toks) {
      const w = anchoTok(t);
      if (linea.length && usado + sp + w > ancho) volcar();
      usado += (linea.length ? sp : 0) + w;
      linea.push(t);
    }
    if (linea.length) volcar();
  };

  /** «Rótulo: valor» en una línea (el valor parte en varias si no cabe). */
  const dato = (rotulo: string, valor: string, o: { antes?: number; anchoRotulo?: number } = {}) => {
    parrafo([{ t: `${rotulo} `, b: true }, { t: valor || 'No aplica' }], { antes: o.antes });
  };

  nueva();

  // Encabezado: póliza, ramo y datos del asegurado en un recuadro.
  const filas: [string, string][] = [
    ['Póliza No.:', ''], ['Ramo:', RAMOS[d.ramo]], ['Asegurado:', d.asegurado], ['Índole:', d.indole], ['Dirección:', d.direccion],
    ['Intermediario:', d.intermediario], ['Código:', d.codigo],
  ];
  const alto = filas.length * 15 + 10;
  page.drawRectangle({ x: L, y: y - alto + 10, width: CW, height: alto, color: C.suave, borderColor: C.filete, borderWidth: 0.6 });
  y -= 6;
  for (const [r, v] of filas) {
    page.drawText(limpiar(r), { x: L + 10, y, size: 9.5, font: bold, color: C.navy });
    const xv = L + 100;
    if (r === 'Póliza No.:') {
      if (d.cnpoliza) page.drawText(limpiar(d.cnpoliza), { x: xv, y, size: 10, font: bold, color: C.tinta });
      else campoVacio('poliza', xv, y, 160, 10, true);
    } else {
      let t = limpiar(v) || '—';
      while (t.length > 4 && regular.widthOfTextAtSize(t, 9.5) > R - 10 - xv) t = `${t.slice(0, -2)}…`;
      page.drawText(t, { x: xv, y, size: 9.5, font: regular, color: C.tinta });
    }
    y -= 15;
  }
  y -= 14;

  parrafo([
    { t: `Por medio del presente anexo se hace constar que se procede con la Emisión de la referida póliza por el periodo de seguro comprendido entre el` },
    { campo: 'desde', valor: vig?.desde }, { t: 'hasta el' }, { campo: 'hasta', valor: vig?.hasta },
    { t: 'bajo los siguientes términos y condiciones:' },
  ]);

  if (d.ramo === 'rce') {
    parrafo([{ t: 'Interés Asegurable: ', b: true }, { t: INTERES.rce }], { antes: 6 });
    dato('COASEGURADO:', d.coasegurado, { antes: 6 });
    dato('N° DE CONTRATO:', d.numeroContrato);
    dato('OBJETO DE LA OBRA:', d.objeto);
    dato('Dirección de Riesgo:', d.ubicacion);
    dato('No. de Empleados:', d.empleados ? String(d.empleados) : '');
  } else {
    dato('COASEGURADO:', d.coasegurado, { antes: 6 });
    dato('N° DE CONTRATO:', d.numeroContrato);
    dato('UBICACIÓN DEL RIESGO:', d.ubicacion);
    dato('OBJETO:', d.objeto);
    if (d.ramo === 'rcp') {
      dato('Nómina Anual Estimada:', d.nomina ? `${mon} ${importe(d.nomina)}` : '');
      dato('Cantidad de Empleados:', d.empleados ? String(d.empleados) : '');
    }
    parrafo([{ t: 'Interés Asegurable: ', b: true }, { t: INTERES[d.ramo] }], { antes: 6 });
  }

  const tabla = (titulo: string, filasT: [string, string, string][]) => {
    y -= 6;
    const cols = [CW * 0.48, CW * 0.26, CW * 0.26];
    const size = 8.5;
    const partir = (t: string, ancho: number, font: PDFFont) => {
      const out: string[] = [];
      let f = '';
      for (const w of limpiar(t).split(' ').filter(Boolean)) {
        const p = f ? `${f} ${w}` : w;
        if (font.widthOfTextAtSize(p, size) > ancho - 8 && f) { out.push(f); f = w; } else f = p;
      }
      if (f) out.push(f);
      return out;
    };
    const fila = (celdas: string[], cab: boolean) => {
      const font = cab ? bold : regular;
      const lineas = celdas.map((c, i) => partir(c, cols[i], font));
      const altoF = Math.max(1, ...lineas.map((l) => l.length)) * size * 1.3 + 6;
      espacio(altoF);
      let x = L;
      celdas.forEach((_, i) => {
        page.drawRectangle({ x, y: y - altoF, width: cols[i], height: altoF, borderColor: C.filete, borderWidth: 0.5, ...(cab ? { color: C.suave } : {}) });
        lineas[i].forEach((l, k) => page.drawText(l, { x: x + 4, y: y - 4 - size - k * size * 1.3 + 1, size, font, color: cab ? C.navy : C.tinta }));
        x += cols[i];
      });
      y -= altoF;
    };
    fila([titulo, 'Monto Mínimo', 'Monto Máximo'], true);
    for (const f of filasT) fila(f, false);
    y -= 20;
  };

  if (d.ramo === 'rcg') {
    parrafo([{ t: 'Límite máximo de responsabilidad por evento / Año Póliza: ', b: true }, { t: `${mon} ${importe(d.limite)}` }], { antes: 6 });
    parrafo([{ t: 'Coberturas:', b: true }], { antes: 4 });
    for (const c of d.coberturas ?? []) parrafo([{ t: `•  ${c}` }], { x: L + 12 });
  } else {
    tabla(d.ramo === 'rcp' ? 'Cobertura Básica' : 'Coberturas Básicas', d.ramo === 'rcp' ? TABLA_RCP : TABLA_RCE);
    if (d.ramo === 'rcp') {
      parrafo([{ t: 'LÍMITES MÁXIMOS DE COBERTURA:', b: true }]);
      parrafo([{ t: 'Lesiones corporales o muerte de una persona por ocurrencia: ' }, { t: `${mon} ${importe(d.limitePersona ?? 0)}`, b: true }], { x: L + 12 });
      parrafo([{ t: 'Lesiones corporales o muerte de más de una persona por ocurrencia: ' }, { t: `${mon} ${importe(d.limiteVarias ?? 0)}`, b: true }], { x: L + 12 });
      parrafo([{ t: 'Límite máximo de responsabilidad por año póliza: ' }, { t: `${mon} ${importe(d.limite)}`, b: true }], { x: L + 12 });
    } else {
      parrafo([{ t: 'Límite Máximo de Indemnización por evento y/o año póliza: ', b: true }, { t: `${mon} ${importe(d.limite)}` }]);
      parrafo([{ t: 'Límites Máximos de Responsabilidad por Evento:', b: true }], { antes: 4 });
      parrafo([{ t: 'Lesiones corporales o muerte de una persona por ocurrencia hasta ' }, { t: `${mon} ${importe(d.limitePersona ?? 0)}`, b: true }], { x: L + 12 });
      parrafo([{ t: 'Lesiones corporales o muerte de más de una persona por ocurrencia hasta ' }, { t: `${mon} ${importe(d.limiteVarias ?? 0)}`, b: true }], { x: L + 12 });
    }
  }

  // Con vigencia menor a un año la prima es la de ese plazo: no se rotula como anual.
  parrafo([{ t: d.meses && !d.frecuencia ? 'Prima: ' : 'Prima Anual: ', b: true }, { t: `${mon} ${importe(d.prima)}`, b: true }], { antes: 8, size: 10.5, color: C.navy });
  // Frecuencia de pago: la póliza sale por el periodo que compra el pago y la prima de ese periodo es la cuota.
  if (d.frecuencia && d.meses) {
    parrafo([{ t: 'Frecuencia de Pago: ', b: true }, { t: limpiar(d.frecuencia) }, { t: ` · Prima del periodo (${d.meses} ${d.meses === 1 ? 'mes' : 'meses'}): `, b: true }, { t: d.cuota != null ? `${mon} ${importe(d.cuota)}` : '-', b: true }], { size: 10.5, color: C.navy });
  }
  if (d.notaIgtf) {
    parrafo([{ t: 'No incluye 3 % del Impuesto a las Grandes Transacciones Financieras (IGTF), tomar en cuenta al momento de pagar la prima.' }], { size: 8.5, color: C.gris });
  }

  if (d.ramo === 'rcg' && d.deducible) parrafo([{ t: 'Deducibles: ', b: true }, { t: d.deducible }], { antes: 6 });
  if (d.ramo === 'rcp') {
    parrafo([{ t: 'Condiciones Especiales:', b: true }], { antes: 6 });
    [
      'El Asegurado se comprometerá a declarar a la Empresa de Seguros, dentro de los primeros cinco (5) días hábiles de cada mes, la nómina real de sueldos, salarios y demás remuneraciones pagadas a todo el personal durante el mes anterior.',
      'En caso que el cliente esté inscrito en el Instituto Venezolano de los Seguros Sociales, La Compañía indemnizará la diferencia entre el monto que corresponda por el Seguro Social obligatorio y el establecido en la Ley Orgánica del Trabajo vigente.',
      'En ningún caso la indemnización de La Compañía excederá el monto máximo fijado como límite de responsabilidad por trabajador y/o evento, según corresponda.',
    ].forEach((t) => parrafo([{ t: `•  ${t}` }], { x: L + 12 }));
  }
  if (d.ramo === 'rce' && limpiar(d.coasegurado)) {
    parrafo([{ t: 'Condiciones Especiales: ', b: true }, { t: `Se libera a ${d.coasegurado} en caso de ser alegada una Responsabilidad Solidaria.` }], { antes: 6 });
  }
  if (EXCLUSIONES[d.ramo]) parrafo([{ t: 'Exclusiones: ', b: true }, { t: EXCLUSIONES[d.ramo] }], { antes: 6 });
  if (d.ramo !== 'rce') parrafo([{ t: 'Ley y Jurisdicción: ', b: true }, { t: LEY }], { antes: 6 });
  parrafo([{ t: DEMAS }], { antes: 6 });

  // Fecha y firmas (no se parten entre páginas).
  espacio(92);
  y -= 12;
  page.drawText('Caracas,', { x: L, y, size: 9.5, font: regular, color: C.texto });
  const xf = L + regular.widthOfTextAtSize('Caracas, ', 9.5);
  if (vig) page.drawText(vig.fecha, { x: xf, y, size: 9.5, font: regular, color: C.texto });
  else campoVacio('fecha', xf, y, 150, 9.5);
  y -= 58;
  const firma = (x: number, rotulo: string) => {
    page.drawLine({ start: { x, y }, end: { x: x + 190, y }, thickness: 0.8, color: C.tinta });
    page.drawText(rotulo, { x: x + (190 - bold.widthOfTextAtSize(rotulo, 9)) / 2, y: y - 12, size: 9, font: bold, color: C.navy });
  };
  const xs = R - 190;
  const anchoSello = 92;
  page.drawImage(img.sello, { x: xs + (190 - anchoSello) / 2, y: y + 2, width: anchoSello, height: (anchoSello * img.sello.height) / img.sello.width });
  firma(L, 'ASEGURADO');
  firma(xs, 'POR EL ASEGURADOR');
}

/**
 * Agrega a `doc` las páginas del anexo de emisión de cada póliza (RCP + RCE: una tras otra) y, si queda algún campo sin
 * llenar, guarda sus posiciones para Nexus. Devuelve los campos pendientes.
 */
export async function agregarAnexosEmision(doc: PDFDocument, datos: DatosAnexoEmision[], a: AssetsAnexo): Promise<CampoAnexo[]> {
  if (!datos.length) return [];
  const ctx: Ctx = {
    doc,
    regular: await doc.embedFont(StandardFonts.Helvetica),
    bold: await doc.embedFont(StandardFonts.HelveticaBold),
    img: {
      logo: ocultarLogoLm() ? null : await doc.embedPng(a.logo), pie: await doc.embedPng(a.pie), marcaAgua: await doc.embedPng(a.marcaAgua), sello: await doc.embedPng(a.sello),
    },
    campos: [],
  };
  for (const d of datos) paginasAnexo(ctx, d);
  if (ctx.campos.length) {
    doc.setKeywords(['anexo-emision']); // asegura el diccionario Info
    infoDict(doc)?.set(PDFName.of(CAMPOS_ANEXO_CLAVE), PDFHexString.fromText(JSON.stringify({ v: 1, campos: ctx.campos })));
  }
  return ctx.campos;
}

const infoDict = (doc: PDFDocument): PDFDict | undefined => {
  const ref = doc.context.trailerInfo.Info;
  return ref ? doc.context.lookupMaybe(ref, PDFDict) : undefined;
};

/** Campos pendientes guardados en el PDF (vacío si ya se llenaron o el PDF no trae anexo). */
export function camposPendientes(doc: PDFDocument): CampoAnexo[] {
  const v = infoDict(doc)?.get(PDFName.of(CAMPOS_ANEXO_CLAVE));
  if (!(v instanceof PDFHexString)) return [];
  try {
    const j = JSON.parse(v.decodeText()) as { campos?: CampoAnexo[] };
    return Array.isArray(j.campos) ? j.campos : [];
  } catch {
    return [];
  }
}

/** Carga logo, pie, marca de agua y sello del anexo (los mismos de la cotización RCP/RCE). */
export async function cargarAssetsAnexo(): Promise<AssetsAnexo> {
  const urls = await Promise.all([
    import('./assets/rc-logo.png?url'),
    import('./assets/rc-pie.png?url'),
    import('./assets/rc-marca-agua.png?url'),
    import('./assets/sello-la-mundial.png?url'),
  ]);
  const bytes = await Promise.all(urls.map(async (m) => new Uint8Array(await (await fetch(m.default)).arrayBuffer())));
  return { logo: bytes[0], pie: bytes[1], marcaAgua: bytes[2], sello: bytes[3] };
}

/** Solo el Anexo de Emisión de una póliza ya emitida, para verlo o descargarlo en la pantalla final. */
export async function generarPdfAnexoEmision(d: DatosAnexoEmision, a: AssetsAnexo): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  await agregarAnexosEmision(doc, [d], a);
  doc.setTitle(`Anexo de Emisión - ${RAMOS[d.ramo]}${d.cnpoliza ? ` - Póliza ${d.cnpoliza}` : ''}`);
  doc.setAuthor('La Mundial de Seguros, C.A.');
  return doc.save();
}
