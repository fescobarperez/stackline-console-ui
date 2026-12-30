// Sección «Establecimientos y sucursales» de la ficha. Los establecimientos se
// registran aquí, como están en el RTU; cuál usa cada sucursal se elige en el ERP.
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import Button from './Button.jsx';
import EstablishmentDialog from './EstablishmentDialog.jsx';
import { useToast } from './Toast.jsx';
import { can, createEstablishment, updateEstablishment } from '../api/platform.js';

const nombre = (e) => `#${e.satCode} · ${e.commercialName}`;
const incompleto = (e) => ['commercialName', 'address', 'postalCode', 'municipality', 'department'].some((k) => !e[k]);

export default function CompanyEstablishments({ company, operator, onChanged }) {
  const { t } = useTranslation();
  const toast = useToast();
  const [editando, setEditando] = useState(null); // 'nuevo' | establecimiento
  const editable = can.edit(operator) && company.status !== 'cancelled';
  const { establishments, branches } = company;
  const suyo = (b) => establishments.find((e) => e.id === b.establishmentId);

  const guardar = async (datos) => {
    if (editando === 'nuevo') await createEstablishment(company.id, datos);
    else await updateEstablishment(company.id, editando.id, datos);
    setEditando(null);
    toast(t('est.saved', 'Establecimiento guardado'), 'success');
    onChanged();
  };

  return (
    <>
      <div className="subsection-heading">
        <div>
          <h3 className="subsection-title">{t('est.title', 'Establecimientos ante la SAT')}</h3>
          <div className="section-description">{t('est.hint', 'Los locales que están en su RTU. En producción, cada sucursal factura con el suyo.')}</div>
        </div>
        {editable && <Button size="sm" icon="plus" onClick={() => setEditando('nuevo')}>{t('est.add', 'Agregar')}</Button>}
      </div>
      {establishments.length === 0
        ? <p className="field-hint">{t('est.empty', 'Todavía no hay ninguno: todas facturan con el de Certificador FEL.')}</p>
        : (
          <table className="data-table tbl-stack">
            <thead><tr>
              <th>{t('fel.issuer.establishment', 'Establecimiento')}</th>
              <th>{t('create.address', 'Dirección')}</th>
              <th />
            </tr></thead>
            <tbody>
              {establishments.map((e) => (
                <tr key={e.id}>
                  <td className="stack-title">{nombre(e)}</td>
                  <td>
                    {[e.address, e.municipality, e.department, e.postalCode].filter(Boolean).join(', ') || '—'}
                    {incompleto(e) && <> <span className="badge-m3 warning">{t('est.incomplete', 'Faltan datos')}</span></>}
                  </td>
                  <td className="stack-actions est-actions">
                    {editable && (
                      <Button size="sm" variant="ghost" icon="edit" onClick={() => setEditando(e)}
                        aria-label={t('est.editName', 'Editar {{name}}', { name: nombre(e) })}>{t('common.edit', 'Editar')}</Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

      <div className="subsection est-branches">
        <div className="subsection-heading">
          <div>
            <h3 className="subsection-title">{t('est.branches', 'Sucursales')}</h3>
            <div className="section-description">{t('est.branchesHint', 'Su administrador las crea en el ERP y les elige el establecimiento en Mantenimientos → Administración.')}</div>
          </div>
        </div>
        <table className="data-table tbl-stack">
          <thead><tr>
            <th>{t('detail.branch', 'Sucursal')}</th>
            <th>{t('est.billsWith', 'Factura con')}</th>
            <th>{t('create.address', 'Dirección')}</th>
            <th>{t('companies.status', 'Estado')}</th>
          </tr></thead>
          <tbody>
            {branches.map((b) => (
              <tr key={b.id}>
                <td className="stack-title">{b.name}</td>
                <td>{suyo(b) ? nombre(suyo(b)) : t('est.fallback', 'El de Certificador FEL')}</td>
                <td>{b.address || suyo(b)?.address || '—'}</td>
                <td>{b.status === 'active' ? t('status.active', 'Activa') : b.status}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {editando && (
        <EstablishmentDialog establishment={editando === 'nuevo' ? null : editando} onClose={() => setEditando(null)} onSubmit={guardar} />
      )}
    </>
  );
}
