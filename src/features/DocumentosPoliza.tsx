import { useState } from 'react';
import { Download, ExternalLink, FileText } from 'lucide-react';
import { Accion } from '../components/ui/Accion';
import { Hoja } from '../components/ui/Hoja';
import { urlDocumento, type DocumentoRcg } from '../pdf/condicionadosRcg';

/**
 * Minuta La Mundial 30-oct-2026: condicionado general y particular + anexos de las coberturas contratadas. Se entregan con
 * la póliza emitida (no con la cotización), junto con la constancia de recepción. Acción grande que abre la lista en una hoja.
 */
export function CondicionadosAccion({ docs, i = 0 }: { docs: DocumentoRcg[]; i?: number }) {
  const [abierta, setAbierta] = useState(false);
  if (!docs.length) return null;
  return (
    <>
      <Accion i={i} Icon={FileText} titulo="Condicionados y anexos" detalle={`${docs.length} documentos que forman parte de la póliza`} onClick={() => setAbierta(true)} />
      <Hoja abierta={abierta} onCerrar={() => setAbierta(false)} titulo="Condicionados y anexos de la póliza"
        descripcion="Forman parte de la póliza: se envían por correo al tomador con la constancia de recepción que firma.">
        <ul className="divide-y divide-[#EEF0F6]">
          {docs.map((d, n) => (
            <li key={d.id} className="flex items-center justify-between gap-3 py-2.5 text-[0.9rem] text-[#3A3F58]">
              <span className="min-w-0">{n + 1}. {d.titulo}</span>
              <span className="flex shrink-0 gap-3">
                <a href={urlDocumento(d)} target="_blank" rel="noreferrer" className="lm-enlace text-[0.86rem]"><ExternalLink size={14} /> Ver</a>
                <a href={urlDocumento(d)} download={d.archivo} className="lm-enlace text-[0.86rem]"><Download size={14} /> Descargar</a>
              </span>
            </li>
          ))}
        </ul>
      </Hoja>
    </>
  );
}
