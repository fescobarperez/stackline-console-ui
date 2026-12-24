// Certificadores FEL: los que el ERP sabe llamar y cuál usa cada empresa, con su
// ambiente y su cuenta. Lo de una sola empresa también está en su ficha.
import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import Button from '../components/Button.jsx';
import Icon from '../components/Icon.jsx';
import DataTable from '../components/DataTable.jsx';
import Section from '../components/SectionPanel.jsx';
import StatusBadge from '../components/StatusBadge.jsx';
import FelBadge from '../components/FelBadge.jsx';
import CertifierDialog from '../components/CertifierDialog.jsx';
import CompanyFelDialog from '../components/CompanyFelDialog.jsx';
import { useToast } from '../components/Toast.jsx';
import { useEnvironmentLabel, useFelTest } from '../hooks/useFel.js';
import {
  canManageFel, canTestFel, createCertifier, getFelCertifiers, listFelCompanies, saveCompanyFel, updateCertifier,
} from '../api/platform.js';
import { felState } from '../lib/fel.js';

export default function Certifiers({ session }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const toast = useToast();
  const ambiente = useEnvironmentLabel();
  const { testing, test } = useFelTest();
  const owner = canManageFel(session.operator);
  const [catalog, setCatalog] = useState(null);
  const [companies, setCompanies] = useState([]);
  const [error, setError] = useState(null);
  const [dlg, setDlg] = useState(null); // { certifier } | { newCertifier } | { company }

  const cargar = useCallback(() => {
    setError(null);
    Promise.all([getFelCertifiers(), listFelCompanies()])
      .then(([c, e]) => { setCatalog(c); setCompanies(e); })
      .catch(setError);
  }, []);
  useEffect(() => { cargar(); }, [cargar]);

  const guardarCertificador = async (datos) => {
    if (dlg.newCertifier) await createCertifier(datos); else await updateCertifier(dlg.certifier.id, datos);
    setDlg(null);
    cargar();
    toast(t('fel.saved', 'Certificador guardado'), 'success');
  };
  const guardarEmpresa = async (datos) => {
    const nuevo = await saveCompanyFel(dlg.company.companyId, datos);
    setDlg(null);
    cargar();
    toast(nuevo.certifier ? t('fel.saved', 'Certificador guardado') : t('fel.companyRemoved', 'Certificador quitado'), 'success');
  };

  const columns = [
    {
      key: 'companyName', header: t('companies.company', 'Empresa'), sortable: true, card: 'title',
      render: (r) => (
        <div>
          <div style={{ fontWeight: 500 }}>{r.companyName}</div>
          <div className="mono muted body-small">{r.companyCode}</div>
        </div>
      ),
    },
    { key: 'companyStatus', header: t('companies.status', 'Estado'), sortable: true, render: (r) => <StatusBadge status={r.companyStatus} /> },
    {
      key: 'certifier', header: t('fel.certifier', 'Certificador'), sortable: true, sortValue: (r) => r.certifier?.name || '',
      render: (r) => (r.certifier ? `${r.certifier.name} · ${ambiente(r.environment)}` : '—'),
    },
    { key: 'username', header: t('fel.username', 'Usuario'), mono: true, hideOnTablet: true, render: (r) => r.username || '—' },
    {
      key: 'state', header: t('fel.account', 'Cuenta'), sortable: true, sortValue: felState, card: 'badge',
      render: (r) => (
        <span className="perm-badges">
          <FelBadge fel={r} />
          {!r.moduleEnabled && <span className="badge-m3 neutral">{t('fel.noModuleShort', 'Sin FEL en su plan')}</span>}
        </span>
      ),
    },
  ];
  const acciones = (r) => (
    <>
      {felState(r) === 'ready' && (
        <Button size="sm" variant="ghost" icon="bolt" disabled={testing != null} onClick={() => test(r.companyId)}>
          {testing === r.companyId ? t('fel.testing', 'Probando…') : t('fel.testShort', 'Probar')}
        </Button>
      )}
      {owner && (
        <Button size="sm" variant="ghost" icon="edit" onClick={() => setDlg({ company: r })}>
          {r.certifier ? t('fel.change', 'Cambiar') : t('fel.assign', 'Asignar')}
        </Button>
      )}
    </>
  );

  return (
    <div className="page certifier-page" style={{ maxWidth: 1100 }}>
      <div className="page-head">
        <div>
          <h1 className="page-title">{t('fel.title', 'Certificadores FEL')}</h1>
          <div className="page-sub">{t('fel.subtitle', 'Con quién certifica cada empresa sus documentos electrónicos y con qué cuenta.')}</div>
        </div>
      </div>

      {error && !catalog && (
        <div className="section-card empty" role="alert">
          <p className="field-error">{error.message}</p>
          <Button variant="ghost" icon="refresh" onClick={cargar}>{t('common.retry', 'Reintentar')}</Button>
        </div>
      )}
      {!catalog && !error && <p className="page-sub">{t('common.loading', 'Cargando…')}</p>}
      {error && catalog && <p className="field-error" role="alert">{error.message}</p>}

      {catalog && (
        <>
          <div className="cfg-note info"><Icon name="info" size={16} />
            {t('fel.onlyNit', 'Por ahora el certificador solo se usa para consultar el nombre de un NIT. La certificación de documentos sigue simulada en todas las empresas.')}
          </div>
          {!catalog.credentialsKeyReady && (
            <div className="cfg-note warn"><Icon name="alert" size={16} />
              {t('fel.noKey', 'El servidor no tiene CREDENTIALS_KEY: se puede asignar un certificador, pero no guardar su contraseña.')}
            </div>
          )}

          <Section title={t('fel.certifiers', 'Certificadores')}
            description={t('fel.certifiersHint', 'Los que el ERP sabe llamar, con la dirección de cada ambiente. Las credenciales son de cada empresa.')}
            action={owner && <Button icon="plus" onClick={() => setDlg({ newCertifier: true })}>{t('fel.new', 'Nuevo certificador')}</Button>}>
            <div className="section-card" style={{ marginTop: 8 }}>
              {catalog.certifiers.length === 0
                ? <p className="field-hint">{t('fel.empty', 'Todavía no hay certificadores registrados.')}</p>
                : (
                  <ul className="provider-list">
                    {catalog.certifiers.map((c) => (
                      <li key={c.id}>
                        <span className="provider-name">{c.name}</span>
                        <span className="badge-m3 neutral">{t('fel.companiesN', '{{count}} empresas', { count: c.companiesCount })}</span>
                        {!c.active && <span className="badge-m3 warning">{t('fel.inactive', 'Inactivo')}</span>}
                        {owner && <Button size="sm" variant="ghost" icon="edit" onClick={() => setDlg({ certifier: c })}>{t('common.edit', 'Editar')}</Button>}
                      </li>
                    ))}
                  </ul>
                )}
            </div>
          </Section>

          <Section title={t('companies.title', 'Empresas')}
            description={t('fel.companiesHint', 'Las que tienen Facturación FEL en su plan o ya tienen un certificador.')}>
            <DataTable
              rowKey={(r) => r.companyId}
              columns={columns}
              rows={companies}
              defaultSort={{ key: 'companyName', dir: 'asc' }}
              actions={owner || canTestFel(session.operator) ? acciones : null}
              onRowClick={(r) => navigate(`/empresas/${r.companyId}`)}
              cards="tablet"
              pageSize={25}
              empty={t('fel.companiesEmpty', 'Ninguna empresa tiene Facturación FEL en su plan.')}
              emptyIcon="apartment"
            />
          </Section>
        </>
      )}

      {(dlg?.certifier || dlg?.newCertifier) && (
        <CertifierDialog certifier={dlg.certifier || null} codes={catalog.certifierCodes} existing={catalog.certifiers}
          onClose={() => setDlg(null)} onSubmit={guardarCertificador} />
      )}
      {dlg?.company && (
        <CompanyFelDialog fel={dlg.company} certifiers={catalog.certifiers} keyReady={catalog.credentialsKeyReady}
          onClose={() => setDlg(null)} onSubmit={guardarEmpresa} />
      )}
    </div>
  );
}
