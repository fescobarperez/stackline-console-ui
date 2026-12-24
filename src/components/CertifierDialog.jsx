// Alta y edición de un certificador FEL. Solo los que el ERP sabe llamar: uno
// nuevo requiere programar su integración.
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import Modal from './Modal.jsx';
import Button from './Button.jsx';
import Field from './Field.jsx';
import Switch from './Switch.jsx';
import { SUGGESTED, certifierErrors } from '../lib/fel.js';

const VACIO = { name: '', testUrl: '', prodUrl: '' };

export default function CertifierDialog({ certifier, codes, existing, onClose, onSubmit }) {
  const { t } = useTranslation();
  const nuevo = !certifier;
  const libres = codes.filter((c) => !existing.some((x) => x.code === c));
  const [f, setF] = useState(() => {
    if (!nuevo) return { code: certifier.code, name: certifier.name, testUrl: certifier.testUrl, prodUrl: certifier.prodUrl, active: certifier.active };
    return { code: libres[0] || '', ...(SUGGESTED[libres[0]] || VACIO) };
  });
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const agotados = nuevo && libres.length === 0;

  // Lo que valida la consola llega como código; lo del backend, ya escrito.
  const texto = (e) => ({
    required: t('fel.err.required', 'Es obligatorio'),
    url: t('fel.err.url', 'Dirección https válida, sin parámetros'),
  }[e] || e);

  const guardar = async () => {
    const e = certifierErrors(f);
    setErrors(e);
    if (Object.keys(e).length) return;
    setBusy(true);
    const datos = { name: f.name.trim(), testUrl: f.testUrl.trim(), prodUrl: f.prodUrl.trim(),
      ...(nuevo ? { code: f.code } : { active: f.active }) };
    try { await onSubmit(datos); } catch (err) { setErrors(err.fields || { _: err.message }); setBusy(false); }
  };

  return (
    <Modal title={nuevo ? t('fel.new', 'Nuevo certificador') : t('fel.edit', 'Certificador {{name}}', { name: certifier.name })}
      onClose={onClose} busy={busy}
      footer={<>
        <Button variant="ghost" onClick={onClose} disabled={busy}>{t('common.cancel', 'Cancelar')}</Button>
        <Button variant="accent" onClick={guardar} disabled={busy || agotados}>{busy ? t('common.saving', 'Guardando…') : t('common.save', 'Guardar')}</Button>
      </>}>
      {agotados ? (
        <p className="field-hint">{t('fel.noCodes', 'Ya están registrados todos los certificadores que el sistema sabe llamar. Uno nuevo requiere programar su integración.')}</p>
      ) : (
        <div className="form-grid">
          <Field label={t('fel.certifier', 'Certificador')} error={texto(errors.code)}
            hint={nuevo ? t('fel.codeHint', 'Solo los que el sistema sabe llamar.') : undefined}>
            <select className="field-input" value={f.code} disabled={!nuevo}
              onChange={(e) => setF({ code: e.target.value, ...(SUGGESTED[e.target.value] || VACIO) })}>
              {(nuevo ? libres : [f.code]).map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </Field>
          <Field label={t('fel.name', 'Nombre')} error={texto(errors.name)}>
            <input className="field-input" value={f.name} maxLength={80} onChange={(e) => setF({ ...f, name: e.target.value })} />
          </Field>
          <Field label={t('fel.testUrl', 'Dirección de pruebas')} error={texto(errors.testUrl)} span2>
            <input className="field-input mono" value={f.testUrl} onChange={(e) => setF({ ...f, testUrl: e.target.value })} />
          </Field>
          <Field label={t('fel.prodUrl', 'Dirección de producción')} error={texto(errors.prodUrl)} span2>
            <input className="field-input mono" value={f.prodUrl} onChange={(e) => setF({ ...f, prodUrl: e.target.value })} />
          </Field>
          {!nuevo && (
            <Switch className="switch-row span-2" checked={f.active} onChange={(v) => setF({ ...f, active: v })}>
              {t('fel.active', 'Activo')}
              <span className="field-hint">{t('fel.activeHint', 'Inactivo no se puede asignar. No se desactiva mientras una empresa lo use.')}</span>
            </Switch>
          )}
        </div>
      )}
      {errors._ && <div className="field-error" role="alert" style={{ marginTop: 12 }}>{errors._}</div>}
    </Modal>
  );
}
