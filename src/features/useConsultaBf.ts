import { useCallback, useEffect, useState } from 'react';
import { consultarBf } from '../api/beneficiarioFinal';
import { exigeBf, type ConsultaBf } from '../cotizaciones/beneficiarioFinal';

const ESPERA_MS = 500;

/**
 * Consulta si la empresa J ya tiene beneficiario final (con espera al escribir). Solo J con documento de 5 a 11 dígitos.
 * `consulta` null con `fallo` = no se pudo consultar: se pide el dato por prudencia y el servidor decide antes de pagar.
 */
export function useConsultaBf(tipoDoc: string, documento: string, activo = true) {
  const digitos = documento.replace(/\D/g, '');
  const aplica = activo && exigeBf(tipoDoc) && digitos.length >= 5 && digitos.length <= 11;
  const [estado, setEstado] = useState<{ doc: string; consulta: ConsultaBf | null; consultando: boolean; fallo: boolean }>({ doc: '', consulta: null, consultando: false, fallo: false });
  const [intento, setIntento] = useState(0);
  useEffect(() => {
    if (!aplica) { setEstado({ doc: '', consulta: null, consultando: false, fallo: false }); return; }
    const ctl = new AbortController();
    setEstado((e) => ({ ...e, doc: digitos, consulta: e.doc === digitos ? e.consulta : null, consultando: true, fallo: false }));
    const t = setTimeout(() => {
      void consultarBf(digitos, ctl.signal).then((c) => {
        if (ctl.signal.aborted) return;
        setEstado({ doc: digitos, consulta: c, consultando: false, fallo: !c });
      });
    }, ESPERA_MS);
    return () => { clearTimeout(t); ctl.abort(); };
  }, [aplica, digitos, intento]);
  const reintentar = useCallback(() => setIntento((n) => n + 1), []);
  const vigente = aplica && estado.doc === digitos;
  return { consulta: vigente ? estado.consulta : null, consultando: aplica && (!vigente || estado.consultando), fallo: vigente && estado.fallo, reintentar, aplica };
}
