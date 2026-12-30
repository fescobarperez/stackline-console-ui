// Pasar a producción emite facturas que cuentan ante la SAT: se confirma aparte.
import React from 'react';
import { useTranslation } from 'react-i18next';

export default function FelLiveConfirm({ name, checked, onChange }) {
  const { t } = useTranslation();
  return (
    <label className="cfg-note warn fel-live">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span>{t('fel.liveConfirm', 'Entiendo que, desde que guarde, cada venta de {{name}} emite una factura real ante la SAT.', { name })}</span>
    </label>
  );
}
