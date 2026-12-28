import { PhoneCall } from 'lucide-react';
import { Field, Input, Textarea } from '../components/ui/FormField';
import { contadorDireccion, direccionDemasiadoLarga, ERROR_DIRECCION_LARGA, faltantesContacto, MAX_DIRECCION_CLIENTE, MAX_DIRECCION_PERSONA, telefonoValido, ERROR_TELEFONO, type ContactoEmision } from '../cotizaciones/contacto';

/**
 * Bloque «Teléfono y dirección» para pagar o emitir una cotización guardada que no los trae (cotizaciones anteriores a
 * R-102267 o hechas sin ellos): La Mundial los exige por legitimación de capitales, del tomador y, si es distinto, del
 * asegurado. Controlado: quien lo usa guarda el valor y, al continuar, guarda una cotización nueva con los datos completos.
 */
export function ContactoFaltanteBloque({ valor, onChange, hayAsegurado, disabled = false }: {
  valor: ContactoEmision; onChange: (v: ContactoEmision) => void; hayAsegurado: boolean; disabled?: boolean;
}) {
  const persona = (clave: 'tomador' | 'asegurado', rol: string) => {
    const p = valor[clave] ?? {};
    const set = (x: { telefono?: string; direccion?: string }) => onChange({ ...valor, [clave]: { ...p, ...x } });
    const telefono = String(p.telefono ?? '');
    return (
      <div className="grid gap-4 [grid-template-columns:repeat(auto-fit,minmax(220px,1fr))]">
        <Field label={`Teléfono del ${rol}`} error={telefono.trim() && !telefonoValido(telefono) ? ERROR_TELEFONO : undefined}>
          <Input type="tel" value={telefono} maxLength={20} disabled={disabled} autoComplete="off" placeholder="0412 1234567"
            onChange={(ev) => set({ telefono: ev.target.value })} />
        </Field>
        <Field label={`Dirección del ${rol}`} error={direccionDemasiadoLarga(p.direccion) ? ERROR_DIRECCION_LARGA : undefined}
          hint={`Sis2000 guarda los primeros ${MAX_DIRECCION_PERSONA} caracteres. ${contadorDireccion(p.direccion)}`}>
          <Textarea rows={2} value={String(p.direccion ?? '')} maxLength={MAX_DIRECCION_CLIENTE} disabled={disabled} autoComplete="off" placeholder="Estado, ciudad, urbanización, calle…"
            onChange={(ev) => set({ direccion: ev.target.value })} />
        </Field>
      </div>
    );
  };
  return (
    <div className="rounded-xl border border-[#E3E6F0] bg-[#F1F3FA] p-4 space-y-4" data-completo={faltantesContacto(valor).length === 0}>
      <div>
        <p className="font-semibold text-[#0F1A5A] flex items-center gap-2"><PhoneCall size={17} className="text-[#2E6DBF]" /> Teléfono y dirección</p>
        <p className="text-[0.75rem] text-slate-500">
          Esta cotización no los trae y son obligatorios para pagar o emitir. Al continuar se guarda una cotización nueva, con los mismos montos y estos datos.
        </p>
      </div>
      {persona('tomador', hayAsegurado ? 'tomador' : 'asegurado')}
      {hayAsegurado && persona('asegurado', 'asegurado')}
    </div>
  );
}
