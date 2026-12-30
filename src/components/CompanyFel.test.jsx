import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import '../i18n/index.js';
import i18n from 'i18next';
import CompanyFel from './CompanyFel.jsx';
import { ToastProvider } from './Toast.jsx';

// Backend falso con la forma de /api/platform/companies/{id}/fel (API.md).
const back = vi.hoisted(() => ({ fel: null, guardados: [], lecturas: 0, falla: null, rechaza: null, prueba: null }));
vi.mock('../api/platform.js', async (original) => ({
  ...(await original()),
  getCompanyFel: async () => { back.lecturas += 1; if (back.falla) throw back.falla; return back.fel; },
  getFelCertifiers: async () => ({ certifiers: [{ id: 1, code: 'digifact', name: 'Digifact', active: true }], certifierCodes: ['digifact'], credentialsKeyReady: true }),
  saveCompanyFel: async (id, datos) => { back.guardados.push([id, datos]); if (back.rechaza) throw back.rechaza; back.fel = { ...back.fel, ...COMPLETA, ...datos }; return back.fel; },
  testCompanyFel: async () => back.prueba || ({ ok: false, message: 'Digifact rechazó el usuario o la contraseña (HTTP 401).' }),
}));

const COMPLETA = {
  certifier: { id: 1, code: 'digifact', name: 'Digifact' }, environment: 'pruebas', username: 'USER_TEST', hasPassword: true,
  updatedBy: 'Fernando', updatedAt: '2026-12-23T18:00:00Z',
};
const NADA = {
  companyId: 2, companyName: 'Madera Viva', moduleEnabled: true, certifier: null, environment: null, username: null,
  hasPassword: false, issuerNit: '44653948', issuerNitValid: true, updatedBy: null, updatedAt: null,
};
const empresa = { id: 2, name: 'Madera Viva', status: 'active' };

const vista = (company = empresa, role = 'owner') => <ToastProvider><CompanyFel company={company} operator={{ role }} /></ToastProvider>;

describe('certificador FEL en la ficha', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('es');
    Object.assign(back, { fel: NADA, guardados: [], lecturas: 0, falla: null, rechaza: null, prueba: null });
  });

  it('asigna desde la ficha y muestra lo guardado, sin la contraseña', async () => {
    render(vista());
    expect(await screen.findByText('Sin certificador')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Asignar' }));
    const dlg = await screen.findByRole('dialog', { name: 'Certificador de Madera Viva' });
    fireEvent.change(within(dlg).getByLabelText('Usuario'), { target: { value: 'USER_TEST' } });
    fireEvent.change(within(dlg).getByLabelText('Contraseña'), { target: { value: 'secreta' } });
    fireEvent.click(within(dlg).getByRole('button', { name: 'Guardar' }));

    expect(await screen.findByText('Configurado')).toBeInTheDocument();
    expect(back.guardados).toEqual([[2, { certifierId: 1, environment: 'pruebas', username: 'USER_TEST', password: 'secreta' }]]);
    expect(screen.getByText('Guardada')).toBeInTheDocument();
    expect(screen.getByText(/Fernando/)).toBeInTheDocument();
    expect(document.body.textContent).not.toContain('secreta');
  });

  it('prueba la conexión y dice por qué falló', async () => {
    back.fel = { ...NADA, ...COMPLETA };
    render(vista(empresa, 'support'));
    fireEvent.click(await screen.findByRole('button', { name: 'Probar conexión' }));
    expect(await screen.findByText(/rechazó el usuario o la contraseña/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Cambiar' })).toBeNull();
  });

  it('avisa si le falta un NIT válido o FEL en su plan', async () => {
    back.fel = { ...NADA, ...COMPLETA, issuerNit: '123', issuerNitValid: false, moduleEnabled: false };
    render(vista());
    expect(await screen.findByText(/Sin un NIT válido no puede entrar/)).toBeInTheDocument();
    expect(screen.getByText(/Su plan no incluye Facturación FEL/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Probar conexión' })).toBeNull();
  });

  it('si no se puede leer, lo dice ahí mismo y deja reintentar', async () => {
    back.falla = new Error('Not Found');
    render(vista());
    expect(await screen.findByRole('alert')).toHaveTextContent('Not Found');
    expect(screen.queryByText('Cargando…')).toBeNull();
    back.falla = null;
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(await screen.findByText('Sin certificador')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  describe('las facturas', () => {
    const LISTA = { ...NADA, ...COMPLETA, certify: false, issuer: null, pendingDocuments: 0 };
    const EMISOR = { name: 'Emisor, S. A.', isrPhrase: 2, ivaWithholder: false, establishmentCode: 2, establishmentName: 'Tienda',
      address: 'CIUDAD', postalCode: '01010', municipality: 'Guatemala', department: 'Guatemala', finalConsumerMax: null };
    const abrir = async (boton) => {
      fireEvent.click(await screen.findByRole('button', { name: boton }));
      return screen.findByRole('dialog', { name: 'Facturas de Madera Viva' });
    };
    const poner = (dlg, campo, value) => fireEvent.change(within(dlg).getByLabelText(campo), { target: { value } });

    it('se activan en pruebas con los datos del emisor, y el nombre sale de la SAT', async () => {
      back.fel = LISTA;
      back.prueba = { ok: true, message: 'Conexión correcta', issuerName: 'Emisor, S. A.' };
      render(vista());
      expect(await screen.findByText(/Simuladas: el ERP genera la autorización/)).toBeInTheDocument();
      const dlg = await abrir('Activar');
      fireEvent.click(within(dlg).getByRole('switch', { name: /Certificar las facturas/ }));
      fireEvent.click(within(dlg).getByRole('button', { name: 'Traerlo de la SAT' }));
      await waitFor(() => expect(within(dlg).getByLabelText('Nombre ante la SAT')).toHaveValue('Emisor, S. A.'));
      Object.entries({ 'Cómo paga el ISR': '2', 'Código de establecimiento': '2', 'Nombre del establecimiento': 'Tienda', 'Dirección': 'CIUDAD',
        'Código postal': '01010', Municipio: 'Guatemala', Departamento: 'Guatemala' }).forEach(([k, v]) => poner(dlg, k, v));
      fireEvent.click(within(dlg).getByRole('button', { name: 'Guardar' }));
      expect(await screen.findByText('Facturas de prueba')).toBeInTheDocument();
      expect(back.guardados).toEqual([[2, { certifierId: 1, environment: 'pruebas', username: 'USER_TEST', password: '', certify: true, issuer: EMISOR }]]);
      expect(screen.getByText('Sujeto a retención definitiva ISR')).toBeInTheDocument();
      expect(screen.getByText('2 · Tienda')).toBeInTheDocument();
    });

    it('en producción pide confirmarlo', async () => {
      back.fel = { ...LISTA, environment: 'produccion', issuer: EMISOR };
      render(vista());
      const dlg = await abrir('Activar');
      const guardar = within(dlg).getByRole('button', { name: 'Guardar' });
      expect(guardar).toBeEnabled();
      fireEvent.click(within(dlg).getByRole('switch', { name: /Certificar las facturas/ }));
      expect(guardar).toBeDisabled();
      fireEvent.click(within(dlg).getByRole('checkbox', { name: /emite una factura real ante la SAT/ }));
      fireEvent.click(guardar);
      expect(await screen.findByText('Facturas reales')).toBeInTheDocument();
    });

    it('pasar la cuenta de pruebas a producción también lo confirma', async () => {
      back.fel = { ...LISTA, certify: true, issuer: EMISOR };
      render(vista());
      fireEvent.click(await screen.findByRole('button', { name: 'Cambiar' }));
      const dlg = await screen.findByRole('dialog', { name: 'Certificador de Madera Viva' });
      poner(dlg, 'Ambiente', 'produccion');
      poner(dlg, 'Contraseña', 'otra');
      expect(within(dlg).getByRole('button', { name: 'Guardar' })).toBeDisabled();
      fireEvent.click(within(dlg).getByRole('checkbox', { name: /factura real/ }));
      expect(within(dlg).getByRole('button', { name: 'Guardar' })).toBeEnabled();
    });

    it('lo que falta se dice en su campo, y lo de la cuenta abajo', async () => {
      back.fel = LISTA;
      back.rechaza = Object.assign(new Error('Revisa los datos'), { fields: { 'issuer.postalCode': 'Son cinco dígitos', certify: 'Falta un NIT válido de la empresa' } });
      render(vista());
      const dlg = await abrir('Activar');
      fireEvent.click(within(dlg).getByRole('button', { name: 'Guardar' }));
      expect(await within(dlg).findByText('Son cinco dígitos')).toBeInTheDocument();
      expect(within(dlg).getByRole('alert')).toHaveTextContent('Falta un NIT válido de la empresa');
    });

    it('sin la cuenta completa no se activan, y avisa de las que están por salir', async () => {
      back.fel = { ...LISTA, hasPassword: false, pendingDocuments: 1 };
      render(vista());
      expect(await screen.findByRole('button', { name: 'Activar' })).toBeDisabled();
      expect(screen.getByText(/1 factura por certificar/)).toBeInTheDocument();
    });
  });

  it('una empresa cancelada ya no se edita, y al cambiar su plan se vuelve a leer', async () => {
    const { rerender } = render(vista({ ...empresa, status: 'cancelled' }));
    await screen.findByText('Sin certificador');
    expect(screen.queryByRole('button', { name: 'Asignar' })).toBeNull();
    back.fel = { ...NADA, moduleEnabled: false };
    rerender(vista({ ...empresa }));
    expect(await screen.findByText(/Su plan no incluye Facturación FEL/)).toBeInTheDocument();
    await waitFor(() => expect(back.lecturas).toBe(2));
  });
});
