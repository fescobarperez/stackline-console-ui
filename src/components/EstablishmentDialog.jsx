// Un local de la empresa ante la SAT: agregarlo o corregirlo. Va completo porque
// con estos datos salen las facturas de sus sucursales; qué falta lo dice el ERP.
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import Modal from './Modal.jsx';
import Button from './Button.jsx';
import Field from './Field.jsx';

const CAMPOS = ['satCode', 'commercialName', 'address', 'municipality', 'department', 'postalCode', 'phone'];

export default function EstablishmentDialog({ establishment, onClose, onSubmit }) {
  const { t } = useTranslation();
  const [f, setF] = useState(() => Object.fromEntries(CAMPOS.map((k) => [k, String(establishment?.[k] ?? '')])));
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);

  const campo = (k, extra = {}) => ({
    className: 'field-input', value: f[k], autoComplete: 'off', onChange: (e) => setF({ ...f, [k]: e.target.value }), ...extra,
  });
  const digitos = (k, maxLength) => campo(k, {
    className: 'field-input mono', inputMode: 'numeric', maxLength, onChange: (e) => setF({ ...f, [k]: e.target.value.replace(/\D/g, '') }),
  });

  const guardar = async () => {
    setErrors({});
    setBusy(true);
    try {
      await onSubmit({
        ...Object.fromEntries(CAMPOS.map((k) => [k, f[k].trim() || null])),
        satCode: f.satCode ? Number(f.satCode) : null,
      });
    } catch (e) {
      setErrors(e.fields && Object.keys(e.fields).length ? e.fields : { _: e.message });
      setBusy(false);
    }
  };

  return (
    <Modal title={establishment ? t('est.editTitle', 'Editar establecimiento') : t('est.addTitle', 'Agregar establecimiento')}
      size="modal-md" onClose={onClose} busy={busy}
      footer={<>
        <Button variant="ghost" onClick={onClose} disabled={busy}>{t('common.cancel', 'Cancelar')}</Button>
        <Button variant="accent" onClick={guardar} disabled={busy}>{busy ? t('common.saving', 'Guardando…') : t('common.save', 'Guardar')}</Button>
      </>}>
      <p className="section-description est-intro">
        {t('est.intro', 'Cópialos de su RTU. Aplican a las facturas nuevas: las ya emitidas no cambian.')}
      </p>
      <div className="form-grid">
        <Field label={t('fel.issuer.establishmentCode', 'Código de establecimiento')} error={errors.satCode}
          hint={t('fel.issuer.establishmentCodeHint', 'El número que la SAT le dio a su local.')}>
          <input {...digitos('satCode', 4)} />
        </Field>
        <Field label={t('create.commercialName', 'Nombre comercial')} error={errors.commercialName}>
          <input {...campo('commercialName', { maxLength: 100 })} />
        </Field>
        <Field label={t('fel.issuer.address', 'Dirección')} error={errors.address} span2>
          <input {...campo('address', { maxLength: 100 })} />
        </Field>
        <Field label={t('fel.issuer.municipality', 'Municipio')} error={errors.municipality}>
          <input {...campo('municipality', { maxLength: 50 })} />
        </Field>
        <Field label={t('fel.issuer.department', 'Departamento')} error={errors.department}>
          <input {...campo('department', { maxLength: 50 })} />
        </Field>
        <Field label={t('fel.issuer.postalCode', 'Código postal')} error={errors.postalCode}>
          <input {...digitos('postalCode', 5)} />
        </Field>
        <Field label={t('est.phone', 'Teléfono (opcional)')} error={errors.phone}>
          <input {...campo('phone', { inputMode: 'tel', maxLength: 40 })} />
        </Field>
      </div>
      {errors._ && <div className="field-error" role="alert">{errors._}</div>}
    </Modal>
  );
}
