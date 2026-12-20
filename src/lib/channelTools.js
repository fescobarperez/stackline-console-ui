// Herramientas que un canal no ofrece (channel_excluded_tools en agents-services).

/** Un patrón de herramienta (nombre exacto o `prefijo.*`) cubre ese nombre. */
export function coversTool(pattern, name) {
  return pattern === name || (pattern.endsWith('.*') && name.startsWith(pattern.slice(0, -1)));
}

/**
 * Los canales que atiende un agente, uno por audiencia: los clientes del canal
 * (`tenantAgentId`) y, en WhatsApp, el personal (`staffTenantAgentId`). El del
 * ERP que aún no existe (`id: null`) no cuenta: se crea al asignarlo.
 */
export function agentChannelAssignments(agent, channels) {
  const out = [];
  for (const c of channels || []) {
    if (c.id == null) continue;
    if (c.tenantAgentId === agent.id) out.push({ key: `${c.id}:cliente`, channel: c, audience: 'cliente', excluded: c.excludedTools || [] });
    if (c.staffTenantAgentId === agent.id) out.push({ key: `${c.id}:personal`, channel: c, audience: 'personal', excluded: c.staffExcludedTools || [] });
  }
  return out;
}

/** Los nombres de herramienta que quitan esas exclusiones (un comodín quita varias). */
export function expandExcluded(excluded, tools) {
  return tools.filter((x) => (excluded || []).some((p) => coversTool(p, x.name))).map((x) => x.name);
}

/**
 * Lo que se guarda para un canal a partir de lo que se marcó en el diálogo,
 * que solo muestra las herramientas del agente (`agentTools`). Sin esto, al
 * guardar se perderían las exclusiones que no tocan esas herramientas, como
 * las lecturas internas sembradas para los canales con clientes antes de que
 * el tipo las conceda, y al concederlas después quedarían a la vista.
 *
 * - Un patrón que no cubre ninguna herramienta del agente se conserva tal
 *   cual, si aún existe algo en el catálogo (`catalog`) que cubra.
 * - Un comodín se conserva si todo lo que cubre del agente sigue quitado; si
 *   se volvió a ofrecer alguna, se deshace en los nombres que siguen quitados.
 * - Lo demás que se quitó va por nombre.
 */
export function mergeExcluded(excluded, agentTools, catalog, removed) {
  const delAgente = agentTools.map((x) => x.name);
  const quitadas = new Set(removed);
  const guardar = new Set();
  const resueltas = new Set();
  for (const p of excluded || []) {
    const cubre = delAgente.filter((n) => coversTool(p, n));
    if (cubre.length === 0) {
      if (catalog.some((x) => coversTool(p, x.name))) guardar.add(p);
    } else if (cubre.every((n) => quitadas.has(n))) {
      guardar.add(p);
      cubre.forEach((n) => resueltas.add(n));
    }
  }
  quitadas.forEach((n) => { if (!resueltas.has(n)) guardar.add(n); });
  return [...guardar].sort();
}
