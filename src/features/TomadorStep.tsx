import { useEffect, useRef, useState } from 'react';
import { FileCheck2, FileX2, Scale } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { Field, Input, Select, Textarea } from '../components/ui/FormField';
import { Casilla } from '../components/ui/Casilla';
import { OTRO_ASEGURADO_VACIO, erroresAsegurado, otroAseguradoDe, type OtroAsegurado } from '../cotizaciones/asegurado';
import { ERROR_DIRECCION_LARGA, ERROR_TELEFONO, MAX_DIRECCION_CLIENTE, MAX_DIRECCION_PERSONA, contadorDireccion, direccionDemasiadoLarga, telefonoValido } from '../cotizaciones/contacto';
import { useAutocompletarCliente } from './useAutocompletarCliente';
import { useConsultaBf } from './useConsultaBf';
import { BeneficiarioFinalBloque } from './BeneficiarioFinalBloque';
import { estadoBf } from '../cotizaciones/beneficiarioFinal';
import { IdentityInput } from '../components/ui/IdentityInput';
import { Eleccion, Elecciones, entra } from '../components/ui/Eleccion';
import { StepActions } from '../components/ui/StepActions';
import { CORREO_RE, SUCURSALES } from '../tarifas/comun';
import { VIGENCIAS_CONTRATO } from '../tarifas/rcp-rce';
import { useCotizacionStore, type CotizacionState } from '../store/cotizacionStore';
import { toast } from '../store/toastStore';
import { MODO_CLIENTE } from '../config/modoCliente';
import { esJuridico } from '../solicitudes/representante';
import { avanzarTrasElegir, irAPantalla, useFlujo } from '../flujo/useFlujo';
import type { IdPantalla } from '../flujo/pantallas';

type Errores = Partial<Record<string, string>>;

/** Vista cliente (paga en línea) y planes (emite): teléfono y dirección se piden ya en este paso. */
const contactoObligatorio = (s: CotizacionState): boolean => MODO_CLIENTE || s.producto === 'planes';

/** Mismas reglas que los motores (rcg.ts / rcp-rce.ts) para los datos de este paso. */
function validar(s: CotizacionState): Errores {
  const { comun: c, contrato: k, producto } = s;
  // Los planes Sis2000 y el combo siguen las reglas del RCG; el combo pide el RIF y la unidad recién al emitir (EmisionStep).
  const rcg = producto !== 'rc';
  const e: Errores = {};
  if (!c.asegurado.trim()) e.asegurado = 'Indica el tomador / asegurado.';
  if (!rcg && !c.documento.trim()) e.documento = 'Indica el RIF o documento del tomador.';
  if (rcg && !CORREO_RE.test(c.correo.trim())) e.correo = 'El correo del tomador es obligatorio y debe ser válido.';
  if (!rcg && c.correo && !CORREO_RE.test(c.correo.trim())) e.correo = 'Introduce un correo electrónico válido.';
  if (!rcg && !c.ubicacion.trim()) e.ubicacion = 'Indica la ubicación del riesgo.';
  // Vista cliente, RCG: el cliente paga y emite en línea, así que el RIF y la dirección (los exige Sis2000) se piden ya.
  if (MODO_CLIENTE && producto === 'rcg') {
    const digitos = c.documento.replace(/\D/g, '');
    if (!digitos || digitos.length > 9) e.documento = 'Indica el RIF o la cédula (hasta 9 dígitos).';
    if (!c.ubicacion.trim()) e.ubicacion = 'Indica la ubicación del riesgo.';
  }
  // Vista cliente: «¿Quién elabora la cotización?» no se muestra; el PDF lleva EMISOR_CLIENTE.
  if (!MODO_CLIENTE) {
    if (!SUCURSALES.includes(c.sucursal)) e.sucursal = 'Selecciona la sucursal.';
    if (!c.emisor.trim()) e.emisor = 'Indica quién elabora la cotización.';
    if (!rcg && !CORREO_RE.test(c.correoEmisor.trim())) e.correoEmisor = 'Introduce el correo de quien cotiza.';
    if (rcg && c.correoEmisor && !CORREO_RE.test(c.correoEmisor.trim())) e.correoEmisor = 'Correo con formato inválido.';
  }
  // Emitir en Sis2000 exige identificación (RIF/cédula hasta 9 dígitos), teléfono y dirección.
  if (producto === 'planes') {
    const digitos = c.documento.replace(/\D/g, '');
    if (!digitos || digitos.length > 9) e.documento = 'Indica el RIF o la cédula (hasta 9 dígitos).';
    if (esPersonaNatural(c.tipoDoc) && !c.apellido.trim()) e.apellido = 'Indica el apellido.';
    if (!c.ubicacion.trim()) e.ubicacion = 'Indica la dirección del riesgo.';
  }
  // Teléfono y dirección del tomador (legitimación de capitales): obligatorios donde esta pantalla ya prepara el pago o la
  // emisión (vista cliente y planes); en el resto son opcionales al cotizar y se exigen antes de pagar o emitir.
  if (contactoObligatorio(s)) {
    if (!telefonoValido(c.telefono)) e.telefono = ERROR_TELEFONO;
    if (!(c.direccion ?? '').trim()) e.direccion = 'Indica la dirección del asegurado.';
  } else if (c.telefono.trim() && !telefonoValido(c.telefono)) e.telefono = ERROR_TELEFONO;
  if (direccionDemasiadoLarga(c.direccion)) e.direccion = ERROR_DIRECCION_LARGA;
  // Asegurado distinto del tomador (iTop R-101155): mismas reglas de documento que el tomador.
  Object.assign(e, erroresAsegurado(c, c, contactoObligatorio(s)));
  if (k.esContrato) {
    if (!k.numero.trim()) e.numero = 'Indica el número de contrato.';
    if (!k.objeto.trim()) e.objeto = 'Indica el objeto de la obra.';
    if (rcg && !k.coasegurado.trim()) e.coasegurado = 'Introduce el nombre del coasegurado.';
  }
  return e;
}

export const esPersonaNatural = (tipoDoc: string) => tipoDoc === 'V' || tipoDoc === 'E' || tipoDoc === 'P';

/** Qué campos (claves de `validar`) pide cada pantalla del paso: la regla es la misma, solo se reparte. */
const CAMPOS: Partial<Record<IdPantalla, string[]>> = {
  identidad: ['asegurado', 'apellido', 'documento', 'asegNombre', 'asegApellido', 'asegDocumento', 'asegTelefono', 'asegDireccion'],
  contacto: ['correo', 'telefono', 'direccion', 'ubicacion'],
  elabora: ['sucursal', 'emisor', 'correoEmisor'],
  fianza: ['numero', 'coasegurado', 'objeto'],
};
const ORDEN: IdPantalla[] = ['identidad', 'contacto', 'elabora', 'fianza'];

const aparece = { initial: { opacity: 0, height: 0 }, animate: { opacity: 1, height: 'auto' }, exit: { opacity: 0, height: 0 }, transition: { duration: 0.3 } } as const;

/** Paso «Tomador» en cuatro pantallas: identidad, contacto, quién elabora (solo vista técnica) y contrato adjudicado. */
export function TomadorStep({ pantalla }: { pantalla: IdPantalla }) {
  const s = useCotizacionStore();
  const { comun: c, contrato: k, setComun, setContrato } = s;
  const { pantallas } = useFlujo();
  const rcg = s.producto !== 'rc';
  const planes = s.producto === 'planes';
  const obligatorio = contactoObligatorio(s);
  const aviso = obligatorio ? undefined : 'Opcional para cotizar; se pedirá antes de pagar o emitir.';
  const [intento, setIntento] = useState(false);
  const errores = intento ? validar(s) : {};
  // Solo visual: un campo con valor y sin error (mismas reglas de validar) muestra un check junto a su etiqueta.
  const reglas = validar(s);
  const ok = (campo: string, valor: string) => valor.trim() !== '' && !reglas[campo];
  const otro = otroAseguradoDe(c);
  const setOtro = (v: Partial<OtroAsegurado>) => setComun({ otroAsegurado: { ...otro, ...v } });
  // Con la sesión de Sys2000: trae los datos del cliente ya registrado al escribir su RIF o cédula (solo llena lo vacío).
  useAutocompletarCliente('tomador', c.tipoDoc, c.documento, pantalla === 'identidad');
  useAutocompletarCliente('asegurado', otro.tipoDoc, otro.documento, pantalla === 'identidad' && otro.activo);

  /**
   * Valida los campos de esta pantalla. La última del paso (fianza) repasa además todo el paso, como antes: si algo
   * de una pantalla anterior quedó sin llenar, lleva a ella.
   */
  // Beneficiario final del tomador J (API Beneficiario Final): se consulta si la empresa ya lo tiene y, si no, se pide aquí.
  // Opcional para cotizar; obligatorio donde el contacto ya lo es (vista cliente y planes). Antes de pagar lo exige la cotización guardada.
  const bfC = useConsultaBf(c.tipoDoc, c.documento, pantalla === 'contacto');
  // Otro documento = otra empresa: el beneficiario final y la respuesta «¿sigue siendo el mismo?» ya no valen.
  const docBf = useRef(`${c.tipoDoc}${c.documento.replace(/\D/g, '')}`);
  useEffect(() => {
    const ahora = `${c.tipoDoc}${c.documento.replace(/\D/g, '')}`;
    if (docBf.current === ahora) return;
    docBf.current = ahora;
    if (c.beneficiarioFinal || c.bfDecision) setComun({ beneficiarioFinal: null, bfDecision: '' });
  }, [c.tipoDoc, c.documento]); // eslint-disable-line react-hooks/exhaustive-deps
  const bfEstado = estadoBf({ tipoDoc: c.tipoDoc, documento: c.documento, bf: c.beneficiarioFinal, decision: c.bfDecision, consulta: bfC.consulta });
  const continuar = (): boolean => {
    setIntento(true);
    if (pantalla === 'contacto' && obligatorio && bfC.aplica) {
      if (bfC.consultando) { toast.error('Un momento', 'Estamos consultando el beneficiario final de la empresa.'); return false; }
      if (bfEstado.faltan.length) { toast.error('Beneficiario final', bfEstado.faltan[0]); return false; }
    }
    const e = validar(useCotizacionStore.getState());
    const propio = (CAMPOS[pantalla] ?? []).find((campo) => e[campo]);
    if (propio) { toast.error('Revisa los datos', e[propio]); return false; }
    if (pantalla === 'fianza' && Object.keys(e).length) {
      const campo = Object.keys(e)[0];
      toast.error('Revisa los datos', e[campo]);
      const donde = ORDEN.find((p) => CAMPOS[p]?.includes(campo));
      const i = pantallas.findIndex((p) => p.id === donde);
      if (i >= 0) irAPantalla(i);
      return false;
    }
    return true;
  };

  return (
    <div className="gf-bloques">
      {pantalla === 'identidad' && (
        <>
          <div className="gf-campos" {...entra(0)}>
            <Field label="Nombre o razón social" error={errores.asegurado} ok={ok('asegurado', c.asegurado)} full>
              <Input value={c.asegurado} maxLength={180} onChange={(e) => setComun({ asegurado: e.target.value })} placeholder="Ej. Inversiones Caracas, C.A." autoComplete="organization" />
            </Field>
            {planes && esPersonaNatural(c.tipoDoc) && (
              <Field label="Apellido" error={errores.apellido} full>
                <Input value={c.apellido} maxLength={120} onChange={(e) => setComun({ apellido: e.target.value })} />
              </Field>
            )}
            <Field label={rcg && !planes && !MODO_CLIENTE ? 'RIF (opcional)' : 'RIF'} error={errores.documento} ok={ok('documento', c.documento)} full
              tip="Máximo 9 dígitos: 8 + el dígito verificador (ej. J-12345678-9 → 123456789). Obligatorio para emitir.">
              <IdentityInput
                tipoDoc={c.tipoDoc}
                identificacion={c.documento}
                onTipoDocChange={(v) => setComun({ tipoDoc: v })}
                // Sis2000 guarda el RIF/cédula en 9 dígitos: no se deja escribir más.
                onIdentificacionChange={(v) => setComun({ documento: v.replace(/\D/g, '').slice(0, 9) })}
                placeholder="Ej. 123456789"
              />
            </Field>
          </div>
          <div {...entra(1)}>
            <Casilla checked={otro.activo}
              // Al desmarcar se borran los datos: el tomador vuelve a ser el asegurado.
              onChange={(v) => setComun({ otroAsegurado: v ? { ...OTRO_ASEGURADO_VACIO, activo: true } : { ...OTRO_ASEGURADO_VACIO } })}
              detalle="Márcala si la póliza ampara a otra persona o empresa distinta de quien la contrata.">
              El asegurado es distinto del tomador
            </Casilla>
          </div>
          <AnimatePresence initial={false}>
            {otro.activo && (
              <motion.div {...aparece} className="overflow-hidden">
                <div className="gf-campos pt-1">
                  <Field label="Nombre o razón social del asegurado" error={errores.asegNombre} ok={ok('asegNombre', otro.nombre)} full>
                    <Input value={otro.nombre} maxLength={180} onChange={(e) => setOtro({ nombre: e.target.value })} placeholder="Ej. Juan Pérez o Comercial Ejemplo, C.A." />
                  </Field>
                  {esPersonaNatural(otro.tipoDoc) && (
                    <Field label="Apellido del asegurado" error={errores.asegApellido} ok={ok('asegApellido', otro.apellido)} full>
                      <Input value={otro.apellido} maxLength={120} onChange={(e) => setOtro({ apellido: e.target.value })} />
                    </Field>
                  )}
                  <Field label="Cédula o RIF del asegurado" error={errores.asegDocumento} ok={ok('asegDocumento', otro.documento)} full
                    tip="Máximo 9 dígitos, igual que el tomador. Va en la póliza como asegurado.">
                    <IdentityInput
                      tipoDoc={otro.tipoDoc}
                      identificacion={otro.documento}
                      onTipoDocChange={(v) => setOtro({ tipoDoc: v })}
                      onIdentificacionChange={(v) => setOtro({ documento: v.replace(/\D/g, '').slice(0, 9) })}
                      placeholder="Ej. 12345678"
                    />
                  </Field>
                  <Field label={`Teléfono del asegurado${obligatorio ? '' : ' (opcional)'}`} error={errores.asegTelefono} hint={aviso}>
                    <Input type="tel" value={otro.telefono} maxLength={20} onChange={(e) => setOtro({ telefono: e.target.value })} placeholder="0412 1234567" autoComplete="off" />
                  </Field>
                  <Field label={`Dirección del asegurado${obligatorio ? '' : ' (opcional)'}`} error={errores.asegDireccion} full
                    hint={`No es la ubicación del riesgo. ${aviso ?? ''} Sis2000 guarda los primeros ${MAX_DIRECCION_PERSONA} caracteres. ${contadorDireccion(otro.direccion)}`.replace('  ', ' ')}>
                    <Textarea rows={2} value={otro.direccion} maxLength={MAX_DIRECCION_CLIENTE} onChange={(e) => setOtro({ direccion: e.target.value })} placeholder="Estado, ciudad, urbanización, calle…" autoComplete="off" />
                  </Field>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
          <AnimatePresence initial={false}>
            {esJuridico(c.tipoDoc) && (
              <motion.div {...aparece} className="overflow-hidden">
                <div className="flex gap-3 rounded-xl border border-[#CBD6F5] bg-[#F5F7FE] px-4 py-3 text-[0.9rem] text-[#3A3F58]">
                  <Scale size={18} className="flex-none mt-0.5 text-[#2E6DBF]" />
                  <p><strong className="text-[#0F1A5A]">Persona jurídica: representante legal.</strong> Para pagar o emitir la póliza se pedirán el nombre y la cédula del representante legal del tomador. No hace falta para cotizar.</p>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </>
      )}

      {pantalla === 'contacto' && (
        <div className="gf-campos" {...entra(0)}>
          <Field label={rcg ? 'Correo electrónico del tomador' : 'Correo electrónico (opcional)'} error={errores.correo} ok={ok('correo', c.correo)} hint={rcg ? 'Destinatario de la cotización.' : undefined}
            full={!planes && MODO_CLIENTE}>
            <Input type="email" value={c.correo} maxLength={150} onChange={(e) => setComun({ correo: e.target.value })} placeholder="correo@empresa.com" autoComplete="email" />
          </Field>
          <Field label={`${otro.activo ? 'Teléfono del tomador' : 'Teléfono'}${obligatorio ? '' : ' (opcional)'}`} error={errores.telefono} ok={ok('telefono', c.telefono)} hint={aviso}>
            <Input type="tel" value={c.telefono} maxLength={20} onChange={(e) => setComun({ telefono: e.target.value })} placeholder="0412 1234567" autoComplete="tel" />
          </Field>
          {!MODO_CLIENTE && (
            <Field label="Intermediario (opcional)">
              <Input value={c.intermediario} onChange={(e) => setComun({ intermediario: e.target.value })} placeholder="Nombre o código" />
            </Field>
          )}
          <Field label={`${otro.activo ? 'Dirección del tomador' : 'Dirección del asegurado'}${obligatorio ? '' : ' (opcional)'}`} error={errores.direccion} ok={ok('direccion', c.direccion ?? '')} full
            hint={`No es la ubicación del riesgo. ${aviso ?? ''} Sis2000 guarda los primeros ${MAX_DIRECCION_PERSONA} caracteres. ${contadorDireccion(c.direccion)}`.replace('  ', ' ')}>
            <Textarea rows={2} value={c.direccion ?? ''} maxLength={MAX_DIRECCION_CLIENTE} onChange={(e) => setComun({ direccion: e.target.value })} placeholder="Estado, ciudad, urbanización, calle…" autoComplete="street-address" />
          </Field>
          <Field label={rcg && !planes && !MODO_CLIENTE ? 'Ubicación del riesgo (opcional)' : 'Ubicación del riesgo'} error={errores.ubicacion} ok={ok('ubicacion', c.ubicacion)} full>
            <Textarea rows={2} value={c.ubicacion} onChange={(e) => setComun({ ubicacion: e.target.value })} placeholder="Estado, ciudad, urbanización, calle…" />
          </Field>
          {bfC.aplica && (
            <div className="sm:col-span-2">
              <BeneficiarioFinalBloque valor={c.beneficiarioFinal} decision={c.bfDecision} consulta={bfC.consulta} consultando={bfC.consultando} fallo={bfC.fallo}
                onReintentar={bfC.reintentar} errores={intento && obligatorio} textoGuardar={obligatorio ? undefined : 'Opcional para cotizar; se pedirá antes de pagar o emitir.'}
                onChange={(v) => setComun({ beneficiarioFinal: v })} onDecision={(d) => setComun({ bfDecision: d })} />
            </div>
          )}
        </div>
      )}

      {pantalla === 'elabora' && !MODO_CLIENTE && (
        <div className="gf-campos" {...entra(0)}>
          <Field label="Sucursal" error={errores.sucursal} ok={ok('sucursal', c.sucursal)}>
            <Select value={c.sucursal} onChange={(e) => setComun({ sucursal: e.target.value })}>
              <option value="">Seleccionar</option>
              {SUCURSALES.map((x) => <option key={x} value={x}>{x}</option>)}
            </Select>
          </Field>
          <Field label="Elaborada por" error={errores.emisor} ok={ok('emisor', c.emisor)}>
            <Input value={c.emisor} maxLength={120} onChange={(e) => setComun({ emisor: e.target.value })} placeholder="Nombre y apellido" />
          </Field>
          <Field label={rcg ? 'Correo de quien cotiza (opcional)' : 'Correo de quien cotiza'} error={errores.correoEmisor} ok={ok('correoEmisor', c.correoEmisor)} full>
            <Input type="email" value={c.correoEmisor} maxLength={150} onChange={(e) => setComun({ correoEmisor: e.target.value })} placeholder="usuario@lamundialdeseguros.com" />
          </Field>
        </div>
      )}

      {pantalla === 'fianza' && (
        <>
          <Elecciones etiqueta="¿La cotización está asociada a un contrato adjudicado?" columnas={2}>
            <Eleccion i={0} Icon={FileX2} titulo="No asociado a contrato adjudicado" detalle="Cotización sin contrato adjudicado." activa={!k.esContrato}
              onElegir={() => { setContrato({ esContrato: false, numero: '', objeto: '', coasegurado: '' }); avanzarTrasElegir('fianza'); }} />
            <Eleccion i={1} Icon={FileCheck2} titulo="Asociado a contrato adjudicado" activa={k.esContrato}
              detalle={rcg ? 'Con contrato adjudicado todas las coberturas van al 100 % del límite y se habilitan condiciones especiales.' : 'Indica número, vigencia y objeto de la obra.'}
              onElegir={() => setContrato({ esContrato: true })} />
          </Elecciones>
          <AnimatePresence initial={false}>
            {k.esContrato && (
              <motion.div {...aparece} className="overflow-hidden">
                <div className="gf-campos pt-1">
                  <Field label="N.º de contrato" error={errores.numero}>
                    <Input value={k.numero} onChange={(e) => setContrato({ numero: e.target.value })} />
                  </Field>
                  {rcg ? (
                    <Field label="Razón social del coasegurado" error={errores.coasegurado}>
                      <Input value={k.coasegurado} maxLength={180} onChange={(e) => setContrato({ coasegurado: e.target.value })} />
                    </Field>
                  ) : (
                    <Field label="Vigencia">
                      <Select value={k.vigencia} onChange={(e) => setContrato({ vigencia: e.target.value })}>
                        {VIGENCIAS_CONTRATO.map((v) => <option key={v} value={v}>{v}</option>)}
                      </Select>
                    </Field>
                  )}
                  <Field label="Objeto de la obra" error={errores.objeto} full>
                    <Textarea rows={2} value={k.objeto} onChange={(e) => setContrato({ objeto: e.target.value })} />
                  </Field>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </>
      )}

      <StepActions onContinue={continuar} />
    </div>
  );
}
