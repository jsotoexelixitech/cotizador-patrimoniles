import { useEffect, useRef, useState } from 'react';
import { prefiereMenosMovimiento } from './useReducedMotion';

const NUM = /\d{1,3}(?:\.\d{3})+(?:,\d+)?|\d+(?:,\d+)?/;

function leer(texto: string) {
  const m = NUM.exec(texto);
  if (!m) return null;
  const crudo = m[0];
  const decimales = crudo.includes(',') ? crudo.length - crudo.indexOf(',') - 1 : 0;
  const valor = Number(crudo.replace(/\./g, '').replace(',', '.'));
  if (!Number.isFinite(valor)) return null;
  return { pre: texto.slice(0, m.index), post: texto.slice(m.index + crudo.length), valor, decimales };
}

/**
 * Muestra `texto` (ya formateado, p. ej. «USD 1.234,50») y, cuando el número cambia, lo anima suavemente
 * desde el valor anterior. El texto final es SIEMPRE el original, sin alterar valor ni formato.
 */
export function CifraAnimada({ texto, duracion = 700 }: { texto: string; duracion?: number }) {
  const [visible, setVisible] = useState(texto);
  const previo = useRef<number>(0);
  const raf = useRef<number>(0);

  useEffect(() => {
    const t = leer(texto);
    if (!t || prefiereMenosMovimiento()) {
      setVisible(texto);
      if (t) previo.current = t.valor;
      return;
    }
    const desde = previo.current;
    const hasta = t.valor;
    if (desde === hasta) { setVisible(texto); return; }
    const ini = performance.now();
    const paso = (ahora: number) => {
      const p = Math.min(1, (ahora - ini) / duracion);
      if (p >= 1) { setVisible(texto); previo.current = hasta; return; }
      const e = 1 - Math.pow(1 - p, 3);
      const n = desde + (hasta - desde) * e;
      setVisible(t.pre + n.toLocaleString('es-VE', { minimumFractionDigits: t.decimales, maximumFractionDigits: t.decimales }) + t.post);
      raf.current = requestAnimationFrame(paso);
    };
    raf.current = requestAnimationFrame(paso);
    return () => { cancelAnimationFrame(raf.current); previo.current = hasta; };
  }, [texto, duracion]);

  // El lector de pantalla recibe siempre el valor final.
  return <span aria-label={texto}><span aria-hidden="true">{visible}</span></span>;
}
