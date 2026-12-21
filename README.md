# Cotizador RC — La Mundial de Seguros

Cotizador libre (sin login) de Responsabilidad Civil General (RCG) y Patronal / Empresarial (RCP / RCE).
Reemplaza los dos cotizadores de Google Apps Script con las mismas fórmulas.

```bash
npm install
npm run dev      # http://localhost:5180
npm test         # pruebas del motor de tarifas
npm run build    # dist/ ; VITE_APP_BASE=/cotizador-rc/ para servirlo bajo subpath
```

## Estructura

- `src/tarifas/` — motor puro (sin React), pensado para moverlo luego a nest-api.
  - `rcg.ts` — portado del `.gs` RCG (`TRES-ALTERNATIVAS-USD-EUR-SIEMPRE-10-15-PRUEBA-6`).
  - `rcp-rce.ts` + `data/` — tabla `TARIFF` (11 clases, 344 actividades RCE) y `EQUIVALENCE` del cotizador RCP/RCE.
- `src/components/` + `src/features/` — UI sobre la plantilla homologada RCV (`exelixi-modulos/plantilla-modulo-react`): aurora, stepper píldora, SectionCard, Poppins y paleta La Mundial. Flujo: Producto → Tomador → Riesgo → Cotización → Emisión.

## Reglas RCG

- Límite inicial 5.000 – 1.000.000. Opciones I/II/III = ×1/×2/×3 con tope 1.000.000 (se descarta la que no supere a la anterior).
- Prima = máx(límite × tasa / 100, mínimo). Mínimo USD/EUR = 70 × (suma de la opción / límite inicial); Bs = 35 % de la suma.
- Tasa dentro del rango de la clase. Índoles de industria exigen «Toda clase de Industrias».
- Actividades restringidas (petróleo, minería, astilleros…): no bloquean (acuerdo del 30-oct-2026). Aviso «Actividad sujeta a
  evaluación de la mesa técnica» y el resumen y el PDF dicen «Sujeto a aprobación de la mesa técnica». Aplica también a los
  planes Sis2000 y al combo (por la descripción de la actividad).
- Sublímite 30 % con tope en Agua (300.000), Contaminación (100.000), Avisos (30.000) y Defensa Penal (20.000).

## Combo de coberturas

- Todas las coberturas con tarifa vigente de un ramo: `GET /nest/api/v1/riesgos-generales/coberturas?cramo=N` (ruta propia
  del cotizador en nest-api; si responde 404, el ambiente aún no la tiene). Motor puro en `src/tarifas/combo.ts`.
- Obligatorias siempre incluidas; adicionales a elección. Cada una con su suma dentro de mín./máx. (0 = sin tope) y ninguna
  adicional por encima de la básica ('1'). Prima = suma × tasa / 100, o la prima fija si no hay tasa; total = suma de primas.
- Coberturas sin tarifa en Sis2000 (a propósito: «Tarifa la aplica Técnico»): con la vista técnica se eligen y se escribe su
  tasa % o su prima; el combo se emite entonces con prima informada (nest-api `modo: cotizador`). Sin vista técnica no se emiten.

## Emisión con la prima del cotizador (RCG, RCP, RCE)

- Solo QA y con `VITE_RC_EMITIR=1` en `.env.local`. POST `riesgos-generales/emision` en `modo: cotizador`: nest-api valida y no
  recalcula (requiere `RIESGOS_GENERALES_EMISION_COTIZADOR=true` y la key con `emissions:riesgos-generales-prima`).
- Coberturas: `src/tarifas/data/mapeo-sis2000.ts` (concepto → ccober por moneda; las dudosas marcadas). Toda la prima va en la
  básica, salvo las adicionales por empleado de RCP/RCE; los sublímites van con prima 0. Motor en `src/tarifas/emision-rc.ts`.
- Plan contenedor: un plan vigente del ramo (RCG sugiere PLANI / PLANII / PLAN3 según la opción).

## Vista técnica

Interruptor en **Parámetros** (apagado por defecto, se guarda en el navegador). Apagado, el cliente solo ve la prima total:
se ocultan la tasa y la prima de cada cobertura en pantalla, en el resumen (también el desglose RCP/RCE que se imprime) y en el PDF.

## Reglas RCP / RCE

- USD/EUR: prima básica = nómina × tasa / 100, ajuste ±10 % relativo, adicionales por empleado; mínimo 70.
  Límites RCP: individual = mín(nómina × 20/25/30 %, 35k/40k/45k); colectivo = mín(individual × 10, 275k/300k/325k).
  Si las tres opciones dan la misma prima se diferencian ×1 / ×1,10 / ×1,15.
- Bs (tasa BCV): RCP = 35 % del límite por evento/año; RCE = 60 % de la prima patronal.
- Salario anual mínimo por empleado (USD/EUR): 1.800.

## Pendiente

- Emisión: RCG = ramo 28 / producto 89 en Sis2000 (planes PLANI, PLANII, PLAN3, IGEMA). Falta habilitar los planes del producto y el endpoint de emisión patrimonial.
- Confirmar con La Mundial el mínimo en Bs (35 % de la suma) y el producto/ramo de RCP y RCE en Sis2000.
- PDF oficial con membrete (hoy: imprimir / guardar PDF desde el navegador), correlativo y envío por correo.

## Parámetros configurables

Botón **Parámetros** (cabecera): rangos de tasa por clase, índoles, límites, multiplicadores de opciones, primas mínimas,
sublímites, coberturas, condiciones, deducible y actividades restringidas (RCG); prima mínima, salario mínimo, opciones
I/II/III, reglas en Bs, 11 clases y 344 actividades con sus equivalencias (RCP/RCE).

- Son los mismos para todos: los guarda el área Técnica con **Guardar para todos** en el servidor del cotizador (`servidor/parametros.ts`,
  `GET`/`POST /config/parametros`) y con ellos cotizan la pantalla y la validación de la prima en el servidor.
- Archivo: `~/datos-cotizador-rc/parametros.json` (o `COTIZADOR_PARAMETROS_ARCHIVO`), fuera del repo; cada guardado deja copia en `historial/`.
  Para volver a una versión anterior se importa esa copia desde la pantalla y se guarda.
- Los cambios sin guardar quedan solo en el navegador de quien los edita (`localStorage`, clave `cotizador-rc.parametros`) y no afectan ninguna cotización.
- "Restaurar oficiales" propone la tarifa del código (`PARAMETROS_RCG` / `PARAMETROS_RC`); también hay que guardarla.

## PDF de cotización RCG

`src/pdf/cotizacionRcgPdf.ts` (pdf-lib): 2 páginas de cotización + 3 de la Solicitud de Seguro RCG con los datos,
las coberturas marcadas y el intermediario, igual que el documento de La Mundial. Logo, sello y plantilla de la
solicitud en `src/pdf/assets/` (extraídos del cotizador Apps Script). El N.º es provisional hasta tener el correlativo
oficial desde el backend.

## Cotizaciones guardadas, pago en línea y descuentos

- Al llegar al resumen, RCG y RCP/RCE se guardan en Exélixi Nexus (`/api/cotizaciones-rc`, proxy `/nexus`) y reciben un código oficial (`RCG-2026-000123-7KQ4`). Si Nexus falla, se sigue con el número provisional y se avisa.
- Variables en `.env.local` (sin prefijo `VITE_`, se quedan en el servidor de Vite): `NEXUS_API_URL` y `NEXUS_API_KEY`. Opcional: `VITE_RCG_PLAN_CONTENEDOR` (plan del ramo 28 para emitir el RCG pagado en línea).
- Admin: botón **Cotizaciones** (buscar por código, tomador, fecha y estado; historial completo, incluidas las vencidas; ver, mandar a pagar y reabrir).
- Cliente: portada con «Nueva cotización» y «Ya tengo un código de cotización». Con el código trae la cotización (15 días), elige la opción I, II o III y paga en el módulo de Pagos; con el pago confirmado Nexus emite la póliza y cobra el recibo. El navegador del cliente nunca emite: por el link del cliente el proxy solo deja guardar, traer por código y mandar a pagar.
- Pago en línea: RCG, RCP y RCE en USD o Bs., con RIF y dirección, sin mesa técnica. El cliente trae la cotización por código, elige opción y paga; Nexus emite como pagada, cobra el recibo y envía el correo con la póliza y el recibo.
  - RCP (ramo 27) y RCE (ramo 37): cada opción guarda el body de emisión de cada póliza. Con «Ambas» son **dos pólizas con un solo pago** por la suma de las dos primas: Nexus emite las dos, cobra los dos recibos (reparte el pago en proporción a la prima) y manda un único correo con todo.
  - Plan contenedor por ramo: `VITE_RCP_PLAN_CONTENEDOR` / `VITE_RCE_PLAN_CONTENEDOR` o el único plan vigente del ramo. Si el ramo no tiene plan vigente en Sis2000 (13-nov-2026: los ramos 27 y 37 no tienen ninguno en QA), la cotización se guarda pero no se paga en línea y la vista del canal dice por qué.
  - Fuera del pago en línea: **EUR** (nest-api solo tiene tasa BCV del dólar: `GET moneda/tasa-bcv`), cotizaciones con descuento o tasa fuera de rango (sujetas al área técnica) y coberturas sin equivalente en Sis2000 en esa moneda (p. ej. hernia en USD; en Bs. faltan varias de RCP). RCP/RCE no llevan PDF de condicionado y anexos.
- Parámetros → **Configurar descuentos**: tramos «desde suma asegurada → % de descuento sobre la tasa básica» (RCG: suma de cada opción; RCP/RCE en USD/EUR: límite por evento). Sin tramos no cambia nada; el descuento solo se ve en vista técnica y se guarda con la cotización.

## Datos del asegurado y autocompletar por RIF/cédula (iTop R-102267)

- El paso del tomador pide teléfono y «Dirección del asegurado»; con «el asegurado es distinto del tomador», también los de ese asegurado. Son **obligatorios para pagar y emitir** (legitimación de capitales) en todos los productos; para solo cotizar son opcionales (con aviso), salvo en la vista cliente y en planes, donde se piden ya en el paso. Se validan en `faltantesEmisionRc` / `faltantesEmisionCombo` (pasando `contacto`), en el servidor (`servidor/proxyNexus.ts` rechaza con 400 el checkout / emitir-pendiente de una cotización abierta sin ellos) y en pantalla. Una cotización guardada sin ellos los pide al pagar o emitir (`ContactoFaltanteBloque`) y guarda una cotización nueva ya completa (`completarContactoDatos`); las ya pagadas se emiten con el body que tiene Nexus.
- En la emisión (RCG, RCP/RCE, combo y planes) `direccion` de cada persona es la suya y `direccion_riesgo` la ubicación del riesgo. Los armadores de body conservan el respaldo (dirección vacía → ubicación del riesgo; teléfono del asegurado vacío → el del tomador) solo para que una cotización ya pagada pueda emitirse. nest-api recorta la dirección de cada persona a 60 caracteres.
- Con contrato adjudicado (antes «fianza» en pantalla) todas las coberturas del RCG van al 100 % del límite (`sublimite()` en `src/tarifas/rcg.ts`); los sublímites de Parámetros aplican solo sin contrato. La prima no cambia.
- Autocompletar: `GET {base}/clientes/buscar?tipo=V&documento=…` (`servidor/clienteBusqueda.ts`) trae nombre, apellido, teléfono, dirección y correo del cliente registrado en Sis2000 (nest-api `GET /api/v1/client/search/:cci_rif`). Solo con un `nexus_token` válido (SSO de Sys2000) validado en este servidor; sin sesión, 403 y no se consulta nada. La key de nest-api necesita la ruta `GET /api/v1/client/search/:param`. El proxy `/nest` bloquea `/api/v1/client/*` y `/api/v1/beneficiario-final/*` para todos (`servidor/rutasNest.ts`).

## Producción GCIA (patrimoniales.exelixitech.com)

- Carpeta `~/exelixi/cotizador-rc`, rama `main`. Una vez: `node scripts/crear-env-prod.mjs` (crea la key de nest-api con
  `NEST_ADMIN_TOKEN`, toma la de Nexus y el secreto de firma de `nexus-api/.env`; no muestra ninguna key).
- Desplegar: `bash scripts/deploy-prod.sh` (`CON_ADMIN=1` para la vista admin). Guarda de hostname, `git pull --ff-only`,
  build con base `/`, PM2 y healthcheck.
- Vista cliente pública: PM2 `cotizador-patrimoniales`, `127.0.0.1:5195`, `COTIZADOR_CLIENTE=1`. Vista admin (opcional):
  `cotizador-patrimoniales-admin`, `127.0.0.1:5185`, sin Apache (túnel SSH o publicación restringida por infra).
- `COTIZADOR_ENTORNO=produccion`: la emisión directa desde el cotizador queda cerrada (se emite por Nexus) y la firma
  hacia Nexus es obligatoria.
- Guardar cotización (`POST /nexus/api/cotizaciones-rc`) pasa por `servidor/proxyNexus.ts`: en la vista cliente recalcula
  la prima con la tarifa oficial (`src/cotizaciones/verificarPrima.ts`) y responde 400 si no coincide; siempre firma el
  body con `x-cotizador-firma` = HMAC-SHA256 hex (`COTIZACIONES_RC_SECRET`).

## Solicitud de seguro para firmar (casada con la emisión)

- Formatos aprobados por La Mundial en `src/solicitudes/plantillas/`: RCG ramo 28, RCP ramo 27, RCE ramo 37 (Word con
  campos de formulario protegidos). Al quedar emitida la póliza se llena el del ramo con los datos de la emisión; coberturas
  y límites dicen «Según cotización N° …» (o «Según plan …»); firmas, huellas y documentos de identidad quedan vacíos.
- Dónde: «Póliza emitida» de la cotización guardada (admin y cliente, flujo pagado o emitida por el canal) y emisión directa
  de la vista admin. Botón «Descargar solicitud para firmar» (PDF) y «Word» (.docx, mismo formato). RCP + RCE: una por
  póliza. «Enviar póliza por correo» la adjunta en PDF. No aparece en la cotización.
- `docx.ts` llena el .docx tocando solo los resultados de los campos; `solicitudes.ts` ubica cada campo por su rótulo;
  `pdf.ts` escribe los mismos datos sobre el PDF en blanco que exportó Word, en la posición que midió Word.
- Si La Mundial cambia un formato: reemplazar el .docx y correr en Windows con Word
  `powershell -ExecutionPolicy Bypass -File scripts\solicitudes\preparar-plantillas.ps1` (regenera el PDF en blanco y la
  posición de cada campo; las casillas se ajustan al cuadrado del PDF con `scripts/solicitudes/ajustar-casillas.mjs`).
- En el PDF, los campos dentro de texto corrido (los «Yo, ____» de la Declaración de fe) quedan para escribir a mano: el PDF
  no puede correr el texto. En el Word van llenos.
