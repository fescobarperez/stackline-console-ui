import { describe, expect, it } from 'vitest';
import { fit, markKey, minSize, moveTo, newMark, printArea, resizeTo, rotateTo } from './invoiceStamp.js';

const area = printArea('letter');
const natural = { w: 100, h: 24, ox: 50, oy: 12 };
/** Las cuatro puntas ya giradas. */
const puntas = (g) => [[-g.ox, -g.oy], [g.w - g.ox, -g.oy], [-g.ox, g.h - g.oy], [g.w - g.ox, g.h - g.oy]].map(([x, y]) => {
  const a = (g.angle * Math.PI) / 180;
  return [g.cx + x * Math.cos(a) - y * Math.sin(a), g.cy + x * Math.sin(a) + y * Math.cos(a)];
});

describe('«ANULADA» sobre la vista previa', () => {
  it('va en lo que se imprime del papel, y el rollo mide lo que ocupe', () => {
    expect(area.w).toBeCloseTo((187.9 * 96) / 25.4, 0);
    expect(area.h).toBeCloseTo((249.4 * 96) / 25.4, 0);
    expect(printArea('roll_80', 700).h).toBe(700);
    // 28 mm en cada papel: lo mismo que el ERP dibuja como mínimo.
    expect([minSize('letter'), minSize('half_letter'), minSize('roll_80')]).toEqual([15, 15, 39]);
  });

  it('esté donde esté, queda entera dentro del papel', () => {
    for (const papel of ['letter', 'half_letter', 'roll_80']) {
      const a = printArea(papel, 600);
      for (const x of [0, 50, 100]) for (const y of [0, 50, 100]) for (const size of [1, 40, 100]) for (const angle of [-180, -90, -30, 0, 45, 90]) {
        for (const [px, py] of puntas(fit({ x, y, size, angle }, a, natural))) {
          const donde = `${papel} ${x},${y} ${size}% ${angle}°`;
          expect(px, donde).toBeGreaterThan(a.x - 0.01);
          expect(px, donde).toBeLessThan(a.x + a.w + 0.01);
          expect(py, donde).toBeGreaterThan(a.y - 0.01);
          expect(py, donde).toBeLessThan(a.y + a.h + 0.01);
        }
      }
    }
  });

  it('se arrastra, se estira y se gira hasta donde se lleva', () => {
    const m = newMark('letter');
    const g = fit(m, area, natural);
    expect([g.cx, g.cy]).toEqual([area.x + area.w / 2, area.y + area.h / 2]);
    expect(moveTo(m, area, g, area.x + area.w * 0.4, area.y + area.h * 0.255)).toEqual({ ...m, x: 40, y: 25.5 });
    // Llevada fuera del papel se queda en la orilla, y lo que se guarda ya no se corre al dibujarla.
    const orilla = moveTo(m, area, g, -500, 5000);
    expect(orilla.x).toBeCloseTo((g.w / 2 / area.w) * 100, 0);
    expect(fit(orilla, area, natural).cx).toBeCloseTo(area.x + g.w / 2, 0);

    expect(resizeTo(m, area, g, 'letter', g.cx + area.w * 0.3, g.cy).size).toBe(60);
    expect(resizeTo(m, area, g, 'letter', g.cx - area.w * 0.3, g.cy + 40).size).toBe(60);
    expect(resizeTo(m, area, g, 'letter', g.cx + 1, g.cy).size).toBe(15);
    expect(resizeTo({ ...m, angle: 90 }, area, g, 'letter', g.cx, g.cy + area.w * 0.25).size).toBe(50);

    const hacia = (x, y) => rotateTo(m, g, g.cx + x, g.cy + y).angle;
    expect([hacia(0, -100), hacia(100, 0), hacia(0, 100), hacia(-100, 0), hacia(100, -100)]).toEqual([0, 90, 180, -90, 45]);
    expect(hacia(4, -100), 'casi derecha se endereza').toBe(0);
    expect(hacia(20, -100)).toBe(11);
  });

  it('su clave es el data-mark del ERP', () => {
    expect(markKey({ x: 50, y: 33.5, size: 40, angle: -15 })).toBe('50,33.5,40,-15');
    expect(markKey(null)).toBe('');
  });
});
