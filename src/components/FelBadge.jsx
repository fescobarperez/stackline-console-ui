// En qué está la cuenta de una empresa con su certificador FEL.
import React from 'react';
import { useTranslation } from 'react-i18next';
import { felState } from '../lib/fel.js';

const CLASS = { none: 'neutral', incomplete: 'warning', nit: 'warning', ready: 'success' };

export default function FelBadge({ fel }) {
  const { t } = useTranslation();
  const state = felState(fel);
  const label = {
    none: t('fel.state.none', 'Sin certificador'),
    incomplete: t('fel.state.incomplete', 'Faltan credenciales'),
    nit: t('fel.state.nit', 'Falta un NIT válido'),
    ready: t('fel.state.ready', 'Configurado'),
  };
  return <span className={`badge-m3 ${CLASS[state]}`}>{label[state]}</span>;
}
