// Rutas de nest-api que el proxy genérico /nest NUNCA reenvía, para nadie (vista cliente, intermediario ni admin local).
// La key del cotizador viaja del lado del servidor; todo lo que el proxy deja pasar queda al alcance de quien llegue a /nest.
// /api/v1/client/* (scope client:read) devuelve datos personales de terceros (clientes, teléfonos, direcciones, correos,
// pólizas por placa o cédula, contactos de titulares): el cotizador solo lo usa por su ruta propia con sesión validada
// (servidor/clienteBusqueda.ts). El front no llama ninguna de estas rutas por /nest.

/**
 * Ruta tal como la vería nest-api: decodificada, sin «//» repetidos ni segmentos «.» / «..». Si no se puede decodificar
 * (secuencias % malformadas) devuelve null y la ruta se trata como bloqueada.
 */
export function normalizarRutaNest(url: string): string | null {
  let ruta = String(url ?? '').split('?')[0].split('#')[0];
  try {
    // Dos pasadas por si viene doblemente codificada (%252F).
    ruta = decodeURIComponent(decodeURIComponent(ruta));
  } catch {
    return null;
  }
  ruta = ruta.replace(/\\/g, '/');
  const partes: string[] = [];
  for (const p of ruta.split('/')) {
    if (p === '' || p === '.') continue;
    if (p === '..') { partes.pop(); continue; }
    partes.push(p.toLowerCase());
  }
  return `/${partes.join('/')}`;
}

const BLOQUEADAS = [/(^|\/)api\/v1\/client(\/|$)/, /(^|\/)api\/v1\/beneficiario-final(\/|$)/];

/** ¿El proxy /nest debe rechazar (404) esta ruta? `url` es la ruta ya sin el prefijo de la app (/nest/api/v1/...). */
export function rutaNestBloqueada(url: string): boolean {
  const n = normalizarRutaNest(url);
  return n === null || BLOQUEADAS.some((re) => re.test(n));
}
