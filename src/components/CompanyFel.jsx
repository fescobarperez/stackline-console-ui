// Sección «Certificador FEL» de la ficha: con quién certifica la empresa, con
// qué cuenta entra y qué le falta para usarla.
import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import Button from './Button.jsx';
import Icon from './Icon.jsx';
import FelBadge from './FelBadge.jsx';
import CompanyFelDialog from './CompanyFelDialog.jsx';
import { useToast } from './Toast.jsx';
import { useEnvironmentLabel, useFelTest } from '../hooks/useFel.js';
import { canManageFel, canTestFel, getCompanyFel, getFelCertifiers, saveCompanyFel } from '../api/platform.js';
import { felState } from '../lib/fel.js';
import { fmtDateTime } from '../lib/fmt.js';

export default function CompanyFel({ company, operator }) {
  const { t } = useTranslation();
  const toast = useToast();
  const ambiente = useEnvironmentLabel();
  const { testing, test } = useFelTest();
  const [fel, setFel] = useState(null);
  const [catalog, setCatalog] = useState(null);
  const [error, setError] = useState(null);
  const [abierto, setAbierto] = useState(false);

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
    setAbierto(false);
    toast(nuevo.certifier ? t('fel.saved', 'Certificador guardado') : t('fel.companyRemoved', 'Certificador quitado'), 'success');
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
            <Button size="sm" icon="edit" onClick={() => setAbierto(true)}>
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

      {abierto && (
        <CompanyFelDialog fel={fel} certifiers={catalog.certifiers} keyReady={catalog.credentialsKeyReady}
          onClose={() => setAbierto(false)} onSubmit={guardar} />
      )}
    </>
  );
}
