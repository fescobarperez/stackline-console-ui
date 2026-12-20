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
