// Sección «Diseños de factura» de la ficha: cuáles puede usar la empresa. En qué
// área usa cada uno lo elige ella en su ERP; aquí se ve para no quitárselo sin saber.
import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import Button from './Button.jsx';
import InvoicePaper from './InvoicePaper.jsx';
import Modal from './Modal.jsx';
import Switch from './Switch.jsx';
import { useConfirm } from './ConfirmDialog.jsx';
import { useToast } from './Toast.jsx';
import { useInvoiceLabels, useInvoicePreview } from '../hooks/useInvoiceDesigns.js';
import { canManageDesigns, enableCompanyInvoiceDesign, getCompanyInvoiceDesigns } from '../api/platform.js';

function DesignPreviewDialog({ design, onClose }) {
  const { t } = useTranslation();
  const { html, error } = useInvoicePreview(design.style, 'normal');
  return (
    <Modal title={design.name} size="modal-lg" onClose={onClose}
      footer={<Button variant="accent" onClick={onClose}>{t('common.close', 'Cerrar')}</Button>}>
      {error && <p className="field-error" role="alert">{error.message}</p>}
      {!html && !error && <p className="page-sub">{t('common.loading', 'Cargando…')}</p>}
      {html && <div className="design-desk"><InvoicePaper html={html} paper={design.style.paper} /></div>}
    </Modal>
  );
}

export default function CompanyInvoiceDesigns({ company, operator }) {
  const { t } = useTranslation();
  const toast = useToast();
  const confirm = useConfirm();
  const { paper, area } = useInvoiceLabels();
  const [designs, setDesigns] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(null);   // id del que se está cambiando
  const [viendo, setViendo] = useState(null);
  const editable = canManageDesigns(operator) && company.status !== 'cancelled';

  const cargar = useCallback(() => {
    setError(null);
    getCompanyInvoiceDesigns(company.id).then(setDesigns).catch(setError);
  }, [company.id]);
  useEffect(() => { cargar(); }, [cargar]);

  if (error) {
    return (
      <div className="empty" role="alert">
        <p className="field-error">{error.message}</p>
        <Button variant="ghost" icon="refresh" onClick={cargar}>{t('common.retry', 'Reintentar')}</Button>
      </div>
    );
  }
  if (!designs) return <p className="page-sub">{t('common.loading', 'Cargando…')}</p>;

  const donde = (d) => d.areas.map(area).join(', ');
  const cambiar = async (d, enabled) => {
    const enUso = !enabled && d.areas.length > 0;
    if (enUso && !(await confirm({
      title: t('inv.removeAsk.title', '¿Quitar «{{name}}»?', { name: d.name }),
      message: t('inv.removeAsk.message', 'Lo usa en {{areas}}. Ahí las facturas nuevas volverán al Rollo estándar; las ya emitidas no cambian.', { areas: donde(d) }),
      confirmLabel: t('inv.remove', 'Quitar'), cancelLabel: t('common.cancel', 'Cancelar'), danger: true,
    }))) return;
    setBusy(d.id);
    try {
      setDesigns(await enableCompanyInvoiceDesign(company.id, d.id, enabled, enUso));
      toast(enabled ? t('inv.enabled', 'Diseño habilitado') : t('inv.disabled', 'Diseño quitado'), 'success');
    } catch (e) {
      // Algo cambió mientras la ficha estaba abierta (lo empezó a usar, se retiró): se muestra cómo quedó.
      toast(e.message, 'danger');
      cargar();
    } finally { setBusy(null); }
  };

  return (
    <>
      <p className="field-hint design-count">
        {t('inv.enabledOf', '{{n}} de {{total}} habilitados', { n: designs.filter((d) => d.enabled).length, total: designs.length })}
      </p>
      <ul className="design-list">
        {designs.map((d) => (
          <li key={d.id}>
            <Switch className="switch-row" checked={d.enabled} disabled={!editable || d.standard || busy != null} onChange={(v) => cambiar(d, v)}>
              {d.name}
              <span className="field-hint">
                {[paper(d.style.paper), d.standard && t('inv.alwaysOn', 'Siempre disponible'),
                  d.areas.length > 0 && t('inv.usedIn', 'Lo usa en {{areas}}', { areas: donde(d) })].filter(Boolean).join(' · ')}
              </span>
            </Switch>
            {d.exclusive && <span className="badge-m3 primary">{t('inv.onlyThis', 'Solo esta empresa')}</span>}
            {d.status === 'retired' && <span className="badge-m3 neutral">{t('inv.status.retired', 'Retirado')}</span>}
            <Button size="sm" variant="ghost" icon="eye" aria-label={t('inv.seeName', 'Ver {{name}}', { name: d.name })} onClick={() => setViendo(d)}>{t('inv.see', 'Ver')}</Button>
          </li>
        ))}
      </ul>
      {designs.length === 1 && <p className="field-hint">{t('inv.onlyStandard', 'Todavía no hay otros diseños publicados. Se crean en Diseños de factura.')}</p>}
      {viendo && <DesignPreviewDialog design={viendo} onClose={() => setViendo(null)} />}
    </>
  );
}
