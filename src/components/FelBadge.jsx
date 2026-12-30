// En qué está la cuenta de una empresa con su certificador FEL.
import React from 'react';
import { useTranslation } from 'react-i18next';
import { felState, invoiceMode } from '../lib/fel.js';

const CLASS = { none: 'neutral', incomplete: 'warning', nit: 'warning', ready: 'success' };

export default function FelBadge({ fel }) {
  const { t } = useTranslation();
  const state = felState(fel);
  const mode = state === 'ready' ? invoiceMode(fel) : 'simulated';
  if (mode === 'live') return <span className="badge-m3 success">{t('fel.mode.live', 'Facturas reales')}</span>;
  if (mode === 'test') return <span className="badge-m3 warning">{t('fel.mode.test', 'Facturas de prueba')}</span>;
  const label = {
    none: t('fel.state.none', 'Sin certificador'),
    incomplete: t('fel.state.incomplete', 'Faltan credenciales'),
    nit: t('fel.state.nit', 'Falta un NIT válido'),
    ready: t('fel.state.ready', 'Configurado'),
  };
  return <span className={`badge-m3 ${CLASS[state]}`}>{label[state]}</span>;
}
