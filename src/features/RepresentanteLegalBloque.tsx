import { Scale } from 'lucide-react';
import { Field, Input } from '../components/ui/FormField';
import { useCotizacionStore } from '../store/cotizacionStore';
import { erroresRepresentante, esJuridico, normalizarCedulaRepresentante, type RepresentanteLegal } from '../solicitudes/representante';

/**
 * Bloque «Representante legal» para emitir o mandar a pagar cuando el tomador es persona jurídica (RIF J o G):
 * La Mundial lo exige por legitimación de capitales y va a la Solicitud de Seguro. Controlado: quien lo usa guarda el valor.
 */
export function RepresentanteLegalBloque({ valor, onChange, disabled = false }: {
  valor: RepresentanteLegal; onChange: (v: RepresentanteLegal) => void; disabled?: boolean;
}) {
  const e = erroresRepresentante(valor);
  const tocadoNombre = valor.nombre.trim().length > 0;
  const tocadaCedula = valor.cedula.trim().length > 0;
  return (
    <div className="rounded-xl border border-[#E3E6F0] bg-[#F1F3FA] p-4 space-y-4">
      <div>
        <p className="font-semibold text-[#0F1A5A] flex items-center gap-2"><Scale size={17} className="text-[#2E6DBF]" /> Representante legal</p>
        <p className="text-[0.75rem] text-slate-500">
          El tomador es una persona jurídica: para emitir se piden el nombre y la cédula de su representante legal (obligatorios).
        </p>
      </div>
      <div className="grid gap-4 [grid-template-columns:repeat(auto-fit,minmax(220px,1fr))]">
        <Field label="Nombre y apellido del representante legal" error={tocadoNombre ? e.nombre : undefined}>
          <Input value={valor.nombre} maxLength={100} disabled={disabled} autoComplete="off" placeholder="Ej. María Pérez"
            onChange={(ev) => onChange({ ...valor, nombre: ev.target.value })} />
        </Field>
        <Field label="Cédula de identidad del representante legal" error={tocadaCedula ? e.cedula : undefined}
          hint="Con V o E y el número. Ej. V-12345678">
          <Input value={valor.cedula} maxLength={12} disabled={disabled} autoComplete="off" placeholder="V-12345678"
            onChange={(ev) => onChange({ ...valor, cedula: ev.target.value.toUpperCase().replace(/[^VE0-9\-\s]/g, '') })}
            onBlur={() => onChange({ ...valor, cedula: normalizarCedulaRepresentante(valor.cedula) })} />
        </Field>
      </div>
    </div>
  );
}

/** Mismo bloque ligado a los datos del tomador del asistente (emisión directa); no pinta nada si el tomador es V/E/P. */
export function RepresentanteDelTomador() {
  const c = useCotizacionStore((s) => s.comun);
  const setComun = useCotizacionStore((s) => s.setComun);
  if (!esJuridico(c.tipoDoc)) return null;
  return (
    <RepresentanteLegalBloque valor={{ nombre: c.representanteNombre, cedula: c.representanteCedula }}
      onChange={(v) => setComun({ representanteNombre: v.nombre, representanteCedula: v.cedula })} />
  );
}
