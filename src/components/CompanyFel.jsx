// Sección «Certificador FEL» de la ficha: con quién certifica la empresa, con
// qué cuenta entra, qué le falta para usarla y si sus facturas salen de verdad.
import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import Button from './Button.jsx';
import Icon from './Icon.jsx';
import FelBadge from './FelBadge.jsx';
import CompanyFelDialog from './CompanyFelDialog.jsx';
import FelInvoicesDialog from './FelInvoicesDialog.jsx';
import { useToast } from './Toast.jsx';
import { useEnvironmentLabel, useFelTest, useIsrPhrase } from '../hooks/useFel.js';
import { canManageFel, canTestFel, getCompanyFel, getFelCertifiers, saveCompanyFel } from '../api/platform.js';
import { felState, invoiceMode } from '../lib/fel.js';
import { fmtDateTime } from '../lib/fmt.js';

export default function CompanyFel({ company, operator }) {
  const { t } = useTranslation();
  const toast = useToast();
  const ambiente = useEnvironmentLabel();
  const { testing, test } = useFelTest();
  const [fel, setFel] = useState(null);
  const [catalog, setCatalog] = useState(null);
  const [error, setError] = useState(null);
  const [abierto, setAbierto] = useState(null);   // 'cuenta' | 'facturas'
  const frase = useIsrPhrase();

  // `company` cambia al guardar su plan o su estado: de ahí sale si tiene FEL.
  const cargar = useCallback(() => {
    setError(null);
    Promise.all([getCompanyFel(company.id), getFelCertifiers()])
      .then(([f, c]) => { setFel(f); setCatalog(c); })
      .catch(setError);
  }, [company]);
  useEffect(() => { cargar(); }, [cargar]);

  if (error) {
    return (
      <div className="empty" role="alert">
        <p className="field-error">{error.message}</p>
        <Button variant="ghost" icon="refresh" onClick={cargar}>{t('common.retry', 'Reintentar')}</Button>
      </div>
    );
  }
  if (!fel || !catalog) return <p className="page-sub">{t('common.loading', 'Cargando…')}</p>;

  const guardar = async (datos) => {
    const nuevo = await saveCompanyFel(company.id, datos);
    setFel(nuevo);
    setAbierto(null);
    toast(nuevo.certifier ? t('fel.saved', 'Certificador guardado') : t('fel.companyRemoved', 'Certificador quitado'), 'success');
  };
  const guardarFacturas = async (datos) => {
    const nuevo = await saveCompanyFel(company.id, datos);
    setFel(nuevo);
    setAbierto(null);
    toast({
      simulated: t('fel.nowSimulated', 'Guardado. Las facturas siguen simuladas.'),
      test: t('fel.nowTest', 'Guardado. Las ventas nuevas se certifican en pruebas.'),
      live: t('fel.nowLive', 'Guardado. Las ventas nuevas emiten facturas reales.'),
    }[invoiceMode(nuevo)], 'success');
  };
  const estado = felState(fel);
  const editable = canManageFel(operator) && company.status !== 'cancelled';

  return (
    <>
      <div className="subscription-head">
        <div className="certifier-head">
          {fel.certifier && <span className="subsection-title">{fel.certifier.name}</span>}
          <FelBadge fel={fel} />
        </div>
        <div className="certifier-actions">
          {estado === 'ready' && canTestFel(operator) && (
            <Button size="sm" variant="ghost" icon="bolt" disabled={testing != null} onClick={() => test(company.id)}>
              {testing ? t('fel.testing', 'Probando…') : t('fel.test', 'Probar conexión')}
            </Button>
          )}
          {editable && (
            <Button size="sm" icon="edit" onClick={() => setAbierto('cuenta')}>
              {fel.certifier ? t('fel.change', 'Cambiar') : t('fel.assign', 'Asignar')}
            </Button>
          )}
        </div>
      </div>

      {!fel.moduleEnabled && (
        <div className="cfg-note warn"><Icon name="info" size={16} />
          {t('fel.noModule', 'Su plan no incluye Facturación FEL: mientras no lo tenga, el ERP no usará el certificador.')}
        </div>
      )}
      {estado === 'nit' && (
        <div className="cfg-note warn"><Icon name="info" size={16} />
          {t('fel.nitHelp', 'Sin un NIT válido no puede entrar al certificador. Se corrige en el ERP, en Configuración → Empresa.')}
        </div>
      )}

      {fel.certifier ? (
        <dl className="kv-list">
          <dt>{t('fel.environment', 'Ambiente')}</dt><dd>{ambiente(fel.environment)}</dd>
          <dt>{t('fel.username', 'Usuario')}</dt><dd className="mono">{fel.username || '—'}</dd>
          <dt>{t('fel.password', 'Contraseña')}</dt><dd>{fel.hasPassword ? t('fel.passwordSaved', 'Guardada') : '—'}</dd>
          <dt>{t('fel.issuerNit', 'NIT con que entra')}</dt><dd className="mono">{fel.issuerNit || '—'}</dd>
          {fel.updatedAt && <><dt>{t('fel.lastChange', 'Último cambio')}</dt><dd>{fmtDateTime(fel.updatedAt)} · {fel.updatedBy}</dd></>}
        </dl>
      ) : (
        <p className="field-hint">{t('fel.noneHint', 'El ERP no puede consultar el nombre de un NIT en esta empresa.')}</p>
      )}

      {/* Un ERP anterior no manda `certify`: todavía no sabe certificar. */}
      {fel.certifier && fel.certify != null && (
        <div className="fel-invoices">
          <div className="subscription-head">
            <span className="subsection-title">{t('fel.invoices', 'Facturas')}</span>
            {editable && (
              <Button size="sm" icon="edit" variant={fel.certify ? undefined : 'accent'} disabled={estado !== 'ready'} onClick={() => setAbierto('facturas')}>
                {fel.certify ? t('fel.invoicesEdit', 'Configurar') : t('fel.invoicesActivate', 'Activar')}
              </Button>
            )}
          </div>
          <p className="field-hint">
            {{
              simulated: estado === 'ready'
                ? t('fel.modeHint.simulated', 'Simuladas: el ERP genera la autorización y no llegan a la SAT.')
                : t('fel.modeHint.incomplete', 'Simuladas. Para activarlas, primero completa la cuenta de arriba.'),
              test: t('fel.modeHint.test', 'Salen al ambiente de pruebas del certificador: no tienen validez fiscal.'),
              live: t('fel.modeHint.live', 'Salen a la SAT con validez fiscal.'),
            }[invoiceMode(fel)]}
          </p>
          {fel.pendingDocuments > 0 && (
            <div className="cfg-note warn"><Icon name="info" size={16} />
              {t('fel.pendingN', '{{count}} facturas por certificar. Se resuelven en el ERP, en Facturación; mientras tanto no se puede cambiar de cuenta.', { count: fel.pendingDocuments })}
            </div>
          )}
          {fel.issuer?.name && (
            <dl className="kv-list">
              <dt>{t('fel.issuer.name', 'Nombre ante la SAT')}</dt><dd>{fel.issuer.name}</dd>
              <dt>{t('fel.issuer.isr', 'Cómo paga el ISR')}</dt><dd>{frase(fel.issuer.isrPhrase)}</dd>
              <dt>{t('fel.issuer.establishment', 'Establecimiento')}</dt>
              <dd>{[fel.issuer.establishmentCode, fel.issuer.establishmentName].filter(Boolean).join(' · ') || '—'}</dd>
            </dl>
          )}
        </div>
      )}

      {abierto === 'cuenta' && (
        <CompanyFelDialog fel={fel} certifiers={catalog.certifiers} keyReady={catalog.credentialsKeyReady}
          onClose={() => setAbierto(null)} onSubmit={guardar} />
      )}
      {abierto === 'facturas' && <FelInvoicesDialog fel={fel} onClose={() => setAbierto(null)} onSubmit={guardarFacturas} />}
    </>
  );
}
