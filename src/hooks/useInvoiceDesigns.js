// Diseños de factura: los nombres que ve el operador y la vista previa, que
// comparten el catálogo, el editor y la ficha de la empresa.
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { previewInvoiceDesign } from '../api/platform.js';

export function useInvoiceLabels() {
  const { t } = useTranslation();
  const de = (nombres) => (k) => nombres[k] || k;
  return {
    paper: de({
      roll_80: t('inv.paper.roll_80', 'Rollo 80 mm'),
      half_letter: t('inv.paper.half_letter', 'Media carta'),
      letter: t('inv.paper.letter', 'Carta'),
    }),
    base: de({
      classic: t('inv.base.classic', 'Clásica'),
      modern: t('inv.base.modern', 'Moderna'),
      band: t('inv.base.band', 'Con franja de color'),
    }),
    area: de({
      pos: t('inv.area.pos', 'Punto de venta'),
      salud: t('inv.area.salud', 'Salud'),
      proyectos: t('inv.area.proyectos', 'Proyectos'),
    }),
    sample: de({
      normal: t('inv.sample.normal', 'Venta normal'),
      long: t('inv.sample.long', 'Muchos productos'),
      note: t('inv.sample.note', 'Nota de crédito'),
      voided: t('inv.sample.voided', 'Anulada'),
      pending: t('inv.sample.pending', 'En proceso'),
    }),
  };
}

/** Lo que tarda en pedirse otra vez: arrastrar el color o escribir no manda una petición por cada paso. */
const ESPERA = 200;

/**
 * La factura de ejemplo con `style`. Mientras llega la nueva se queda la anterior,
 * y una respuesta que llega tarde se descarta.
 */
export function useInvoicePreview(style, sample) {
  const [estado, setEstado] = useState({ html: null, error: null });
  const [intento, setIntento] = useState(0);
  const pedido = style ? JSON.stringify(style) : null;
  useEffect(() => {
    if (!pedido) return undefined;
    let vigente = true;
    const reloj = setTimeout(async () => {
      try {
        const html = await previewInvoiceDesign(JSON.parse(pedido), sample);
        if (vigente) setEstado({ html, error: null });
      } catch (error) {
        if (vigente) setEstado((e) => ({ ...e, error }));
      }
    }, ESPERA);
    return () => { vigente = false; clearTimeout(reloj); };
  }, [pedido, sample, intento]);
  return { ...estado, retry: useCallback(() => setIntento((n) => n + 1), []) };
}
