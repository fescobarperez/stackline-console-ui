// Editor de un diseño de factura: papel, base y opciones, con la factura al lado
// mientras se cambia. Guardar deja un borrador; publicar crea la versión con que
// salen las facturas nuevas, y las ya emitidas se quedan con la suya.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import Button from '../components/Button.jsx';
import Field from '../components/Field.jsx';
import Icon from '../components/Icon.jsx';
import InvoicePaper from '../components/InvoicePaper.jsx';
import Switch from '../components/Switch.jsx';
import { useConfirm } from '../components/ConfirmDialog.jsx';
import { useToast } from '../components/Toast.jsx';
import { useInvoiceLabels, useInvoicePreview } from '../hooks/useInvoiceDesigns.js';
import {
  canManageDesigns, createInvoiceDesign, deleteInvoiceDesign, getInvoiceDesigns, invoiceDesignAction, listCompanies, saveInvoiceDesign,
} from '../api/platform.js';
import { NEW_STYLE, SAMPLES, isRoll, sameDesign, withPaper } from '../lib/invoiceDesigns.js';
import { minSize, newMark } from '../lib/invoiceStamp.js';

const HEX = /^#[0-9a-f]{6}$/i;
const EN_BLANCO = { name: '', companyId: null, style: NEW_STYLE };
const deServidor = (d) => ({ name: d.name, companyId: d.company?.id || null, style: d.style });

export default function InvoiceDesignEditor({ session }) {
  const { id } = useParams();
  const nuevo = id === 'nuevo';
  const { t } = useTranslation();
  const navigate = useNavigate();
  const toast = useToast();
  const confirm = useConfirm();
  const { paper, base, sample } = useInvoiceLabels();
  const owner = canManageDesigns(session.operator);
  const [bases, setBases] = useState(null);
  const [design, setDesign] = useState(null);   // lo guardado; null si es nuevo
  const [f, setF] = useState(null);             // lo que se está editando
  const [companies, setCompanies] = useState([]);
  const [caso, setCaso] = useState('normal');
  const [error, setError] = useState(null);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  // Un color a medio escribir no se dibuja: se queda el último completo.
  const preview = useInvoicePreview(f && HEX.test(f.style.options.color) ? f.style : null, caso);

  const [intento, setIntento] = useState(0);
  // El que está en pantalla. Al guardar uno nuevo o duplicar cambia la dirección, y
  // volver a pedirlo podría traer cómo estaba antes de lo que se acaba de hacer.
  const abierto = useRef(null);
  const abrir = useCallback((d) => { abierto.current = String(d.id); setDesign(d); setF(deServidor(d)); setErrors({}); }, []);
  useEffect(() => {
    if (abierto.current === id) return undefined;
    let vigente = true;
    setError(null);
    setF(null);
    getInvoiceDesigns().then((c) => {
      if (!vigente) return;
      setBases(c.bases);
      const d = c.designs.find((x) => String(x.id) === id);
      if (d) abrir(d);
      else if (nuevo) { abierto.current = id; setDesign(null); setF(EN_BLANCO); }
      else setError(new Error(t('inv.notFound', 'Ese diseño ya no existe.')));
    }).catch((e) => { if (vigente) setError(e); });
    return () => { vigente = false; };
  }, [abrir, id, nuevo, t, intento]);
  // Sin la lista de empresas se puede seguir editando: solo no se puede cambiar de quién es.
  useEffect(() => { if (owner) listCompanies().then((r) => setCompanies(r.items || [])).catch(() => {}); }, [owner]);

  const sucio = Boolean(f) && (nuevo ? !sameDesign(f, EN_BLANCO) : !sameDesign(f, deServidor(design)));
  const volver = async () => {
    if (!sucio || await confirm({
      title: t('inv.leave.title', '¿Salir sin guardar?'), message: t('inv.leave.message', 'Los cambios de este diseño se pierden.'),
      confirmLabel: t('inv.leave.confirm', 'Salir'), cancelLabel: t('inv.leave.cancel', 'Seguir editando'), danger: true,
    })) navigate('/disenos');
  };
  const atras = (
    <button type="button" className="back-link" onClick={volver}>
      <Icon name="chevronLeft" size={18} />{t('inv.title', 'Diseños de factura')}
    </button>
  );

  if (error) {
    return (
      <div className="page">
        <button type="button" className="back-link" onClick={() => navigate('/disenos')}>
          <Icon name="chevronLeft" size={18} />{t('inv.title', 'Diseños de factura')}
        </button>
        <div className="section-card empty" role="alert">
          <p className="field-error">{error.message}</p>
          <Button variant="ghost" icon="refresh" onClick={() => setIntento((n) => n + 1)}>{t('common.retry', 'Reintentar')}</Button>
        </div>
      </div>
    );
  }
  if (!f || !bases) return <div className="page"><p className="page-sub">{t('common.loading', 'Cargando…')}</p></div>;

  const fijo = !owner || Boolean(design?.standard);
  const opciones = f.style.options;
  const rollo = isRoll(f.style);
  // Al corregir algo se van los errores: el ERP los vuelve a decir al guardar.
  const editar = (cambio) => { setErrors({}); setF(cambio); };
  const poner = (cambios) => editar((x) => ({ ...x, ...cambios }));
  const estilo = (cambios) => editar((x) => ({ ...x, style: { ...x.style, ...cambios } }));
  const opcion = (k, v) => editar((x) => ({ ...x, style: { ...x.style, options: { ...x.style.options, [k]: v } } }));

  // «ANULADA» solo se ve en una anulada: al tocarla se pasa a ese ejemplo.
  const anulada = (k, v) => { setCaso('voided'); opcion(k, v); };
  const marca = opciones.voidMark || null;

  /** Hace algo contra el servidor; los errores por campo van a su campo y lo demás a un aviso. */
  const hacer = async (que) => {
    setBusy(true);
    setErrors({});
    try { await que(); } catch (e) {
      if (e.fields) setErrors(e.fields); else toast(e.message, 'danger');
    } finally { setBusy(false); }
  };
  const guardar = async () => {
    const datos = { ...f, name: f.name.trim() };
    return nuevo ? createInvoiceDesign(datos) : saveInvoiceDesign(design.id, datos);
  };
  const quedarse = (d) => { abrir(d); if (nuevo) navigate(`/disenos/${d.id}`, { replace: true }); };

  const alGuardar = () => hacer(async () => {
    quedarse(await guardar());
    toast(t('inv.saved', 'Borrador guardado'), 'success');
  });
  const alPublicar = async () => {
    if (design?.companiesCount > 0 && !(await confirm({
      title: t('inv.publishAsk.title', '¿Publicar «{{name}}»?', { name: f.name.trim() }),
      message: t('inv.publishAsk.message', '{{count}} empresas lo tienen habilitado: sus facturas nuevas saldrán así. Las ya emitidas no cambian.', { count: design.companiesCount }),
      confirmLabel: t('inv.publish', 'Publicar'), cancelLabel: t('common.cancel', 'Cancelar'),
    }))) return;
    await hacer(async () => {
      // Si publicar falla después de guardar, lo guardado se queda a la vista.
      const d = sucio || nuevo ? await guardar() : design;
      quedarse(d);
      abrir(await invoiceDesignAction(d.id, 'publish'));
      toast(t('inv.published', 'Diseño publicado'), 'success');
    });
  };
  const alDuplicar = () => hacer(async () => {
    const d = await invoiceDesignAction(design.id, 'duplicate');
    abrir(d);
    navigate(`/disenos/${d.id}`);
    toast(t('inv.duplicated', 'Copia creada'), 'success');
  });
  const alRetirar = async () => {
    if (await confirm({
      title: t('inv.retireAsk.title', '¿Retirar «{{name}}»?', { name: design.name }),
      message: t('inv.retireAsk.message', 'Ya no se podrá habilitar a más empresas. Las que lo tienen lo conservan.'),
      confirmLabel: t('inv.retire', 'Retirar'), cancelLabel: t('common.cancel', 'Cancelar'), danger: true,
    })) {
      await hacer(async () => {
        abrir(await invoiceDesignAction(design.id, 'retire'));
        toast(t('inv.retired', 'Diseño retirado'), 'success');
      });
    }
  };
  const alEliminar = async () => {
    if (await confirm({
      title: t('inv.deleteAsk.title', '¿Eliminar «{{name}}»?', { name: design.name }),
      message: t('inv.deleteAsk.message', 'Nunca se publicó, así que ninguna factura lo usa. No se puede deshacer.'),
      confirmLabel: t('inv.delete', 'Eliminar'), cancelLabel: t('common.cancel', 'Cancelar'), danger: true,
    })) {
      await hacer(async () => {
        await deleteInvoiceDesign(design.id);
        navigate('/disenos');
        toast(t('inv.deleted', 'Borrador eliminado'), 'success');
      });
    }
  };

  /** `quita`: la opción dice lo que se quita, y aquí encendido siempre es que se imprime. */
  const interruptor = (k, nombre, ayuda, quita = false, cambiar = opcion) => (
    <Switch key={k} className="switch-row" checked={Boolean(opciones[k]) !== quita} disabled={fijo || busy} onChange={(v) => cambiar(k, v !== quita)}>
      {nombre}
      {ayuda && <span className="field-hint">{ayuda}</span>}
    </Switch>
  );
  const publicable = nuevo || sucio || design.changed || design.status !== 'published';

  return (
    <div className="page">
      {atras}
      <div className="page-head">
        <div>
          <div className="company-head-title">
            <h1 className="page-title">{nuevo ? t('inv.new', 'Nuevo diseño') : design.name}</h1>
            {design?.status === 'draft' && <span className="badge-m3 warning">{t('inv.status.draft', 'Borrador')}</span>}
            {design?.status === 'retired' && <span className="badge-m3 neutral">{t('inv.status.retired', 'Retirado')}</span>}
            {design?.status === 'published' && <span className="badge-m3 success">{t('inv.version', 'Publicado · versión {{n}}', { n: design.version })}</span>}
            {design?.version && design.changed && <span className="badge-m3 warning">{t('inv.changed', 'Cambios sin publicar')}</span>}
          </div>
          <div className="page-sub">
            {design?.standard
              ? t('inv.standardHint', 'El ticket de siempre. Lo tienen todas las empresas y no se edita: duplícalo para partir de él.')
              : t('inv.editorHint', 'Publicar crea una versión nueva para las facturas nuevas: las ya emitidas no cambian.')}
          </div>
        </div>
        {owner && (
          <div className="page-head-actions">
            {!nuevo && <Button icon="copy" disabled={busy || sucio} onClick={alDuplicar}>{t('inv.duplicate', 'Duplicar')}</Button>}
            {!fijo && design && !design.version && <Button icon="trash" disabled={busy} onClick={alEliminar}>{t('inv.delete', 'Eliminar')}</Button>}
            {!fijo && design?.status === 'published' && <Button disabled={busy} onClick={alRetirar}>{t('inv.retire', 'Retirar')}</Button>}
            {!fijo && <Button disabled={busy || !sucio} onClick={alGuardar}>{t('inv.save', 'Guardar borrador')}</Button>}
            {!fijo && <Button variant="accent" disabled={busy || !publicable} onClick={alPublicar}>{t('inv.publish', 'Publicar')}</Button>}
          </div>
        )}
      </div>

      <div className="design-editor">
        <div className="section-card design-form">
          <Field label={t('inv.name', 'Nombre')} error={errors.name}>
            <input className="field-input" value={f.name} maxLength={80} disabled={fijo || busy} onChange={(e) => poner({ name: e.target.value })} />
          </Field>
          <Field label={t('inv.forWhom', 'Para quién')} error={errors.companyId}
            hint={f.companyId ? t('inv.exclusiveHint', 'Hecho a su medida: no se puede habilitar a otra.') : undefined}>
            <select className="field-input" value={f.companyId || ''} disabled={fijo || busy} onChange={(e) => poner({ companyId: Number(e.target.value) || null })}>
              <option value="">{t('inv.anyCompany', 'Cualquier empresa')}</option>
              {design?.company && !companies.some((c) => c.id === design.company.id) && <option value={design.company.id}>{design.company.name}</option>}
              {companies.filter((c) => c.status !== 'cancelled' || c.id === f.companyId).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </Field>
          <Field label={t('inv.paperLabel', 'Papel')} error={errors['style.paper']}>
            <select className="field-input" value={f.style.paper} disabled={fijo || busy}
              onChange={(e) => editar((x) => ({ ...x, style: withPaper(x.style, e.target.value, bases) }))}>
              {Object.keys(bases).map((p) => <option key={p} value={p}>{paper(p)}</option>)}
            </select>
          </Field>
          <Field label={t('inv.baseLabel', 'Base')} error={errors['style.base']}>
            <select className="field-input" value={f.style.base} disabled={fijo || busy} onChange={(e) => estilo({ base: e.target.value })}>
              {/* Una base que ya no se ofrece sigue siendo la de los diseños que la usan. */}
              {[...new Set([...(bases[f.style.paper] || []), f.style.base])].map((b) => <option key={b} value={b}>{base(b)}</option>)}
            </select>
          </Field>
          {!rollo && (
            <>
              <Field label={t('inv.color', 'Color')} error={errors['style.options.color']}>
                <div className="web-color">
                  <input type="color" value={HEX.test(opciones.color) ? opciones.color : '#000000'} disabled={fijo || busy}
                    onChange={(e) => opcion('color', e.target.value)} aria-label={t('inv.pickColor', 'Elegir color')} />
                  <input className="field-input mono" value={opciones.color} maxLength={7} disabled={fijo || busy}
                    onChange={(e) => opcion('color', e.target.value)} aria-label={t('inv.color', 'Color')} />
                </div>
              </Field>
              {interruptor('companyColor', t('inv.opt.companyColor', 'Usar el color de la empresa'), t('inv.opt.companyColorHint', 'El de arriba se usa si no tiene uno, y en esta vista previa.'))}
            </>
          )}
          <h2 className="subsection-title design-form-title">{t('inv.carries', 'Qué lleva')}</h2>
          {interruptor('logo', t('inv.opt.logo', 'Logo de la empresa'))}
          {interruptor('productCode', t('inv.opt.productCode', 'Código del producto'))}
          {!rollo && interruptor('discountColumn', t('inv.opt.discountColumn', 'Columna de descuento'), t('inv.opt.discountColumnHint', 'Sin ella, el descuento se dice bajo el producto.'))}
          {interruptor('payment', t('inv.opt.payment', 'Forma de pago'))}
          {interruptor('cashier', t('inv.opt.cashier', 'Quién atendió'))}
          {interruptor('signature', t('inv.opt.signature', 'Línea de firma'), t('inv.opt.signatureHint', 'Las ventas al crédito de la caja la llevan siempre.'))}
          <h2 className="subsection-title design-form-title">{t('inv.void.title', 'Aviso «ANULADA»')}</h2>
          <Field label={t('inv.void.where', 'Dónde va')} error={errors['style.options.voidMark']}
            hint={fijo ? undefined : t('inv.void.whereHint', 'Arrástralo en la factura. Va encima de lo demás: cuida que no tape datos.')}>
            <select className="field-input" value={marca ? 'free' : 'fixed'} disabled={fijo || busy}
              onChange={(e) => anulada('voidMark', e.target.value === 'free' ? newMark(f.style.paper) : null)}>
              <option value="fixed">{t('inv.void.fixed', 'En su lugar, bajo el encabezado')}</option>
              <option value="free">{t('inv.void.free', 'Donde yo lo ponga')}</option>
            </select>
          </Field>
          {marca && (
            <>
              <Field label={t('inv.void.size', 'Tamaño: {{n}} % del ancho', { n: marca.size })}>
                <input type="range" className="design-range" min={minSize(f.style.paper)} max={100} value={marca.size} disabled={fijo || busy}
                  onChange={(e) => anulada('voidMark', { ...marca, size: Number(e.target.value) })} />
              </Field>
              <Field label={t('inv.void.angle', 'Giro: {{n}}°', { n: marca.angle })}>
                <input type="range" className="design-range" min={-180} max={180} step={5} value={marca.angle} disabled={fijo || busy}
                  onChange={(e) => anulada('voidMark', { ...marca, angle: Number(e.target.value) })} />
              </Field>
            </>
          )}
          {/* Sin decirlo lleva el de su papel: en una hoja sí, en un rollo no. */}
          <Switch className="switch-row" checked={opciones.voidFrame ?? !rollo} disabled={fijo || busy}
            onChange={(v) => anulada('voidFrame', v === !rollo ? null : v)}>
            {t('inv.void.frame', 'Marco')}
          </Switch>
          {interruptor('hideVoidReason', t('inv.opt.voidReason', 'Motivo de la anulación'), t('inv.opt.voidReasonHint', 'Sin él, una anulada solo dice «ANULADA».'), true, anulada)}
          <h2 className="subsection-title design-form-title">{t('inv.always', 'Siempre va, no se puede quitar')}</h2>
          <ul className="design-fiscal">
            {[t('inv.fiscal.issuer', 'Emisor, NIT y dirección'), t('inv.fiscal.client', 'Cliente y NIT'),
              t('inv.fiscal.document', 'Tipo, serie, número y autorización'), t('inv.fiscal.totals', 'Total e IVA'),
              t('inv.fiscal.certifier', 'Certificador, fecha y frases'), t('inv.fiscal.notices', 'Aviso de anulada, de prueba o en proceso'),
            ].map((x) => <li key={x}><Icon name="lock" size={16} />{x}</li>)}
          </ul>
        </div>

        <div className="design-stage">
          <div className="status-chips" role="group" aria-label={t('inv.sampleLabel', 'Venta de ejemplo')}>
            {SAMPLES.map((s) => (
              <button key={s} type="button" className={`chip ${caso === s ? 'active' : ''}`} aria-pressed={caso === s} onClick={() => setCaso(s)}>{sample(s)}</button>
            ))}
          </div>
          {preview.error && (
            <div className="cfg-note warn" role="alert"><Icon name="alert" size={16} />
              <span>{preview.error.message} <button type="button" className="link-btn" onClick={preview.retry}>{t('common.retry', 'Reintentar')}</button></span>
            </div>
          )}
          <div className="design-desk">
            {preview.html ? (
              <InvoicePaper html={preview.html} paper={f.style.paper}
                stamp={caso === 'voided' && !fijo && !busy ? { mark: marca, onChange: (m) => anulada('voidMark', m) } : null} />
            ) : !preview.error && <p className="page-sub">{t('common.loading', 'Cargando…')}</p>}
          </div>
        </div>
      </div>
    </div>
  );
}
