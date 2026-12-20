import { describe, expect, it } from 'vitest';
import { denialKey, effectiveAfter, needsConfirm, operationOf, totalHits } from './permissions.js';

describe('permisos del rol', () => {
  it('sin modo propio rige el del servidor', () => {
    expect(effectiveAfter(null, 'audit')).toBe('audit');
    expect(effectiveAfter('', 'enforce')).toBe('enforce');
    expect(effectiveAfter('audit', 'enforce')).toBe('audit');
  });

  it('confirma solo al pasar a aplicar', () => {
    expect(needsConfirm('audit', 'enforce', 'audit')).toBe(true);
    // Volver al del servidor también aplica si el servidor está en enforce.
    expect(needsConfirm('audit', null, 'enforce')).toBe(true);
    expect(needsConfirm('enforce', 'enforce', 'audit')).toBe(false);
    expect(needsConfirm('enforce', 'audit', 'audit')).toBe(false);
  });

  it('suma las veces de todas las filas', () => {
    expect(totalHits([{ hits: 3 }, { hits: 9 }, {}])).toBe(12);
    expect(totalHits([])).toBe(0);
  });

  it('no repite el método cuando la regla ya lo trae', () => {
    expect(operationOf({ method: 'POST', rule: 'POST /api/sales/*/void' })).toBe('POST /api/sales/*/void');
    expect(operationOf({ method: 'GET', rule: '/api/journal-entries' })).toBe('GET /api/journal-entries');
  });

  it('distingue filas de la misma regla por rol, origen y modo', () => {
    const base = { method: 'GET', rule: '/api/sales', roleId: 4, viaAgent: false, enforced: false, required: ['pos|ver'] };
    expect(denialKey(base)).not.toBe(denialKey({ ...base, viaAgent: true }));
    expect(denialKey(base)).not.toBe(denialKey({ ...base, roleId: null }));
  });
});
