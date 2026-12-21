import { useEffect } from 'react';
import { buscarCliente } from '../api/clientes';
import { completarAsegurado, completarTomador } from '../cotizaciones/autocompletar';
import { otroAseguradoDe } from '../cotizaciones/asegurado';
import { useCotizacionStore } from '../store/cotizacionStore';
import { hayTokenSso } from '../sso/token';

const ESPERA_MS = 600;

/**
 * Al escribir el RIF/cédula (con la sesión de Sys2000) trae los datos del cliente ya registrado y llena lo que esté
 * vacío. Debounce; la respuesta de un documento anterior se descarta; si falla o no hay datos, no pasa nada.
 * Se lee el estado al llegar la respuesta, así nunca se pisa lo que la persona escribió mientras tanto.
 */
export function useAutocompletarCliente(quien: 'tomador' | 'asegurado', tipoDoc: string, documento: string, activo = true) {
  useEffect(() => {
    const digitos = documento.replace(/\D/g, '');
    if (!activo || !hayTokenSso() || digitos.length < 6 || digitos.length > 9) return;
    const ctl = new AbortController();
    const t = setTimeout(() => {
      void buscarCliente(tipoDoc, digitos, ctl.signal).then((c) => {
        if (!c || ctl.signal.aborted) return;
        const s = useCotizacionStore.getState();
        const actual = s.comun;
        if (quien === 'tomador') {
          // El documento sigue siendo el consultado.
          if (actual.documento.replace(/\D/g, '') !== digitos || actual.tipoDoc !== tipoDoc) return;
          const p = completarTomador({ asegurado: actual.asegurado, apellido: actual.apellido, telefono: actual.telefono, direccion: actual.direccion ?? '', correo: actual.correo }, c, s.producto === 'planes');
          if (Object.keys(p).length) s.setComun(p);
        } else {
          const o = otroAseguradoDe(actual);
          if (!o.activo || o.documento.replace(/\D/g, '') !== digitos || o.tipoDoc !== tipoDoc) return;
          const p = completarAsegurado(o, c);
          if (Object.keys(p).length) s.setComun({ otroAsegurado: { ...o, ...p } });
        }
      });
    }, ESPERA_MS);
    return () => { clearTimeout(t); ctl.abort(); };
  }, [quien, tipoDoc, documento, activo]);
}
