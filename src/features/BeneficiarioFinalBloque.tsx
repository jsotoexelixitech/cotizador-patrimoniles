import { UserCheck } from 'lucide-react';
import { Field, Input, Select } from '../components/ui/FormField';
import { Aviso } from '../components/ui/Aviso';
import { Button } from '../components/ui/Button';
import { BF_FNAC_MINIMA, BF_MAX_NIVELES, BF_VACIO, type BeneficiarioFinal, type ConsultaBf, type DecisionBf } from '../cotizaciones/beneficiarioFinal';

const TITULOS = ['', 'Beneficiario final de la empresa', 'Beneficiario final de la segunda empresa', 'Beneficiario final de la tercera empresa'];

/** Un eslabón de la cadena: persona natural (V/E) o empresa (J), esta con su propio beneficiario final debajo. */
function Nivel({ bf, nivel, onChange, disabled, errores }: {
  bf: BeneficiarioFinal; nivel: number; onChange: (b: BeneficiarioFinal) => void; disabled: boolean; errores: boolean;
}) {
  const tipo = String(bf.tipo_cedula || 'V').toUpperCase();
  const esJ = tipo === 'J';
  const puedeJ = nivel < BF_MAX_NIVELES;
  const set = (p: Partial<BeneficiarioFinal>) => onChange({ ...bf, ...p });
  const vacio = (v: string | undefined) => errores && !String(v ?? '').trim();
  return (
    <div className="space-y-3">
      <p className="text-[0.8rem] font-semibold text-[#0F1A5A]">{TITULOS[nivel]}</p>
      <div className="grid gap-4 [grid-template-columns:repeat(auto-fit,minmax(200px,1fr))]">
        <Field label="Tipo">
          <Select value={tipo} disabled={disabled} onChange={(e) => {
            const t = e.target.value;
            set({ tipo_cedula: t, ...(t === 'J' ? { apellido: '', fnac: '', sexo: '' } : { beneficiario_final: undefined }) });
          }}>
            <option value="V">V · Venezolano</option>
            <option value="E">E · Extranjero</option>
            {puedeJ && <option value="J">J · Otra empresa</option>}
          </Select>
        </Field>
        <Field label={esJ ? 'RIF de la empresa' : 'Cédula'} error={vacio(bf.rif) ? 'Es obligatorio.' : undefined}>
          <Input inputMode="numeric" maxLength={11} value={bf.rif} disabled={disabled} autoComplete="off" placeholder="Solo números"
            onChange={(e) => set({ rif: e.target.value.replace(/\D/g, '') })} />
        </Field>
        <Field label={esJ ? 'Razón social' : 'Primer nombre'} error={vacio(bf.nombre) ? 'Es obligatorio.' : undefined}>
          <Input value={bf.nombre} maxLength={120} disabled={disabled} autoComplete="off" onChange={(e) => set({ nombre: e.target.value })} />
        </Field>
        {!esJ && (
          <Field label="Primer apellido" error={vacio(bf.apellido) ? 'Es obligatorio.' : undefined}>
            <Input value={bf.apellido ?? ''} maxLength={120} disabled={disabled} autoComplete="off" onChange={(e) => set({ apellido: e.target.value })} />
          </Field>
        )}
        {!esJ && (
          <Field label="Fecha de nacimiento (opcional)">
            <Input type="date" value={bf.fnac ?? ''} disabled={disabled} min={BF_FNAC_MINIMA} max={new Date().toISOString().slice(0, 10)} onChange={(e) => set({ fnac: e.target.value })} />
          </Field>
        )}
        {!esJ && (
          <Field label="Sexo (opcional)">
            <Select value={bf.sexo ?? ''} disabled={disabled} onChange={(e) => set({ sexo: e.target.value })}>
              <option value="">—</option>
              <option value="M">Masculino</option>
              <option value="F">Femenino</option>
            </Select>
          </Field>
        )}
      </div>
      {esJ && (
        <div className="border-l-2 border-[#D5DAEC] pl-4">
          <p className="text-[0.75rem] text-slate-500 mb-2">Esta empresa pertenece a otra persona: indica quién es su beneficiario final.</p>
          <Nivel bf={bf.beneficiario_final ?? BF_VACIO()} nivel={nivel + 1} disabled={disabled} errores={errores}
            onChange={(b) => set({ beneficiario_final: b })} />
        </div>
      )}
    </div>
  );
}

/**
 * Bloque «Beneficiario final» para el tomador persona jurídica (RIF J): La Mundial exige quién es la persona dueña de la
 * empresa. Se pide una sola vez por empresa: si Sis2000 ya lo tiene, no se vuelve a pedir (con la sesión de Sys2000 se
 * confirma si sigue siendo el mismo). No confundir con el beneficiario de la póliza. Controlado: quien lo usa guarda el valor.
 */
export function BeneficiarioFinalBloque({ valor, decision, onChange, onDecision, consulta, consultando, fallo, onReintentar, disabled = false, errores = false, textoGuardar }: {
  valor: BeneficiarioFinal | null | undefined; decision: DecisionBf | undefined;
  onChange: (v: BeneficiarioFinal) => void; onDecision: (d: DecisionBf) => void;
  consulta: ConsultaBf | null; consultando: boolean; fallo: boolean; onReintentar: () => void;
  disabled?: boolean; errores?: boolean; textoGuardar?: string;
}) {
  if (consulta && !consulta.activo) return null;
  const tiene = !!consulta?.tieneBf;
  const confirmable = tiene && consulta?.bfNombre !== undefined;
  const pedir = !consultando && (!tiene || (confirmable && decision === 'cambio'));
  return (
    <div className="rounded-xl border border-[#E3E6F0] bg-[#F1F3FA] p-4 space-y-4" data-bf-pedido={pedir}>
      <div>
        <p className="font-semibold text-[#0F1A5A] flex items-center gap-2"><UserCheck size={17} className="text-[#2E6DBF]" /> Beneficiario final</p>
        <p className="text-[0.75rem] text-slate-500">
          Cuando el tomador es una empresa (J), La Mundial pide la persona dueña de la empresa. No es el beneficiario de la póliza.
          {textoGuardar ? ` ${textoGuardar}` : ''}
        </p>
      </div>
      {consultando && <p className="text-[0.78rem] text-slate-500" role="status">Consultando si la empresa ya lo tiene…</p>}
      {!consultando && fallo && (
        <Aviso>
          No pudimos consultar si la empresa ya tiene beneficiario final. Indícalo igual.{' '}
          <Button variant="ghost" onClick={onReintentar}>Reintentar</Button>
        </Aviso>
      )}
      {!consultando && tiene && !confirmable && <p className="text-[0.82rem] text-slate-600">La empresa ya tiene un beneficiario final registrado. No hace falta indicarlo.</p>}
      {!consultando && confirmable && (
        <fieldset className="space-y-2" disabled={disabled}>
          <legend className="text-[0.82rem] text-slate-700">La empresa ya tiene registrado a <strong>{consulta?.bfNombre}</strong>. ¿Sigue siendo el mismo?</legend>
          <label className="flex items-center gap-2 text-[0.82rem]"><input type="radio" name="bf-decision" checked={decision === 'mismo'} onChange={() => onDecision('mismo')} /> Sí, sigue siendo el mismo</label>
          <label className="flex items-center gap-2 text-[0.82rem]"><input type="radio" name="bf-decision" checked={decision === 'cambio'} onChange={() => onDecision('cambio')} /> No, cambió</label>
          {errores && !decision && <p className="lm-error">Confirma si sigue siendo el mismo.</p>}
        </fieldset>
      )}
      {pedir && <Nivel bf={valor ?? BF_VACIO()} nivel={1} onChange={onChange} disabled={disabled} errores={errores} />}
    </div>
  );
}
