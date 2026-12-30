import { describe, expect, it } from 'vitest';
import { NEW_STYLE, filterDesigns, isRoll, paperSize, sameDesign, sameStyle, withPaper } from './invoiceDesigns.js';

const BASES = { roll_80: ['classic', 'modern'], letter: ['classic', 'modern', 'band'] };

describe('diseños de factura', () => {
  it('al cambiar de papel conserva la base si existe ahí', () => {
    const franja = { ...NEW_STYLE, base: 'band' };
    expect(withPaper(franja, 'roll_80', BASES)).toEqual({ ...franja, paper: 'roll_80', base: 'classic' });
    expect(withPaper({ ...franja, base: 'modern' }, 'roll_80', BASES).base).toBe('modern');
    expect(isRoll(withPaper(franja, 'roll_80', BASES))).toBe(true);
  });

  it('nota un cambio en cualquier opción, y solo si lo hay', () => {
    expect(sameStyle(NEW_STYLE, { ...NEW_STYLE, options: { ...NEW_STYLE.options } })).toBe(true);
    const con = (cambios) => ({ ...NEW_STYLE, options: { ...NEW_STYLE.options, ...cambios } });
    const marca = { x: 50, y: 33.5, size: 40, angle: 0 };
    for (const k of Object.keys(NEW_STYLE.options)) {
      const v = NEW_STYLE.options[k];
      const otro = { color: '#000000', voidFrame: false, voidMark: marca }[k] ?? !v;
      expect(sameStyle(NEW_STYLE, con({ [k]: otro })), k).toBe(false);
    }
    expect(sameStyle(con({ voidMark: marca }), con({ voidMark: { ...marca } }))).toBe(true);
    expect(sameStyle(con({ voidMark: marca }), con({ voidMark: { ...marca, angle: 5 } }))).toBe(false);
    // El ERP no manda lo que va en nulo: es lo mismo que traerlo.
    expect(sameStyle(NEW_STYLE, con({ voidFrame: undefined, voidMark: undefined, signature: undefined }))).toBe(true);
    const d = { name: 'Carta', companyId: null, style: NEW_STYLE };
    expect(sameDesign(d, { ...d, name: ' Carta ' })).toBe(true);
    expect(sameDesign(d, { ...d, companyId: 3 })).toBe(false);
  });

  it('los retirados solo salen en su filtro', () => {
    const d = (id, paper, status, company = null) => ({ id, status, company, style: { paper } });
    const todos = [d(1, 'roll_80', 'published'), d(2, 'letter', 'draft', { id: 9 }), d(3, 'letter', 'retired', { id: 9 })];
    const ids = (f) => filterDesigns(todos, f).map((x) => x.id);
    expect(ids('all')).toEqual([1, 2]);
    expect(ids('letter')).toEqual([2]);
    expect(ids('exclusive')).toEqual([2]);
    expect(ids('retired')).toEqual([3]);
  });

  it('un papel que no conoce se muestra como carta', () => {
    expect(paperSize('a4')).toBe(paperSize('letter'));
  });
});
