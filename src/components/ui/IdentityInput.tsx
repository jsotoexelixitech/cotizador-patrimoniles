import { Segmented } from './Segmented';
import { useIdCampo } from './FormField';

/** Tipo de documento (V/E/J/G/P) como control segmentado + número. */
export function IdentityInput({ tipoDoc, identificacion, onTipoDocChange, onIdentificacionChange, placeholder = 'Ej. 18456329', tipos = ['V', 'E', 'J', 'G', 'P'] }: {
  tipoDoc: string; identificacion: string; onTipoDocChange: (v: string) => void; onIdentificacionChange: (v: string) => void;
  placeholder?: string; tipos?: string[];
}) {
  const id = useIdCampo();
  return (
    <div className="lm-id">
      <Segmented etiqueta="Tipo de documento" value={tipoDoc || 'V'} onChange={onTipoDocChange} opciones={tipos.map((t) => ({ valor: t, etiqueta: t }))} />
      <input id={id} type="text" inputMode="numeric" maxLength={10} value={identificacion}
        onChange={(e) => onIdentificacionChange(e.target.value.replace(/\D/g, ''))} placeholder={placeholder} />
    </div>
  );
}
