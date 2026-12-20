import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import '../i18n/index.js';
import i18n from 'i18next';
import CompanyPermissions from './CompanyPermissions.jsx';
import { ToastProvider } from './Toast.jsx';
import { ConfirmProvider } from './ConfirmDialog.jsx';

// Backend falso con la forma de /api/platform/companies/{id}/permissions y
// …/permission-denials (API.md → «Permisos del rol de una empresa»).
const back = vi.hoisted(() => ({ modo: null, negaciones: [], guardados: [], dias: [] }));

vi.mock('../api/platform.js', async (original) => ({
  ...(await original()),
  getPermissionMode: async () => back.modo,
  savePermissionMode: async (id, mode) => {
    back.guardados.push([id, mode]);
    back.modo = { ...back.modo, mode, effectiveMode: mode || back.modo.defaultMode };
    return back.modo;
  },
  listPermissionDenials: async (id, days) => {
    back.dias.push(days);
    return back.negaciones;
  },
}));

const negacion = (extra = {}) => ({
  method: 'POST', rule: 'POST /api/sales/*/void', required: ['billing|eliminar'],
  requiredLabels: ['Facturación · eliminar'], roleId: 4, roleName: 'Cajero', viaAgent: false,
  enforced: false, hits: 3, lastAt: '2026-12-19T23:40:00Z', lastPath: '/api/sales/913/void', lastUser: 'Ana López',
  ...extra,
});

const empresa = { id: 2, name: 'Madera Viva', status: 'active' };
const owner = { id: 1, name: 'Fernando', role: 'owner' };
const soporte = { id: 2, name: 'Sofía', role: 'support' };

function montar(operator = owner) {
  render(<ToastProvider><ConfirmProvider><CompanyPermissions company={empresa} operator={operator} /></ConfirmProvider></ToastProvider>);
}
const selectorModo = () => screen.getByLabelText('Modo de los permisos');

describe('permisos del rol en la ficha', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('es');
    back.modo = { mode: null, defaultMode: 'audit', effectiveMode: 'audit' };
    back.negaciones = [];
    back.guardados = [];
    back.dias = [];
  });

  it('muestra el modo que rige y lo que se habría negado', async () => {
    back.negaciones = [
      negacion(),
      negacion({ method: 'POST', rule: '/api/purchase-invoices', required: ['purchases|crear'], requiredLabels: ['Compras y OCs · crear'], viaAgent: true, hits: 1, roleId: null, roleName: null }),
    ];
    montar();

    expect(await screen.findByText('Del servidor')).toBeTruthy();
    expect(screen.getByText(/deja pasar todo y anota/)).toBeTruthy();
    expect(await screen.findByText('Facturación · eliminar')).toBeTruthy();
    expect(screen.getByText('POST /api/sales/*/void')).toBeTruthy();
    expect(screen.getByText('POST /api/purchase-invoices')).toBeTruthy();
    expect(screen.getByText('Sin rol')).toBeTruthy();
    expect(screen.getAllByText('Solo anotado')).toHaveLength(2);
    expect(screen.getByText('Vía TINO')).toBeTruthy();
    expect(screen.getByText('4 veces en los últimos 7 días')).toBeTruthy();
  });

  it('antes de aplicar avisa cuántas operaciones se habrían negado', async () => {
    back.negaciones = [negacion({ hits: 12 })];
    montar();
    await screen.findByText('Facturación · eliminar');

    fireEvent.change(selectorModo(), { target: { value: 'enforce' } });
    const dlg = await screen.findByRole('alertdialog');
    expect(within(dlg).getByText(/se habrían negado 12 operaciones/)).toBeTruthy();
    fireEvent.click(within(dlg).getByText('Aplicar'));

    await waitFor(() => expect(back.guardados).toEqual([[2, 'enforce']]));
    expect(await screen.findByText(/rechaza lo que el rol/)).toBeTruthy();
    expect(screen.queryByText('Del servidor')).toBeNull();
  });

  it('si se cancela la confirmación no cambia nada', async () => {
    montar();
    await screen.findByText('Sin operaciones negadas en este período.');

    fireEvent.change(selectorModo(), { target: { value: 'enforce' } });
    const dlg = await screen.findByRole('alertdialog');
    expect(within(dlg).getByText(/No hubo operaciones negadas/)).toBeTruthy();
    fireEvent.click(within(dlg).getByText('Cancelar'));

    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(back.guardados).toEqual([]);
  });

  it('volver a auditar no pide confirmación', async () => {
    back.modo = { mode: 'enforce', defaultMode: 'audit', effectiveMode: 'enforce' };
    montar();
    await screen.findByText(/rechaza lo que el rol/);

    fireEvent.change(selectorModo(), { target: { value: '' } });
    await waitFor(() => expect(back.guardados).toEqual([[2, null]]));
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });

  it('quien no es owner lo ve pero no lo cambia', async () => {
    montar(soporte);
    await screen.findByText('Del servidor');
    expect(selectorModo().disabled).toBe(true);
    expect(screen.getByText('Solo un owner puede cambiarlo.')).toBeTruthy();
  });

  it('el período vuelve a pedir las negaciones', async () => {
    montar();
    await screen.findByText('Sin operaciones negadas en este período.');
    fireEvent.change(screen.getByLabelText('Período'), { target: { value: '30' } });
    await waitFor(() => expect(back.dias).toContain(30));
  });
});
