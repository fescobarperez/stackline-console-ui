// Catálogo de diseños de factura: los que se pueden habilitar a las empresas,
// cada uno con su miniatura. Al abrir uno se edita y se publica.
import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import Button from '../components/Button.jsx';
import InvoicePaper from '../components/InvoicePaper.jsx';
import { useInvoiceLabels } from '../hooks/useInvoiceDesigns.js';
import { canManageDesigns, getInvoiceDesigns } from '../api/platform.js';
import { filterDesigns } from '../lib/invoiceDesigns.js';

export default function InvoiceDesigns({ session }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { paper } = useInvoiceLabels();
  const [catalog, setCatalog] = useState(null);
  const [error, setError] = useState(null);
  const [filtro, setFiltro] = useState('all');

  const cargar = useCallback(() => {
    setError(null);
    getInvoiceDesigns().then(setCatalog).catch(setError);
  }, []);
  useEffect(() => { cargar(); }, [cargar]);

  const filtros = catalog ? [
    ['all', t('inv.filter.all', 'Todos')],
    ...Object.keys(catalog.bases).map((p) => [p, paper(p)]),
    ['exclusive', t('inv.filter.exclusive', 'A la medida')],
    ['retired', t('inv.filter.retired', 'Retirados')],
  ].map(([k, nombre]) => ({ k, nombre, n: filterDesigns(catalog.designs, k).length }))
    .filter((f) => f.n > 0 || f.k === filtro) : [];
  const visibles = catalog ? filterDesigns(catalog.designs, filtro) : [];

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1 className="page-title">{t('inv.title', 'Diseños de factura')}</h1>
          <div className="page-sub">{t('inv.subtitle', 'Cómo se ven las facturas impresas, en PDF y por correo. A cada empresa se le habilitan los suyos en su ficha.')}</div>
        </div>
        {canManageDesigns(session.operator) && (
          <div className="page-head-actions">
            <Button variant="accent" icon="plus" onClick={() => navigate('/disenos/nuevo')}>{t('inv.new', 'Nuevo diseño')}</Button>
          </div>
        )}
      </div>

      {error && (
        <div className="section-card empty" role="alert">
          <p className="field-error">{error.message}</p>
          <Button variant="ghost" icon="refresh" onClick={cargar}>{t('common.retry', 'Reintentar')}</Button>
        </div>
      )}
      {!catalog && !error && <p className="page-sub">{t('common.loading', 'Cargando…')}</p>}

      {catalog && (
        <>
          <div className="status-chips design-filters" role="group" aria-label={t('inv.filterBy', 'Filtrar diseños')}>
            {filtros.map((f) => (
              <button key={f.k} type="button" className={`chip ${filtro === f.k ? 'active' : ''}`} aria-pressed={filtro === f.k} onClick={() => setFiltro(f.k)}>
                {f.nombre} <span className="chip-count">{f.n}</span>
              </button>
            ))}
          </div>
          <div className="design-grid">
            {visibles.map((d) => (
              <article key={d.id} className="section-card design-card">
                <div className="design-card-paper"><InvoicePaper html={d.html} paper={d.style.paper} thumb /></div>
                <div className="design-card-info">
                  <button type="button" className="design-card-open subsection-title" onClick={() => navigate(`/disenos/${d.id}`)}>{d.name}</button>
                  <div className="field-hint">{paper(d.style.paper)}{d.company && ` · ${t('inv.onlyFor', 'Solo {{name}}', { name: d.company.name })}`}</div>
                  <div className="chip-list">
                    {d.status === 'draft' && <span className="badge-m3 warning">{t('inv.status.draft', 'Borrador')}</span>}
                    {d.status === 'retired' && <span className="badge-m3 neutral">{t('inv.status.retired', 'Retirado')}</span>}
                    {d.status === 'published' && d.changed && <span className="badge-m3 warning">{t('inv.changed', 'Cambios sin publicar')}</span>}
                    {d.standard && <span className="badge-m3 success">{t('inv.allCompanies', 'Todas las empresas')}</span>}
                    {!d.standard && d.status !== 'draft' && (
                      <span className={`badge-m3 ${d.companiesCount ? 'success' : 'neutral'}`}>{t('inv.companiesN', '{{count}} empresas', { count: d.companiesCount })}</span>
                    )}
                  </div>
                </div>
              </article>
            ))}
          </div>
          {visibles.length === 0 && <p className="field-hint">{t('inv.filterEmpty', 'No hay diseños con ese filtro.')}</p>}
        </>
      )}
    </div>
  );
}
