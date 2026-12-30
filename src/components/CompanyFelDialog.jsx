// Certificador FEL de una empresa: cuál usa, en qué ambiente y con qué cuenta.
// La contraseña solo se escribe: el ERP la guarda cifrada y nunca la devuelve.
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import Modal from './Modal.jsx';
import Button from './Button.jsx';
import Field from './Field.jsx';
import FelLiveConfirm from './FelLiveConfirm.jsx';
import { useEnvironmentLabel } from '../hooks/useFel.js';
import { ENVIRONMENTS, digifactLogin, goesLive, isFullLogin, needsPassword, sameAccount } from '../lib/fel.js';

export default function CompanyFelDialog({ fel, certifiers, keyReady, onClose, onSubmit }) {
  const { t } = useTranslation();
  const ambiente = useEnvironmentLabel();
  const opciones = certifiers.filter((c) => c.active || c.id === fel.certifier?.id);
  const [f, setF] = useState({
    certifierId: fel.certifier?.id ?? opciones[0]?.id ?? null,
    environment: fel.environment || 'pruebas', username: fel.username || '', password: '',
  });
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [confirmado, setConfirmado] = useState(false);

  const elegido = opciones.find((c) => c.id === f.certifierId) || null;
  const quitar = !elegido && Boolean(fel.certifier);
  // Ya certificaba en pruebas: al pasar a producción sus facturas empiezan a ser reales.
  const real = Boolean(elegido) && goesLive(fel, { environment: f.environment, certify: fel.certify });
  // Con un usuario completo guardado, issuerNit es el de esa cuenta y no sirve para otro usuario.
  const nitEmpresa = isFullLogin(fel.username) ? '' : fel.issuerNit;
  const login = elegido?.code === 'digifact' ? digifactLogin(nitEmpresa, f.username) : '';

  const ayudaClave = () => {
    if (!keyReady) return t('fel.noKeyShort', 'El servidor no tiene CREDENTIALS_KEY: no puede guardarla.');
    if (!fel.hasPassword) return t('fel.passwordHint', 'Se guarda cifrada y no se vuelve a mostrar.');
    return sameAccount(fel, f)
      ? t('fel.passwordKeep', 'Hay una guardada. Déjala vacía para conservarla.')
      : t('fel.passwordOther', 'La guardada es de otra cuenta: escribe la de esta.');
  };

  const guardar = async () => {
    if (needsPassword(fel, f)) {
      setErrors({ password: t('fel.passwordOther', 'La guardada es de otra cuenta: escribe la de esta.') });
      return;
    }
    setErrors({});
    setBusy(true);
    try {
      await onSubmit(elegido ? { ...f, username: f.username.trim() } : { certifierId: null });
    } catch (err) {
      const campos = err.fields && Object.keys(err.fields).length ? err.fields : { _: err.message };
      const visibles = ['certifierId', 'environment', 'username', 'password', '_'];
      const otros = Object.keys(campos).some((k) => !visibles.includes(k));
      setErrors(otros ? { ...campos, _: t('fel.issuerMissing', 'Faltan datos del emisor: complétalos en Facturas.') } : campos);
      setBusy(false);
    }
  };

  return (
    <Modal title={t('fel.companyTitle', 'Certificador de {{name}}', { name: fel.companyName })} onClose={onClose} busy={busy}
      footer={<>
        <Button variant="ghost" onClick={onClose} disabled={busy}>{t('common.cancel', 'Cancelar')}</Button>
        <Button variant={quitar ? 'error' : 'accent'} onClick={guardar} disabled={busy || (!elegido && !quitar) || (real && !confirmado)}>
          {busy ? t('common.saving', 'Guardando…') : quitar ? t('fel.remove', 'Quitar certificador') : t('common.save', 'Guardar')}
        </Button>
      </>}>
      <div className="form-grid">
        <Field label={t('fel.certifier', 'Certificador')} error={errors.certifierId} span2={!elegido}
          hint={quitar
            ? t('fel.removeHint', 'La empresa deja de consultar NIT y de certificar, y se borran el usuario y la contraseña guardados.')
            : opciones.length === 0 ? t('fel.noneActive', 'No hay certificadores activos para asignar.') : undefined}>
          <select className="field-input" value={f.certifierId ?? ''}
            onChange={(e) => setF({ ...f, certifierId: e.target.value ? Number(e.target.value) : null })}>
            {opciones.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            <option value="">{t('fel.state.none', 'Sin certificador')}</option>
          </select>
        </Field>
        {elegido && (
          <>
            <Field label={t('fel.environment', 'Ambiente')} error={errors.environment}>
              <select className="field-input" value={f.environment} onChange={(e) => { setF({ ...f, environment: e.target.value }); setConfirmado(false); }}>
                {ENVIRONMENTS.map((e) => <option key={e} value={e}>{ambiente(e)}</option>)}
              </select>
            </Field>
            <Field label={t('fel.username', 'Usuario')} error={errors.username}
              hint={login
                ? t('fel.loginAs', 'Entra como {{user}}', { user: login })
                : t('fel.usernameHint', 'El que dio el certificador. Si es de otro NIT, como en pruebas, escríbelo completo: GT.NIT.USUARIO')}>
              <input className="field-input" value={f.username} maxLength={120} autoComplete="off" spellCheck={false}
                onChange={(e) => setF({ ...f, username: e.target.value })} />
            </Field>
            <Field label={t('fel.password', 'Contraseña')} error={errors.password} hint={ayudaClave()}>
              <input className="field-input" type="password" value={f.password} maxLength={120} autoComplete="new-password"
                disabled={!keyReady} onChange={(e) => setF({ ...f, password: e.target.value })} />
            </Field>
          </>
        )}
      </div>
      {real && <FelLiveConfirm name={fel.companyName} checked={confirmado} onChange={setConfirmado} />}
      {errors._ && <div className="field-error" role="alert" style={{ marginTop: 12 }}>{errors._}</div>}
    </Modal>
  );
}
