import { describe, expect, it } from 'vitest';
import { agentChannelAssignments, coversTool, expandExcluded, mergeExcluded } from './channelTools.js';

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

  describe('al guardar', () => {
    const catalogo = [...tools, { name: 'ventas.resumen' }, { name: 'contabilidad.mayor' }];
    const delAgente = tools; // el agente aún no tiene las lecturas

    it('conserva lo que no toca las herramientas del agente', () => {
      const antes = ['ventas.*', 'contabilidad.*', 'tino.sticker'];
      expect(mergeExcluded(antes, delAgente, catalogo, ['tino.sticker']))
        .toEqual(['contabilidad.*', 'tino.sticker', 'ventas.*']);
      // Y si se vuelve a ofrecer el sticker, las lecturas siguen fuera.
      expect(mergeExcluded(antes, delAgente, catalogo, [])).toEqual(['contabilidad.*', 'ventas.*']);
    });

    it('un comodín sigue si todo lo que cubre sigue quitado; si no, queda por nombre', () => {
      const antes = ['cotizacion.*'];
      expect(mergeExcluded(antes, delAgente, catalogo, ['cotizacion.enviar', 'cotizacion.render'])).toEqual(['cotizacion.*']);
      expect(mergeExcluded(antes, delAgente, catalogo, ['cotizacion.render'])).toEqual(['cotizacion.render']);
    });

    it('lo nuevo que se quita va por nombre y lo que ya no existe se suelta', () => {
      expect(mergeExcluded(['herramienta.vieja'], delAgente, catalogo, ['productos.search'])).toEqual(['productos.search']);
      expect(mergeExcluded(undefined, delAgente, catalogo, [])).toEqual([]);
    });
  });
});
