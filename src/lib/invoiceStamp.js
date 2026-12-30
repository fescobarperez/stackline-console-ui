// «ANULADA» movida sobre la vista previa de un diseño. La dibuja el ERP
// (InvoiceStamp): aquí se calcula dónde quedó para poner encima lo que la
// arrastra, y se adelanta el cambio mientras llega la factura dibujada otra vez.
import { paperSize } from './invoiceDesigns.js';

const MM = 96 / 25.4;
/** Lo que no se imprime de cada papel, en milímetros: arriba, a los lados y abajo. */
const MARGIN = { roll_80: [0, 4, 0], half_letter: [9, 12, 12], letter: [14, 14, 16] };
/** Con menos ancho no se lee, y el ERP tampoco la dibuja más chica. */
const MIN_WIDTH = 28 * MM;
/** Su forma sin dibujar: cuántas veces el alto de la letra mide de ancho y de alto. */
const RATIO = 6.2 / 1.5;

/** Dónde se imprime en el papel, en puntos de pantalla. El rollo mide lo que ocupe (`height`). */
export function printArea(paper, height) {
  const [arriba, lado, abajo] = (MARGIN[paper] || MARGIN.letter).map((x) => x * MM);
  const hoja = paperSize(paper);
  return { x: lado, y: arriba, w: hoja.width - 2 * lado, h: (hoja.height || height) - arriba - abajo };
}

export const minSize = (paper) => Math.ceil((MIN_WIDTH / printArea(paper, 0).w) * 100);

/** Con lo que empieza al sacarla de su lugar. */
export const newMark = (paper, x = 50, y = 50) => ({ x, y, size: paper === 'roll_80' ? 70 : 40, angle: 0 });

/** Igual que el `data-mark` con que la dibuja el ERP. */
export const markKey = (m) => (m ? [m.x, m.y, m.size, m.angle].join(',') : '');

const entre = (min, v, max) => Math.max(min, Math.min(v, max));
const girar = (x, y, grados) => {
  const a = (grados * Math.PI) / 180;
  return [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];
};

/** Hasta dónde llega ya girada, desde el centro de la palabra (`ox`, `oy` dentro de la caja). */
function reach({ w, h, ox, oy }, angle) {
  const puntas = [[-ox, -oy], [w - ox, -oy], [-ox, h - oy], [w - ox, h - oy]].map(([x, y]) => girar(x, y, angle));
  const xs = puntas.map((p) => p[0]);
  const ys = puntas.map((p) => p[1]);
  return { l: Math.min(...xs), r: Math.max(...xs), t: Math.min(...ys), b: Math.max(...ys) };
}
const crecer = (caja, k) => ({ w: caja.w * k, h: caja.h * k, ox: caja.ox * k, oy: caja.oy * k });

/** La caja en su sitio: entera dentro de `area`, más chica o corrida si hace falta. */
export function fit(mark, area, caja) {
  let k = Math.max(MIN_WIDTH, (mark.size / 100) * area.w) / caja.w;
  const e = reach(crecer(caja, k), mark.angle);
  k *= Math.min(1, area.w / (e.r - e.l), area.h / (e.b - e.t));
  const b = crecer(caja, k);
  const { l, r, t, b: fondo } = reach(b, mark.angle);
  return {
    ...b, k, angle: mark.angle,
    cx: area.x + entre(-l, (mark.x / 100) * area.w, area.w - r),
    cy: area.y + entre(-t, (mark.y / 100) * area.h, area.h - fondo),
  };
}

/** El centro llevado a un punto del papel, sin que nada se salga. */
export function moveTo(mark, area, caja, px, py) {
  const { l, r, t, b } = reach(caja, mark.angle);
  const parte = (v, total) => Math.round((v / total) * 1000) / 10;
  return {
    ...mark,
    x: entre(0, parte(entre(-l, px - area.x, area.w - r), area.w), 100),
    y: entre(0, parte(entre(-t, py - area.y, area.h - b), area.h), 100),
  };
}

/** Estirada hasta un punto del papel: crece igual para los dos lados. */
export function resizeTo(mark, area, caja, paper, px, py) {
  const [x] = girar(px - caja.cx, py - caja.cy, -mark.angle);
  return { ...mark, size: entre(minSize(paper), Math.round(((2 * Math.abs(x)) / area.w) * 100), 100) };
}

/** Girada hacia un punto del papel. Cerca de una recta o de una diagonal se queda en ella. */
export function rotateTo(mark, caja, px, py) {
  let a = Math.round((Math.atan2(py - caja.cy, px - caja.cx) * 180) / Math.PI) + 90;
  const recta = Math.round(a / 45) * 45;
  if (Math.abs(a - recta) <= 3) a = recta;
  return { ...mark, angle: a > 180 ? a - 360 : a };
}

/**
 * Dónde está «ANULADA» en la factura dibujada (`doc`), o null si no está. Si `mark` ya no es
 * con la que se dibujó, la acomoda ahí mismo mientras llega la nueva; y si el ERP todavía la
 * trae en su lugar, la quita y responde `ghost`: hay que mostrarla aparte.
 */
export function placeStamp(doc, paper, mark) {
  const suelta = doc.querySelector('.sello');
  const enSuLugar = doc.querySelector('.aviso, .anulada');
  if (enSuLugar) enSuLugar.style.display = mark ? 'none' : '';
  // Después de quitarla: un rollo sin ella es más corto.
  const area = printArea(paper, doc.documentElement.getBoundingClientRect().height);
  if (!mark) {
    if (!enSuLugar) return null;
    const { left, top, width: w, height: h } = enSuLugar.getBoundingClientRect();
    return { area, fixed: true, w, h, ox: w / 2, oy: h / 2, cx: left + w / 2, cy: top + h / 2, angle: 0 };
  }
  if (!suelta) return enSuLugar && { area, ghost: true, ...fit(mark, area, { w: RATIO, h: 1, ox: RATIO / 2, oy: 0.5 }) };
  const [ox, oy] = doc.defaultView.getComputedStyle(suelta).transformOrigin.split(' ').map(parseFloat);
  const caja = { w: suelta.offsetWidth, h: suelta.offsetHeight, ox, oy };
  suelta.dataset.css ??= suelta.style.cssText;
  suelta.style.cssText = suelta.dataset.css;
  if (suelta.dataset.mark === markKey(mark)) {
    // Tal como la dibujó el ERP: la caja girada tiene su mismo centro.
    const r = suelta.getBoundingClientRect();
    const [dx, dy] = girar(caja.w / 2 - ox, caja.h / 2 - oy, mark.angle);
    return { area, ...caja, k: 1, angle: mark.angle, cx: r.left + r.width / 2 - dx, cy: r.top + r.height / 2 - dy };
  }
  const g = fit(mark, area, caja);
  Object.assign(suelta.style, {
    margin: 0, left: 0, top: 0, transform: `translate(${g.cx - area.x - ox}px, ${g.cy - area.y - oy}px) rotate(${g.angle}deg) scale(${g.k})`,
  });
  return { area, ...g };
}
