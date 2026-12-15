import { useEffect, useState } from 'react';
import { Download, ExternalLink, FileBadge, FileText, Loader2, RefreshCw } from 'lucide-react';
import { Accion } from '../components/ui/Accion';
import { Hoja } from '../components/ui/Hoja';
import type { DatosAnexoEmision } from '../pdf/anexoEmision';
import { urlDocumento, type DocumentoRcg } from '../pdf/condicionadosRcg';

const RAMO_ANEXO: Record<DatosAnexoEmision['ramo'], string> = { rcg: 'RCG', rcp: 'RCP', rce: 'RCE' };

/** Fila del Anexo de Emisión: el PDF se arma en el navegador al abrir la hoja (mismo formato que va en el correo). */
function FilaAnexoEmision({ anexo, varios }: { anexo: DatosAnexoEmision; varios: boolean }) {
  const [url, setUrl] = useState<string | null>(null);
  const [fallo, setFallo] = useState(false);
  const [intento, setIntento] = useState(0);
  // `anexo` nace en cada pintado: se compara por su contenido para no rehacer el PDF mientras la hoja está abierta.
  const clave = JSON.stringify(anexo);
  useEffect(() => {
    let vivo = true;
    let creada: string | null = null;
    setUrl(null);
    setFallo(false);
    void (async () => {
      try {
        const { cargarAssetsAnexo, generarPdfAnexoEmision } = await import('../pdf/anexoEmision');
        const pdf = await generarPdfAnexoEmision(anexo, await cargarAssetsAnexo());
        if (!vivo) return;
        creada = URL.createObjectURL(new Blob([pdf as BlobPart], { type: 'application/pdf' }));
        setUrl(creada);
      } catch {
        if (vivo) setFallo(true);
      }
    })();
    return () => {
      vivo = false;
      if (creada) URL.revokeObjectURL(creada);
    };
  }, [clave, intento]); // eslint-disable-line react-hooks/exhaustive-deps
  const ramo = RAMO_ANEXO[anexo.ramo];
  return (
    <li className="flex items-center justify-between gap-3 py-2.5 text-[0.9rem] text-[#3A3F58]">
      <span className="min-w-0">Anexo de Emisión{varios ? ` - ${ramo}` : ''}</span>
      <span className="flex shrink-0 gap-3">
        {url ? (
          <>
            <a href={url} target="_blank" rel="noreferrer" className="lm-enlace text-[0.86rem]"><ExternalLink size={14} /> Ver</a>
            <a href={url} download={`Anexo_de_Emision_${ramo}_${anexo.cnpoliza ?? ''}.pdf`} className="lm-enlace text-[0.86rem]"><Download size={14} /> Descargar</a>
          </>
        ) : fallo ? (
          <button type="button" onClick={() => setIntento((x) => x + 1)} className="lm-enlace text-[0.86rem]"><RefreshCw size={14} /> No se pudo armar: reintentar</button>
        ) : (
          <span role="status" className="inline-flex items-center gap-1.5 text-[0.86rem]"><Loader2 size={14} className="animate-spin" /> Preparando…</span>
        )}
      </span>
    </li>
  );
}

/**
 * Anexo de Emisión: documento propio de cada póliza (RCG / RCP / RCE) con sus condiciones. La Mundial (15-dic-2026) lo quiere
 * aparte de la lista de condicionados y anexos de coberturas.
 */
export function AnexoEmisionAccion({ anexos, i = 0 }: { anexos: DatosAnexoEmision[]; i?: number }) {
  const [abierta, setAbierta] = useState(false);
  if (!anexos.length) return null;
  const varios = anexos.length > 1;
  return (
    <>
      <Accion i={i} Icon={FileBadge} titulo="Anexo de Emisión" detalle="Vigencia, límites, coberturas y prima" onClick={() => setAbierta(true)} />
      <Hoja abierta={abierta} onCerrar={() => setAbierta(false)} titulo="Anexo de Emisión"
        descripcion={varios ? 'Condiciones con las que se emitió cada póliza.' : 'Condiciones con las que se emitió la póliza.'}>
        <ul className="divide-y divide-[#EEF0F6]">
          {anexos.map((a, n) => <FilaAnexoEmision key={`${a.ramo}-${a.cnpoliza ?? n}`} anexo={a} varios={varios} />)}
        </ul>
      </Hoja>
    </>
  );
}

/**
 * Minuta La Mundial 30-oct-2026: condicionado general y particular + anexos de las coberturas contratadas. Se entregan con
 * la póliza emitida (no con la cotización), junto con la constancia de recepción. Acción grande que abre la lista en una hoja.
 */
export function CondicionadosAccion({ docs, i = 0 }: { docs: DocumentoRcg[]; i?: number }) {
  const [abierta, setAbierta] = useState(false);
  if (!docs.length) return null;
  return (
    <>
      <Accion i={i} Icon={FileText} titulo="Condicionados y anexos" detalle={docs.length === 1 ? '1 documento que forma parte de la póliza' : `${docs.length} documentos que forman parte de la póliza`} onClick={() => setAbierta(true)} />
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
