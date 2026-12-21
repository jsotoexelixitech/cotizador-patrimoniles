import type { IncomingMessage } from 'node:http';
import { defineConfig, loadEnv, type ProxyOptions } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { cabecerasFirmaRuta, CABECERA_FIRMA, CABECERA_TS, proxyNexusFirmado } from './servidor/proxyNexus';
import { correoCliente } from './servidor/correoCliente';
import { crearServicioIntermediarios } from './servidor/intermediarios';
import { clienteBusqueda } from './servidor/clienteBusqueda';
import { consultaBf } from './servidor/consultaBf';
import { rutaNestBloqueada } from './servidor/rutasNest';
import { configSso, crearResolverUsuarios, escribirCuerpoReescrito, sesionDe, sesionSso } from './servidor/sesionSso';
import { almacenParametros, archivoParametros, parametrosCompartidos } from './servidor/parametros';
import { PRODUCTOR_WEB_POR_DEFECTO } from './src/sso/actor';
import { umbralesRevision } from './src/cotizaciones/revision';

// VITE_APP_BASE permite servirlo bajo un subpath (p. ej. /cotizador-rc/) igual que los módulos RCV.
export default defineConfig(({ mode }) => {
  // Opción de prueba "Planes RCG Sis2000": /nest va a nest-api con la key del lado del servidor de Vite.
  // NEST_API_URL y NEST_API_KEY van en .env.local sin prefijo VITE_, así no entran al bundle.
  const env = loadEnv(mode, process.cwd(), '');
  const target = (env.NEST_API_URL || '').replace(/\/$/, '');
  // Producción GCIA (COTIZADOR_ENTORNO=produccion): nest-api también es 127.0.0.1, así que la URL ya no distingue QA.
  // Ahí la emisión directa desde el cotizador queda cerrada: se emite por Nexus (pago confirmado o «emitir como
  // pendiente» del canal). COTIZADOR_EMISION_DIRECTA=1 la reabre solo si se decide expresamente.
  const vars = (k: string) => process.env[k] || env[k] || '';
  const produccion = vars('COTIZADOR_ENTORNO') === 'produccion';
  const esQa = produccion
    ? vars('COTIZADOR_EMISION_DIRECTA') === '1'
    : /nexusqa|cierrelmds|localhost|127\.0\.0\.1/.test(target);
  // En el servidor la app vive bajo VITE_APP_BASE (p. ej. /cotizador-rc/): las llamadas llegan como /cotizador-rc/nest/…
  // Se quita ese prefijo para validar las rutas y antes de reenviar a nest-api / Nexus. En local el prefijo es vacío.
  const base = process.env.VITE_APP_BASE || env.VITE_APP_BASE || '/';
  const prefijo = base.replace(/\/$/, '');
  const sinBase = (url: string) => (prefijo && url.startsWith(`${prefijo}/`) ? url.slice(prefijo.length) : url);
  // COTIZADOR_PUBLICO=1 (link por túnel): la key solo sirve para cotizar/emitir Pastora; todo lo demás 404.
  const publico = (process.env.COTIZADOR_PUBLICO || env.COTIZADOR_PUBLICO) === '1';
  const rutaPastora = (url: string) =>
    /^\/nest\/api\/v1\/riesgos-generales\/(cotizacion|emision)(\?|$)/.test(url);
  // COTIZADOR_CLIENTE=1 (link al cliente): vista cliente; la key solo sirve para leer catálogos. Nunca emite ni llega a
  // mail/send: el correo de la cotización lo arma servidor/correoCliente.ts (plantilla fija, solo al tomador guardado).
  // `npm run dev:cliente` (--mode cliente) no depende de variables de la consola (set de CMD / $env de PowerShell).
  const cliente = mode === 'cliente' || (process.env.COTIZADOR_CLIENTE || env.COTIZADOR_CLIENTE) === '1';
  const rutaCliente = (req: { url?: string; method?: string }) => {
    const url = sinBase(req.url ?? '');
    return req.method === 'GET'
      && /^\/nest\/api\/v1\/(valrep\/planes\/riesgos-generales|riesgos-generales\/(coberturas|ramos))(\?|$)/.test(url);
  };
  // /nexus va a Exélixi Nexus (cotizaciones guardadas, pago en línea) con la key del lado del servidor de Vite.
  // NEXUS_API_URL y NEXUS_API_KEY van en .env.local sin prefijo VITE_. La key solo sirve para cotizaciones-rc.
  const nexus = (env.NEXUS_API_URL || '').replace(/\/$/, '');
  const esExterno = (req: { headers: { host?: string } }) => /\.trycloudflare\.com$/i.test(String(req.headers.host ?? '').split(':')[0]);
  // Vista cliente por petición: el build cliente (o el túnel) sigue siendo cliente, salvo que la petición traiga un
  // nexus_token VÁLIDO de Sys2000 (intermediario): esa sesión trabaja con la vista y las rutas técnicas.
  const esClienteReq = (req: IncomingMessage) =>
    (cliente || esExterno(req)) && sesionDe(req, sso).modo !== 'intermediario';
  const rutaNexus = (url: string) => /^\/nexus\/api\/cotizaciones-rc(\/|\?|$)/.test(url);
  // Cliente: guardar su cotización, traer una por código (sin parámetros: ni lista ni historial) y mandarla a pagar.
  // «Emitir como pendiente» (/:codigo/emitir-pendiente) queda fuera a propósito: es solo del canal; el cliente siempre paga.
  const rutaNexusCliente = (req: { url?: string; method?: string }) => {
    const url = sinBase(req.url ?? '');
    if (req.method === 'POST') return /^\/nexus\/api\/cotizaciones-rc(\/[A-Za-z0-9-]+\/checkout)?$/.test(url);
    return req.method === 'GET' && /^\/nexus\/api\/cotizaciones-rc\/[A-Za-z0-9-]+$/.test(url);
  };
  const proxyNexus: Record<string, ProxyOptions> = nexus
    ? {
        [`${prefijo}/nexus`]: {
          target: nexus,
          changeOrigin: true,
          rewrite: (p) => sinBase(p).replace(/^\/nexus/, ''),
          headers: env.NEXUS_API_KEY ? { 'x-api-key': env.NEXUS_API_KEY } : {},
          bypass: (req) => {
            if (publico || !rutaNexus(sinBase(req.url ?? ''))) return false;
            return esClienteReq(req) && !rutaNexusCliente(req) ? false : undefined;
          },
          // Nexus registra quién creó la cotización; lo decide el servidor, no el navegador.
          configure: (p) => {
            p.on('proxyReq', (proxyReq, req) => {
              const origen = esClienteReq(req) ? 'cliente' : 'admin';
              proxyReq.setHeader('x-cotizador-origen', origen);
              // Rutas del canal (listado, ?admin=1, estado, emitir-pendiente): Nexus exige la firma del servidor del
              // cotizador además de la marca de origen. Lo que mande el navegador en esas cabeceras se descarta.
              proxyReq.removeHeader(CABECERA_TS);
              proxyReq.removeHeader(CABECERA_FIRMA);
              if (origen === 'admin') {
                const firma = cabecerasFirmaRuta(env.COTIZACIONES_RC_SECRET || undefined, proxyReq.method, proxyReq.path);
                for (const [k, v] of Object.entries(firma)) proxyReq.setHeader(k, v);
              }
            });
          },
          // POST /api/cotizaciones-rc (crear) no llega aquí: lo atiende servidor/proxyNexus.ts (prima recalculada + firma).
        },
      }
    : {};
  // SSO de Nexus (botón de Sys2000 → sso-delegate target cotizador-rc → ?nexus_token=): TENANT_TOKEN_SECRET (el de
  // nexus-api) valida el token en este servidor; de él salen productor y usuario. Sin token = landing web (80080).
  const sso = configSso(
    { TENANT_TOKEN_SECRET: vars('TENANT_TOKEN_SECRET'), COTIZADOR_SSO_SUBMODULO_ID: vars('COTIZADOR_SSO_SUBMODULO_ID'), COTIZADOR_SSO_HORAS: vars('COTIZADOR_SSO_HORAS'),
      COTIZADOR_TECNICA_LOGINS: vars('COTIZADOR_TECNICA_LOGINS'), COTIZADOR_TECNICA_ROLES: vars('COTIZADOR_TECNICA_ROLES'), COTIZADOR_TECNICA_USUARIOS: vars('COTIZADOR_TECNICA_USUARIOS') },
    Number(env.VITE_RCG_PLANES_CPRODUCTOR) || PRODUCTOR_WEB_POR_DEFECTO,
    // Login y nombre por cusuario (nest-api, scope sis2000:usuarios:read); si la key no lo tiene, queda el número.
    crearResolverUsuarios({ url: target, apiKey: env.NEST_API_KEY }),
    // Intermediarios (scope intermediarios:read): búsqueda del técnico y validación de `productor_elegido`.
    crearServicioIntermediarios({ url: target, apiKey: env.NEST_API_KEY }),
  );
  // Parámetros de tarifa (pantalla «Parámetros»): un solo juego para todos, en un archivo de este servidor.
  const tarifa = almacenParametros(archivoParametros(vars('COTIZADOR_PARAMETROS_ARCHIVO')));
  const proxyNest: Record<string, ProxyOptions> | undefined = target
    ? {
        [`${prefijo}/nest`]: {
          target,
          changeOrigin: true,
          rewrite: (p) => sinBase(p).replace(/^\/nest/, ''),
          headers: env.NEST_API_KEY ? { apikey: env.NEST_API_KEY } : {},
          // Emitir solo contra QA/dev: con cualquier otro destino la ruta de emisión responde 404.
          bypass: (req) => {
            const url = sinBase(req.url ?? '');
            // Datos personales de terceros (/api/v1/client/*): jamás por el proxy genérico; solo por /clientes/buscar con sesión validada.
            if (rutaNestBloqueada(url)) return false;
            if (publico && !rutaPastora(url)) return false;
            // Mismo puerto para admin y cliente: lo que entra por el túnel se trata como cliente (salvo sesión Sys2000).
            if (esClienteReq(req) && !rutaCliente(req)) return false;
            return !esQa && /\/patrimonial\/emit|\/riesgos-generales\/emision/.test(url) ? false : undefined;
          },
          // Emisión: el plugin sesionSso ya leyó el cuerpo y le puso el productor/usuario de la sesión; se manda ese.
          configure: (p) => { p.on('proxyReq', (proxyReq, req) => escribirCuerpoReescrito(proxyReq, req)); },
        },
      }
    : undefined;
  const proxy: Record<string, ProxyOptions> | undefined = proxyNest || nexus ? { ...(proxyNest ?? {}), ...proxyNexus } : undefined;

  return {
    base,
    // Link público: la app abre solo el formulario de Pastora (ModuleShell / wizardStore).
    define: {
      'import.meta.env.VITE_SOLO_PASTORA': JSON.stringify(publico ? '1' : ''),
      'import.meta.env.VITE_MODO_CLIENTE': JSON.stringify(cliente ? '1' : ''),
    },
    plugins: [
      react(),
      tailwindcss(),
      sesionSso({ cfg: sso, sinBase, habilitado: !publico }),
      parametrosCompartidos({ almacen: tarifa, sso, sinBase, esCliente: (req) => esClienteReq(req), exigirSesionTecnica: produccion, habilitado: !publico }),
      // Autocompletar por RIF/cédula (R-102267): solo con sesión válida de Sys2000; consulta nest-api con la key del servidor.
      ...(target
        ? [clienteBusqueda({ nest: target, nestApiKey: env.NEST_API_KEY, sso, habilitado: !publico, sinBase })]
        : []),
      // Beneficiario final de la empresa J (consulta de solo lectura a nest-api; la key necesita el permiso de consulta).
      ...(target
        ? [consultaBf({ nest: target, nestApiKey: env.NEST_API_KEY, sso, habilitado: !publico, sinBase })]
        : []),
      // Vista cliente: el correo de la cotización sale solo de aquí (plantilla fija, al tomador guardado, con límite).
      ...(target && nexus
        ? [correoCliente({ nest: target, nestApiKey: env.NEST_API_KEY, nexus, nexusApiKey: env.NEXUS_API_KEY, habilitado: !publico, sinBase, esCliente: (req) => esClienteReq(req) })]
        : []),
      ...(nexus
        ? [proxyNexusFirmado({
            nexus, apiKey: env.NEXUS_API_KEY, secreto: env.COTIZACIONES_RC_SECRET || undefined, exigirFirma: produccion,
            habilitado: !publico, sinBase, esCliente: (req) => esClienteReq(req),
            // El productor exigido en los bodies de emisión es el de la sesión (token o web): lo pone proxyNexus.
            verificacion: { cproductor: sso.productorWeb }, sso, parametros: tarifa.leer,
            // Revisión técnica: en producción solo con sesión de Sys2000 del área Técnica; tope de suma (COTIZADOR_SUMA_MAXIMA).
            exigirSesionTecnica: produccion, nest: target, nestApiKey: env.NEST_API_KEY,
            umbrales: umbralesRevision({ COTIZADOR_REVISION_DESDE: vars('COTIZADOR_REVISION_DESDE'), COTIZADOR_SUMA_MAXIMA: vars('COTIZADOR_SUMA_MAXIMA') }),
          })]
        : []),
    ],
    // Producción: un build por vista (cliente en dist/, admin en dist-admin/); preview sirve el de COTIZADOR_OUTDIR.
    build: { outDir: process.env.COTIZADOR_OUTDIR || 'dist' },
    server: { host: true, port: 5180, proxy, allowedHosts: ['.trycloudflare.com'] },
    // Servidor (121): `vite preview` detrás de Apache en /cotizador-rc/, con el mismo proxy que deja las keys en el servidor.
    // COTIZADOR_HOST=127.0.0.1 en producción: solo Apache (o un túnel SSH) llega al puerto.
    preview: { host: process.env.COTIZADOR_HOST || true, port: Number(process.env.PORT) || 5185, strictPort: true, proxy, allowedHosts: ['.trycloudflare.com', '.exelixitech.com'] },
  };
});
