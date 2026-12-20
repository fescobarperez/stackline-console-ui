// Herramientas de un agente por canal. El agente tiene las suyas (las del tipo
// menos las que quitó la empresa); aquí se quitan además por canal, por
// ejemplo los stickers fuera de WhatsApp o enviar la cotización donde no hay un
// cliente al otro lado. Nada de aquí agrega herramientas.
import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import Modal from './Modal.jsx';
import Button from './Button.jsx';
import Field from './Field.jsx';
import ToolBrowser from './ToolBrowser.jsx';
import { channelLabel } from '../lib/agents.js';
import { agentChannelAssignments, coversTool, expandExcluded, mergeExcluded } from '../lib/channelTools.js';

export default function ChannelToolsDialog({ agent, channels, tools, onClose, onSubmit, onSaved }) {
  const { t } = useTranslation();
  const asignaciones = useMemo(() => agentChannelAssignments(agent, channels), [agent, channels]);
  // Las del agente, una por herramienta del catálogo que cubren (un patrón con * cubre varias).
  const delAgente = useMemo(() => tools.filter((x) => agent.effective.tools.some((g) => coversTool(g.pattern, x.name))),
    [agent, tools]);
  const [clave, setClave] = useState(asignaciones[0]?.key ?? '');
  const [quitadas, setQuitadas] = useState(() => Object.fromEntries(asignaciones.map((a) =>
    [a.key, new Set(expandExcluded(a.excluded, delAgente))])));
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);

  const actual = asignaciones.find((a) => a.key === clave);
  const fuera = quitadas[clave] || new Set();
  const nombre = (a) => (a.audience === 'personal'
    ? t('ta.audienceStaff', '{{channel}} (personal)', { channel: channelLabel(a.channel, t) })
    : channelLabel(a.channel, t));
  const alternar = (tool) => setQuitadas((q) => {
    const s = new Set(q[clave]);
    if (s.has(tool)) s.delete(tool); else s.add(tool);
    return { ...q, [clave]: s };
  });

  const guardar = async () => {
    setErrors({});
    const cambios = asignaciones.filter((a) => {
      const antes = new Set(expandExcluded(a.excluded, delAgente));
      const ahora = quitadas[a.key];
      return antes.size !== ahora.size || [...ahora].some((x) => !antes.has(x));
    });
    if (!cambios.length) { onClose(); return; }
    setBusy(true);
    try {
      for (const a of cambios) {
        await onSubmit({ channelId: a.channel.id, audience: a.audience, tools: mergeExcluded(a.excluded, delAgente, tools, quitadas[a.key]) });
      }
      onSaved();
    } catch (err) { setErrors({ _: err.fields?.tools || err.message }); setBusy(false); }
  };

  return (
    <Modal title={t('ta.channelToolsTitle', 'Herramientas de {{name}} por canal', { name: agent.name })}
      onClose={onClose} busy={busy}
      footer={<>
        <Button variant="ghost" onClick={onClose} disabled={busy}>{t('common.cancel', 'Cancelar')}</Button>
        <Button variant="accent" onClick={guardar} disabled={busy || !asignaciones.length}>
          {busy ? t('common.saving', 'Guardando…') : t('common.save', 'Guardar')}
        </Button>
      </>}>
      <p className="field-hint" style={{ marginTop: 0 }}>
        {t('ta.channelToolsHint', 'Quita lo que no tiene sentido en un canal, por ejemplo los stickers fuera de WhatsApp o enviar la cotización donde no hay un cliente al otro lado. En los demás canales el agente las conserva.')}
      </p>
      {asignaciones.length === 0 ? (
        <p className="field-hint">{t('ta.channelToolsNone', 'Asígnale un canal a este agente para elegir qué ofrece en cada uno.')}</p>
      ) : (
        <>
          <div className="form-grid" style={{ marginTop: 0 }}>
            <Field label={t('ta.channel', 'Canal')}
              hint={t('ta.channelToolsOffered', 'Ofrece {{n}} de {{total}}', { n: delAgente.length - fuera.size, total: delAgente.length })}>
              <select className="field-input" value={clave} onChange={(e) => setClave(e.target.value)}>
                {asignaciones.map((a) => <option key={a.key} value={a.key}>{nombre(a)}</option>)}
              </select>
            </Field>
          </div>
          {actual && (
            <div style={{ marginTop: 8 }}>
              <ToolBrowser tools={delAgente} className="module-checks" isSelected={(x) => !fuera.has(x.name)} renderItem={(x) => (
                <label key={x.name} className={`module-check ${fuera.has(x.name) ? '' : 'on'}`}>
                  <input type="checkbox" checked={!fuera.has(x.name)} onChange={() => alternar(x.name)} />
                  <span>
                    <span className="module-check-name mono">{x.name}{x.mode === 'write' && <span className="badge-m3 warning" style={{ marginLeft: 6 }}>{t('ai.write', 'Escribe')}</span>}</span>
                    <span className="field-hint">{x.description}</span>
                  </span>
                </label>
              )} />
            </div>
          )}
        </>
      )}
      {errors._ && <div className="field-error" role="alert" style={{ marginTop: 12 }}>{errors._}</div>}
    </Modal>
  );
}
