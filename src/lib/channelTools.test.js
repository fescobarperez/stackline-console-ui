import { describe, expect, it } from 'vitest';
import { agentChannelAssignments, coversTool, expandExcluded } from './channelTools.js';

const tools = [{ name: 'tino.sticker' }, { name: 'cotizacion.enviar' }, { name: 'cotizacion.render' }, { name: 'productos.search' }];

describe('herramientas por canal', () => {
  it('un comodín cubre su familia y un nombre solo a sí mismo', () => {
    expect(coversTool('cotizacion.*', 'cotizacion.enviar')).toBe(true);
    expect(coversTool('cotizacion.*', 'cotizaciones.issue')).toBe(false);
    expect(coversTool('tino.sticker', 'tino.sticker')).toBe(true);
  });

  it('expande las exclusiones a nombres del catálogo', () => {
    expect(expandExcluded(['cotizacion.*', 'tino.sticker'], tools)).toEqual(['tino.sticker', 'cotizacion.enviar', 'cotizacion.render']);
    expect(expandExcluded(undefined, tools)).toEqual([]);
  });

  it('cuenta los canales del agente por audiencia y salta el del ERP sin crear', () => {
    const canales = [
      { id: 1, kind: 'whatsapp', tenantAgentId: 5, staffTenantAgentId: 5, excludedTools: [], staffExcludedTools: ['cotizacion.enviar'] },
      { id: 2, kind: 'erp', tenantAgentId: 5, excludedTools: ['tino.sticker'] },
      { id: null, kind: 'erp', tenantAgentId: 5 },
      { id: 3, kind: 'web', tenantAgentId: 6 },
    ];
    const a = agentChannelAssignments({ id: 5 }, canales);
    expect(a.map((x) => x.key)).toEqual(['1:cliente', '1:personal', '2:cliente']);
    expect(a[1].excluded).toEqual(['cotizacion.enviar']);
    expect(a[2].excluded).toEqual(['tino.sticker']);
  });
});
