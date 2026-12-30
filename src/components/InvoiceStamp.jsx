// Lo que se arrastra encima de «ANULADA» en la vista previa: la caja la mueve,
// las esquinas cambian su tamaño y el punto de arriba la gira. Con el teclado se
// mueve con las flechas; el tamaño y el giro también están en el formulario.
import React, { useLayoutEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { markKey, moveTo, newMark, placeStamp, resizeTo, rotateTo } from '../lib/invoiceStamp.js';

const FLECHAS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
/** Un clic con el pulso flojo no la saca de su lugar. */
const ARRANQUE = 4;

/** `load` cambia cada vez que llega otra factura al marco; `mark` null: en su lugar. */
export default function InvoiceStamp({ frame, load, scale, paper, mark, onChange }) {
  const { t } = useTranslation();
  const caja = useRef(null);
  const arrastre = useRef(null);
  const [moviendo, setMoviendo] = useState(null);
  const [g, setG] = useState(null);
  const actual = moviendo || mark || null;
  const clave = markKey(actual);
  useLayoutEffect(() => {
    const doc = frame.current?.contentDocument;
    setG(doc?.body ? placeStamp(doc, paper, actual) : null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [frame, load, paper, clave]);
  if (!g) return null;

  /** Sacada de su lugar, empieza con su tamaño de siempre donde esté. */
  const suelta = () => actual || moveTo(newMark(paper), g.area, { w: 0, h: 0, ox: 0, oy: 0 }, g.cx, g.cy);
  const enPapel = (e) => {
    const hoja = caja.current.parentElement.getBoundingClientRect();
    return [(e.clientX - hoja.left) / scale, (e.clientY - hoja.top) / scale];
  };
  const tomar = (que) => (e) => {
    if (e.button) return;
    e.stopPropagation();
    e.preventDefault();
    caja.current.focus({ preventScroll: true });
    caja.current.setPointerCapture(e.pointerId);
    const [x, y] = enPapel(e);
    // Desde su lugar el recuadro es de todo el ancho: suelta queda bajo el dedo.
    arrastre.current = { que, x, y, dx: g.fixed ? 0 : x - g.cx, dy: g.fixed ? 0 : y - g.cy };
  };
  const mover = (e) => {
    const a = arrastre.current;
    if (!a) return;
    const [x, y] = enPapel(e);
    if (!moviendo && Math.hypot(x - a.x, y - a.y) * scale < ARRANQUE) return;
    const m = suelta();
    if (a.que === 'size') setMoviendo(resizeTo(m, g.area, g, paper, x, y));
    else if (a.que === 'angle') setMoviendo(rotateTo(m, g, x, y));
    else setMoviendo(moveTo(m, g.area, g.fixed ? { w: 0, h: 0, ox: 0, oy: 0 } : g, x - a.dx, y - a.dy));
  };
  const soltar = () => {
    // Al estirarla o girarla en una orilla se corrió para caber: se guarda donde quedó.
    if (arrastre.current && moviendo) onChange(moveTo(moviendo, g.area, g, g.cx, g.cy));
    arrastre.current = null;
    setMoviendo(null);
  };
  const cancelar = () => { arrastre.current = null; setMoviendo(null); };
  const teclas = (e) => {
    const paso = FLECHAS[e.key];
    if (!paso) return;
    e.preventDefault();
    const n = (e.shiftKey ? 5 : 1) / 100;
    const m = suelta();
    onChange(moveTo(m, g.area, g.fixed ? { w: 0, h: 0, ox: 0, oy: 0 } : g, g.cx + paso[0] * n * g.area.w, g.cy + paso[1] * n * g.area.h));
  };

  const nombre = t('inv.void.handle', 'Aviso «ANULADA»: arrástralo o muévelo con las flechas');
  return (
    <div ref={caja} className={`invoice-stamp${moviendo ? ' moving' : ''}`} role="group" tabIndex={0} aria-label={nombre} title={g.fixed ? nombre : undefined}
      onPointerDown={tomar('move')} onPointerMove={mover} onPointerUp={soltar} onPointerCancel={cancelar} onKeyDown={teclas}
      style={{
        left: (g.cx - g.ox) * scale, top: (g.cy - g.oy) * scale, width: g.w * scale, height: g.h * scale,
        transformOrigin: `${g.ox * scale}px ${g.oy * scale}px`, transform: `rotate(${g.angle}deg)`,
      }}>
      {g.ghost && <svg viewBox="0 0 62 15" aria-hidden="true"><text x="31" y="11.2" textAnchor="middle" textLength="55">ANULADA</text></svg>}
      {!g.fixed && (
        <>
          <span className="invoice-stamp-turn" onPointerDown={tomar('angle')} />
          {['nw', 'ne', 'sw', 'se'].map((k) => <span key={k} className={`invoice-stamp-corner ${k}`} onPointerDown={tomar('size')} />)}
        </>
      )}
    </div>
  );
}
