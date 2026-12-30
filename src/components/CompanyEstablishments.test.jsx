import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import '../i18n/index.js';
import i18n from 'i18next';
import CompanyEstablishments from './CompanyEstablishments.jsx';
import { ToastProvider } from './Toast.jsx';

// Backend falso con la forma de /api/platform/companies/{id}/establishments (API.md).
const back = vi.hoisted(() => ({ guardados: [], rechaza: null }));
vi.mock('../api/platform.js', async (original) => {
  const guarda = async (...args) => { back.guardados.push(args); if (back.rechaza) throw back.rechaza; return {}; };
  return { ...(await original()), createEstablishment: guarda, updateEstablishment: guarda };
});

const central = {
  id: 3, satCode: 1, commercialName: 'Madera Viva', address: '5a avenida 1-10', phone: null,
  postalCode: '01001', municipality: 'Guatemala', department: 'Guatemala',
};
const empresa = {
  id: 2, status: 'active',
  establishments: [central, { id: 4, satCode: 2, commercialName: 'Zona 10', address: null }],
  branches: [
    { id: 5, name: 'Central', address: null, establishmentId: 3, status: 'active' },
    { id: 6, name: 'Bodega', address: 'Km 15', establishmentId: null, status: 'active' },
  ],
};
const recarga = vi.fn();
const montar = (company = empresa, role = 'owner') => render(
  <ToastProvider><CompanyEstablishments company={company} operator={{ role }} onChanged={recarga} /></ToastProvider>,
);
const escribir = (dlg, label, value) => fireEvent.change(within(dlg).getByLabelText(label), { target: { value } });

describe('establecimientos de la empresa', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('es');
    Object.assign(back, { guardados: [], rechaza: null });
    recarga.mockClear();
  });

  it('dice con cuál factura cada sucursal y a cuál le faltan datos', () => {
    montar();
    const fila = (nombre) => screen.getByText(nombre).closest('tr');
    expect(within(fila('Central')).getByText('#1 · Madera Viva')).toBeInTheDocument();
    expect(within(fila('Bodega')).getByText('El de Certificador FEL')).toBeInTheDocument();
    expect(within(fila('#2 · Zona 10')).getByText('Faltan datos')).toBeInTheDocument();
    expect(screen.getAllByText('Faltan datos')).toHaveLength(1);
  });

  it('agrega uno y recarga la ficha', async () => {
    montar();
    fireEvent.click(screen.getByRole('button', { name: 'Agregar' }));
    const dlg = await screen.findByRole('dialog', { name: 'Agregar establecimiento' });
    escribir(dlg, 'Código de establecimiento', '3a');
    escribir(dlg, 'Nombre comercial', ' Mixco ');
    escribir(dlg, 'Dirección', 'Calzada Roosevelt 10-20');
    escribir(dlg, 'Municipio', 'Mixco');
    escribir(dlg, 'Departamento', 'Guatemala');
    escribir(dlg, 'Código postal', '01057');
    fireEvent.click(within(dlg).getByRole('button', { name: 'Guardar' }));

    expect(await screen.findByText('Establecimiento guardado')).toBeInTheDocument();
    expect(back.guardados).toEqual([[2, {
      satCode: 3, commercialName: 'Mixco', address: 'Calzada Roosevelt 10-20', municipality: 'Mixco',
      department: 'Guatemala', postalCode: '01057', phone: null,
    }]]);
    expect(recarga).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('corrige uno y, si el ERP lo rechaza, lo dice en su campo sin perder lo escrito', async () => {
    back.rechaza = Object.assign(new Error('Revisa'), { fields: { satCode: 'La empresa ya tiene un establecimiento con ese número' } });
    montar();
    fireEvent.click(screen.getByRole('button', { name: 'Editar #2 · Zona 10' }));
    const dlg = await screen.findByRole('dialog', { name: 'Editar establecimiento' });
    expect(within(dlg).getByLabelText('Nombre comercial')).toHaveValue('Zona 10');
    escribir(dlg, 'Código de establecimiento', '1');
    fireEvent.click(within(dlg).getByRole('button', { name: 'Guardar' }));

    expect(await within(dlg).findByText(/ya tiene un establecimiento con ese número/)).toBeInTheDocument();
    expect(within(dlg).getByLabelText('Código de establecimiento')).toHaveValue('1');
    expect(back.guardados[0].slice(0, 2)).toEqual([2, 4]);
    await waitFor(() => expect(within(dlg).getByRole('button', { name: 'Guardar' })).toBeEnabled());
    expect(recarga).not.toHaveBeenCalled();
  });

  it('sin ninguno lo explica, y solo el dueño los cambia', () => {
    const { unmount } = montar({ ...empresa, establishments: [] });
    expect(screen.getByText(/Todavía no hay ninguno/)).toBeInTheDocument();
    unmount();
    for (const [company, role] of [[empresa, 'support'], [{ ...empresa, status: 'cancelled' }, 'owner']]) {
      const vista = montar(company, role);
      expect(screen.queryByRole('button', { name: /Agregar|Editar/ })).toBeNull();
      vista.unmount();
    }
  });
});
