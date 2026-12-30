// Una factura dibujada por el ERP, en su papel y a escala. Va en un marco porque
// es una página aparte, con sus propios estilos y sin permiso de ejecutar nada.
import React, { useLayoutEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import InvoiceStamp from './InvoiceStamp.jsx';
import { paperSize } from '../lib/invoiceDesigns.js';

/**
 * `thumb`: miniatura que solo se mira. Sin ella la factura se ve entera, tan grande como quepa.
 * `stamp` `{ mark, onChange }`: deja mover «ANULADA» sobre la factura.
 */
export default function InvoicePaper({ html, paper, thumb = false, stamp = null }) {
  const { t } = useTranslation();
  const caja = useRef(null);
  const marco = useRef(null);
  const { width, height = 0 } = paperSize(paper);
  const [ancho, setAncho] = useState(width);
  const [alto, setAlto] = useState(height || 420);
  const [cargas, setCargas] = useState(0);

  useLayoutEffect(() => {
    const medir = () => setAncho(caja.current?.clientWidth || width);
    medir();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const ojo = new ResizeObserver(medir);
    ojo.observe(caja.current);
    return () => ojo.disconnect();
  }, [width]);

  const ajustar = () => {
    const pagina = marco.current?.contentDocument?.documentElement;
    // Una venta corta no encoge la hoja: se ve el papel completo.
    if (pagina) setAlto(Math.max(Math.ceil(pagina.getBoundingClientRect().height), height));
    setCargas((n) => n + 1);
  };
  // La miniatura de un rollo no lo estira a todo el ancho: se vería más grande que una carta.
  const escala = Math.min(1, ancho / width, thumb ? (paper === 'roll_80' ? 0.5 : 1) : 1);

  // Las medidas van como atributos: global.css le pone tope al ancho escrito en `style`
  // en pantallas chicas, y la factura saldría cortada.
  return (
    <div ref={caja} className={`invoice-paper${thumb ? ' thumb' : ''}`} aria-hidden={thumb || undefined}>
      <div className="invoice-sheet" style={{ width: width * escala, height: alto * escala }}>
        <div className="invoice-sheet-page">
          <iframe ref={marco} title={t('inv.preview', 'Vista previa')} srcDoc={html} sandbox="allow-same-origin" onLoad={ajustar}
            tabIndex={thumb ? -1 : undefined} loading={thumb ? 'lazy' : undefined}
            width={width} height={alto} style={{ transform: `scale(${escala})` }} />
        </div>
        {stamp && cargas > 0 && <InvoiceStamp frame={marco} load={cargas} scale={escala} paper={paper} {...stamp} />}
      </div>
    </div>
  );
}
