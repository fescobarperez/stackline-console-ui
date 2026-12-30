// Las facturas de una empresa: si salen de verdad y con qué datos del emisor.
// La cuenta con que entra al certificador se cambia aparte (CompanyFelDialog).
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import Modal from './Modal.jsx';
import Button from './Button.jsx';
import Field from './Field.jsx';
import Switch from './Switch.jsx';
import FelLiveConfirm from './FelLiveConfirm.jsx';
import { useToast } from './Toast.jsx';
import { useIsrPhrase } from '../hooks/useFel.js';
import { testCompanyFel } from '../api/platform.js';
import { ISR_PHRASES, goesLive, issuerForm, issuerPayload } from '../lib/fel.js';

export default function FelInvoicesDialog({ fel, onClose, onSubmit }) {
  const { t } = useTranslation();
  const toast = useToast();
  const frase = useIsrPhrase();
  const [certify, setCertify] = useState(Boolean(fel.certify));
  const [f, setF] = useState(() => issuerForm(fel));
  const [confirmado, setConfirmado] = useState(false);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [buscando, setBuscando] = useState(false);

  const real = goesLive(fel, { environment: fel.environment, certify });
  const campo = (k, extra = {}) => ({
    className: 'field-input', value: f[k], autoComplete: 'off', onChange: (e) => setF({ ...f, [k]: e.target.value }), ...extra,
  });
  const err = (k) => errors[`issuer.${k}`];

  // El nombre tiene que ser, letra por letra, el del registro de la SAT.
  const nombreDeLaSat = async () => {
    setBuscando(true);
    try {
      const r = await testCompanyFel(fel.companyId);
      if (r.ok && r.issuerName) setF((x) => ({ ...x, name: r.issuerName }));
      else toast(r.ok ? t('fel.issuer.noName', 'El certificador no devolvió el nombre: escríbelo como está en el RTU.') : r.message, r.ok ? '' : 'danger');
    } catch (e) { toast(e.message, 'danger'); } finally { setBuscando(false); }
  };

  const guardar = async () => {
    setErrors({});
    setBusy(true);
    try {
      await onSubmit({
        certifierId: fel.certifier.id, environment: fel.environment, username: fel.username, password: '',
        certify, issuer: issuerPayload(f),
      });
    } catch (e) {
      const campos = e.fields && Object.keys(e.fields).length ? e.fields : { _: e.message };
      // Lo que falta de la cuenta no tiene campo aquí: se dice abajo.
      const deLaCuenta = [...new Set(['certify', 'username', 'password'].map((k) => campos[k]).filter(Boolean))].join(' · ');
      setErrors(deLaCuenta ? { ...campos, _: deLaCuenta } : campos);
      setBusy(false);
    }
  };

  return (
    <Modal title={t('fel.invoicesTitle', 'Facturas de {{name}}', { name: fel.companyName })} size="modal-md" onClose={onClose} busy={busy}
      footer={<>
        <Button variant="ghost" onClick={onClose} disabled={busy}>{t('common.cancel', 'Cancelar')}</Button>
        <Button variant="accent" onClick={guardar} disabled={busy || (real && !confirmado)}>
          {busy ? t('common.saving', 'Guardando…') : t('common.save', 'Guardar')}
        </Button>
      </>}>
      <Switch className="switch-row fel-certify" checked={certify} disabled={busy} onChange={(v) => { setCertify(v); setConfirmado(false); }}>
        {t('fel.certify', 'Certificar las facturas')}
        <span className="field-hint">
          {fel.environment === 'produccion'
            ? t('fel.certifyLive', 'Cada venta nueva sale a la SAT con validez fiscal.')
            : t('fel.certifyTest', 'Cada venta nueva sale al ambiente de pruebas, sin validez fiscal.')}
          {' '}{t('fel.certifyOld', 'Las simuladas de antes se quedan como están.')}
        </span>
      </Switch>

      <div className="form-grid">
        <Field label={t('fel.issuer.name', 'Nombre ante la SAT')} error={err('name')} span2
          hint={t('fel.issuer.nameHint', 'Exacto, como está en el RTU del NIT {{nit}}.', { nit: fel.issuerNit || '—' })}>
          <input {...campo('name', { maxLength: 100 })} />
        </Field>
        <div className="span-2 fel-sat-name">
          <Button size="sm" variant="ghost" icon="search" disabled={buscando || busy} onClick={nombreDeLaSat}>
            {buscando ? t('fel.issuer.searching', 'Buscando…') : t('fel.issuer.fromSat', 'Traerlo de la SAT')}
          </Button>
        </div>
        <Field label={t('fel.issuer.isr', 'Cómo paga el ISR')} error={err('isrPhrase')} span2
          hint={t('fel.issuer.isrHint', 'Es la frase que lleva cada factura. Está en su RTU.')}>
          <select {...campo('isrPhrase')}>
            <option value="">{t('fel.issuer.choose', 'Elige una')}</option>
            {ISR_PHRASES.map((n) => <option key={n} value={n}>{frase(n)}</option>)}
          </select>
        </Field>
        <Switch className="switch-row span-2" checked={f.ivaWithholder} onChange={(v) => setF({ ...f, ivaWithholder: v })}>
          {t('fel.issuer.ivaWithholder', 'Es agente de retención del IVA')}
        </Switch>
        <Field label={t('fel.issuer.establishmentCode', 'Código de establecimiento')} error={err('establishmentCode')}
          hint={t('fel.issuer.establishmentCodeHint', 'El número que la SAT le dio a su local.')}>
          <input {...campo('establishmentCode', { inputMode: 'numeric', maxLength: 4 })} />
        </Field>
        <Field label={t('fel.issuer.establishmentName', 'Nombre del establecimiento')} error={err('establishmentName')}>
          <input {...campo('establishmentName', { maxLength: 100 })} />
        </Field>
        <Field label={t('fel.issuer.address', 'Dirección')} error={err('address')} span2>
          <input {...campo('address', { maxLength: 100 })} />
        </Field>
        <Field label={t('fel.issuer.municipality', 'Municipio')} error={err('municipality')}>
          <input {...campo('municipality', { maxLength: 50 })} />
        </Field>
        <Field label={t('fel.issuer.department', 'Departamento')} error={err('department')}>
          <input {...campo('department', { maxLength: 50 })} />
        </Field>
        <Field label={t('fel.issuer.postalCode', 'Código postal')} error={err('postalCode')}>
          <input {...campo('postalCode', { inputMode: 'numeric', maxLength: 5 })} />
        </Field>
        <Field label={t('fel.issuer.finalConsumerMax', 'Tope a consumidor final (Q)')} error={err('finalConsumerMax')}
          hint={t('fel.issuer.finalConsumerMaxHint', 'Desde ese monto la caja pide NIT o DPI. Vacío, sin tope.')}>
          <input {...campo('finalConsumerMax', { inputMode: 'decimal', maxLength: 12 })} />
        </Field>
      </div>
      {real && <FelLiveConfirm name={fel.companyName} checked={confirmado} onChange={setConfirmado} />}
      {errors._ && <div className="field-error" role="alert">{errors._}</div>}
    </Modal>
  );
}
