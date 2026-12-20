// Sección «Permisos del rol» de la ficha: en qué modo hace cumplir el ERP los
// permisos del rol de cada usuario (auditar o aplicar) y qué negó o habría
// negado. Sirve para corregir roles antes de pasar una empresa a «Aplicar».
import React, { useCallback, useEffect, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import DataTable from './DataTable.jsx';
import { useToast } from './Toast.jsx';
import { useConfirm } from './ConfirmDialog.jsx';
import { getPermissionMode, savePermissionMode, listPermissionDenials, canManagePermissions } from '../api/platform.js';
import { fmtAgo, fmtInt } from '../lib/fmt.js';
import { DENIAL_DAYS, denialKey, needsConfirm, operationOf, totalHits } from '../lib/permissions.js';

export default function CompanyPermissions({ company, operator }) {
  const { t } = useTranslation();
  const toast = useToast();
  const confirm = useConfirm();
  const idModo = useId();
  const idDias = useId();
  const [modo, setModo] = useState(null);
  const [dias, setDias] = useState(7);
  const [filas, setFilas] = useState(null);
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    getPermissionMode(company.id).then(setModo).catch((e) => toast(e.message, 'danger'));
  }, [company.id, toast]);

  const cargarFilas = useCallback(() => {
    setFilas(null);
    listPermissionDenials(company.id, dias).then(setFilas).catch((e) => {
      setFilas([]);
      toast(e.message, 'danger');
    });
  }, [company.id, dias, toast]);
  useEffect(() => { cargarFilas(); }, [cargarFilas]);

  if (!modo) return <p className="page-sub">{t('common.loading', 'Cargando…')}</p>;

  const nombre = { audit: t('perm.mode.audit', 'Auditar'), enforce: t('perm.mode.enforce', 'Aplicar') };
  const explica = {
    audit: t('perm.explain.audit', 'El ERP deja pasar todo y anota lo que el rol de cada usuario no permitía.'),
    enforce: t('perm.explain.enforce', 'El ERP rechaza lo que el rol de cada usuario no permite, también cuando lo pide TINO.'),
  };
  const editable = canManagePermissions(operator) && company.status !== 'cancelled';

  const cambiar = async (valor) => {
    const nuevo = valor || null;
    if (nuevo === modo.mode) return;
    if (needsConfirm(modo.effectiveMode, nuevo, modo.defaultMode)) {
      let semana;
      try {
        semana = totalHits(await listPermissionDenials(company.id, 7));
      } catch (e) {
        toast(e.message, 'danger');
        return;
      }
      const ok = await confirm({
        title: t('perm.confirmTitle', '¿Aplicar los permisos en {{name}}?', { name: company.name }),
        message: semana > 0
          ? t('perm.confirmDenials', 'En los últimos 7 días se habrían negado {{count}} operaciones. Desde ahora el ERP las rechazará: conviene corregir esos roles antes.', { count: semana })
          : t('perm.confirmClean', 'No hubo operaciones negadas en los últimos 7 días. Desde ahora el ERP rechazará lo que el rol de cada usuario no permita.'),
        confirmLabel: t('perm.confirmApply', 'Aplicar'),
        cancelLabel: t('common.cancel', 'Cancelar'),
        danger: semana > 0,
      });
      if (!ok) return;
    }
    setGuardando(true);
    try {
      setModo(await savePermissionMode(company.id, nuevo));
      toast(t('perm.saved', 'Modo de permisos actualizado'), 'success');
    } catch (e) {
      toast(e.message, 'danger');
    } finally {
      setGuardando(false);
    }
  };

  const total = filas ? totalHits(filas) : 0;
  const columnas = [
    { key: 'role', header: t('perm.col.role', 'Rol'), card: 'title',
      render: (d) => d.roleName || <span className="muted">{t('perm.noRole', 'Sin rol')}</span> },
    { key: 'operation', header: t('perm.col.operation', 'Operación'), card: 'subtitle',
      render: (d) => (
        <>
          <span className="mono">{operationOf(d)}</span>
          {d.lastPath && !operationOf(d).endsWith(` ${d.lastPath}`) && <div className="body-small muted mono">{d.lastPath}</div>}
        </>
      ) },
    { key: 'required', header: t('perm.col.required', 'Habría bastado'),
      render: (d) => (
        <span className="perm-required">
          {(d.requiredLabels.length ? d.requiredLabels : d.required).map((p, i) => (
            <span key={p}>
              {i > 0 && <span className="muted">{` ${t('perm.or', 'o')} `}</span>}
              {i === 0 ? <strong>{p}</strong> : p}
            </span>
          ))}
        </span>
      ) },
    { key: 'hits', header: t('perm.col.hits', 'Veces'), align: 'right',
      render: (d) => fmtInt(d.hits) },
    { key: 'last', header: t('perm.col.last', 'Última vez'), hideOnTablet: true,
      render: (d) => [d.lastUser, fmtAgo(d.lastAt)].filter(Boolean).join(' · ') },
    { key: 'state', header: t('perm.col.state', 'Estado'), card: 'badge',
      render: (d) => (
        <span className="perm-badges">
          {d.enforced
            ? <span className="badge-m3 error">{t('perm.denied', 'Negado')}</span>
            : <span className="badge-m3 warning">{t('perm.logged', 'Solo anotado')}</span>}
          {d.viaAgent && <span className="badge-m3 primary">{t('perm.viaAgent', 'Vía TINO')}</span>}
        </span>
      ) },
  ];

  return (
    <>
      <div className="subscription-head">
        <div>
          <div className="subsection-title">
            {nombre[modo.effectiveMode] || modo.effectiveMode}
            {modo.mode == null && <span className="module-src override perm-src">{t('perm.fromServer', 'Del servidor')}</span>}
          </div>
          <div className="body-small muted">{explica[modo.effectiveMode]}</div>
        </div>
        <div className="perm-select">
          <label htmlFor={idModo} className="sr-only">{t('perm.modeLabel', 'Modo de los permisos')}</label>
          <select id={idModo} className="field-input" value={modo.mode || ''} disabled={!editable || guardando}
            onChange={(e) => cambiar(e.target.value)}>
            <option value="">{t('perm.mode.server', 'Usar el del servidor ({{mode}})', { mode: nombre[modo.defaultMode] || modo.defaultMode })}</option>
            <option value="audit">{nombre.audit}</option>
            <option value="enforce">{nombre.enforce}</option>
          </select>
          {!canManagePermissions(operator) && <div className="field-hint">{t('perm.ownerOnly', 'Solo un owner puede cambiarlo.')}</div>}
        </div>
      </div>

      <div className="subscription-head perm-denials-head">
        <div>
          <h3 className="subsection-title">{t('perm.denials', 'Operaciones negadas')}</h3>
          {filas && (
            <div className="body-small muted">
              {t('perm.summary', '{{count}} veces en los últimos {{days}} días', { count: total, days: dias })}
            </div>
          )}
        </div>
        <div className="perm-select">
          <label htmlFor={idDias} className="sr-only">{t('perm.daysLabel', 'Período')}</label>
          <select id={idDias} className="field-input" value={dias} onChange={(e) => setDias(Number(e.target.value))}>
            {DENIAL_DAYS.map((d) => (
              <option key={d} value={d}>{t('perm.lastDays', 'Últimos {{days}} días', { days: d })}</option>
            ))}
          </select>
        </div>
      </div>

      <DataTable
        rowKey={denialKey}
        columns={columnas}
        rows={filas || []}
        loading={filas === null}
        skeletonRows={3}
        density="compact"
        cards="tablet"
        empty={t('perm.empty', 'Sin operaciones negadas en este período.')}
        emptyIcon="check"
      />
    </>
  );
}
