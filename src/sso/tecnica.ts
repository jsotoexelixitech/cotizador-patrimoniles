// Área Técnica de La Mundial: la única que ve y usa Parámetros (tasas, rangos, descuentos). La decisión la toma el
// SERVIDOR del cotizador con listas de su entorno; el navegador solo recibe el resultado (`puedeParametros`) y nunca
// lo decide. Módulo puro (sin React, window ni import.meta.env).
//   COTIZADOR_TECNICA_LOGINS = xlogin de Sys2000 separados por coma (sin distinguir mayúsculas)
//   COTIZADOR_TECNICA_ROLES  = crol separados por coma
// Es técnico quien tenga su xlogin O su crol en alguna lista. Con ambas listas vacías nadie es técnico (falla cerrado).
import type { ActorSso } from './actor';

export interface ConfigTecnica {
  logins: ReadonlySet<string>;
  roles: ReadonlySet<string>;
  usuarios: ReadonlySet<string>;
}

const lista = (v: string | undefined): Set<string> =>
  new Set(String(v ?? '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean));

export function configTecnica(env: Record<string, string | undefined>): ConfigTecnica {
  return { logins: lista(env.COTIZADOR_TECNICA_LOGINS), roles: lista(env.COTIZADOR_TECNICA_ROLES), usuarios: lista(env.COTIZADOR_TECNICA_USUARIOS) };
}

/** Sin ninguna lista nadie ve Parámetros: el servidor lo avisa en su log al arrancar. */
export const tecnicaSinConfigurar = (cfg: ConfigTecnica): boolean => cfg.logins.size === 0 && cfg.roles.size === 0 && cfg.usuarios.size === 0;

/** true si el usuario del nexus_token validado es del área Técnica. Sin sesión (null) nunca lo es. */
export function esActorTecnico(actor: Pick<ActorSso, 'login' | 'crol' | 'cusuario'> | null, cfg: ConfigTecnica): boolean {
  if (!actor) return false;
  const login = actor.login?.trim().toLowerCase();
  const rol = actor.crol?.trim().toLowerCase();
  const usuario = actor.cusuario?.trim().toLowerCase();
  return !!((login && cfg.logins.has(login)) || (rol && cfg.roles.has(rol)) || (usuario && cfg.usuarios.has(usuario)));
}
