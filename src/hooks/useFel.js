// Certificador FEL de una empresa: lo que comparten la página de certificadores
// y la ficha.
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useToast } from '../components/Toast.jsx';
import { testCompanyFel } from '../api/platform.js';

export function useEnvironmentLabel() {
  const { t } = useTranslation();
  return (e) => ({ pruebas: t('fel.env.pruebas', 'Pruebas'), produccion: t('fel.env.produccion', 'Producción') }[e] || e);
}

/** Prueba la conexión con lo guardado y avisa el resultado. `testing`: id de la empresa en curso. */
export function useFelTest() {
  const toast = useToast();
  const [testing, setTesting] = useState(null);
  const test = useCallback(async (companyId) => {
    setTesting(companyId);
    try {
      const r = await testCompanyFel(companyId);
      toast(r.message, r.ok ? 'success' : 'danger');
    } catch (e) {
      toast(e.message, 'danger');
    } finally {
      setTesting(null);
    }
  }, [toast]);
  return { testing, test };
}

/** La frase del ISR que lleva la factura, por su código de la SAT. */
export function useIsrPhrase() {
  const { t } = useTranslation();
  return (n) => ({
    1: t('fel.issuer.isr1', 'Sujeto a pagos trimestrales ISR'),
    2: t('fel.issuer.isr2', 'Sujeto a retención definitiva ISR'),
  }[n] || '—');
}
