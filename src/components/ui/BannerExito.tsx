import { useRef, type ReactNode } from 'react';
import { Coreo, useEspera } from '../../anim/Coreo';

/**
 * Pantalla de éxito al emitirse la póliza: sello que se dibuja, estallido de marca, número(s) de póliza que se revelan,
 * acciones (ver / descargar) y próximos pasos. La celebración (≤ 2,5 s) es una línea de tiempo GSAP que se carga aparte;
 * al terminar todo queda quieto. Sin GSAP o con movimiento reducido, el contenido se muestra completo y sin animar.
 */
export function BannerExito({ titulo, detalle, polizas = [], acciones, pasos = [], compacto }: {
  /** Pantalla corta: sello, título y número en una sola franja (las acciones van aparte, en tarjetas grandes). */
  compacto?: boolean;
  titulo: string; detalle?: string; polizas?: { etiqueta: string; numero: string }[]; acciones?: ReactNode; pasos?: { titulo: string; texto: string }[];
}) {
  const raiz = useRef<HTMLDivElement>(null);
  const [espera, listo, tarde] = useEspera();
  return (
    <div ref={raiz} className={espera ? 'no-imprimir coreo-espera' : 'no-imprimir'}>
      {!tarde && <Coreo tipo="exito" alcance={raiz} onListo={listo} />}
      <div className={compacto ? 'ex ex--compacta' : 'ex'} role="status" data-c="tarjeta">
        {/* El confeti lo crea y lo retira la coreografía; aquí solo está su caja. */}
        <div className="lm-confeti no-imprimir" aria-hidden="true" />
        <svg className="ex__sello" viewBox="0 0 84 84" fill="none" aria-hidden="true">
          <circle className="ex__halo" cx="42" cy="42" r="38" stroke="#fff" strokeWidth="2" opacity="0" />
          <circle cx="42" cy="42" r="38" stroke="#fff" strokeOpacity=".25" strokeWidth="3" />
          <circle className="ex__aro" cx="42" cy="42" r="38" stroke="#fff" strokeWidth="3" strokeLinecap="round" transform="rotate(-90 42 42)" />
          <path className="ex__check" d="M26 43.5l11 11 21-23" stroke="#fff" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        <div className="ex__txt">
          <h2 data-c="titulo">{titulo}</h2>
          {detalle && <p className="ex__det" data-c="detalle">{detalle}</p>}
        </div>
        {polizas.length > 0 && (
          <div className="ex__pols">
            {polizas.map((p) => (
              <div key={p.numero} className="ex__pol" data-c="poliza">
                <small>{p.etiqueta}</small><b>{p.numero}</b>
              </div>
            ))}
          </div>
        )}
        {acciones && <div className="ex__acc" data-c="acciones">{acciones}</div>}
      </div>
      {pasos.length > 0 && (
        <ol className="ex__pasos">
          {pasos.map((p, i) => (
            <li key={p.titulo} className="ex__paso" data-c="paso">
              <i>{i + 1}</i><span><strong>{p.titulo}</strong>{p.texto}</span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
