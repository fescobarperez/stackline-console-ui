import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import '../i18n/index.js';
import i18n from 'i18next';
import Certifiers from './Certifiers.jsx';
import { ToastProvider } from '../components/Toast.jsx';
import { ApiError } from '../api/client.js';

// Backend falso con la forma de /api/platform/fel (API.md → «Certificadores FEL»).
const back = vi.hoisted(() => ({ certificadores: [], llave: true, empresas: [], pedidos: [], falla: null }));
vi.mock('../api/client.js', async (original) => {
  const mandar = (metodo, responder) => async (path, body) => {
    back.pedidos.push([metodo, path, body]);
    if (back.falla) throw back.falla;
    return responder(path, body);
  };
  return {
    ...(await original()),
    api: {
      get: async (path) => (path.endsWith('/fel/certifiers')
        ? { certifiers: back.certificadores, certifierCodes: ['digifact'], credentialsKeyReady: back.llave }
        : back.empresas),
      post: mandar('POST', (path) => (path.endsWith('/test') ? { ok: true, message: 'Conexión correcta con Digifact (pruebas).' } : {})),
      patch: mandar('PATCH', () => ({})),
      put: mandar('PUT', (path, b) => ({ certifier: b.certifierId ? { id: b.certifierId, code: 'digifact', name: 'Digifact' } : null })),
    },
  };
});

const digifact = { id: 1, code: 'digifact', name: 'Digifact', testUrl: 'https://p.test/api', prodUrl: 'https://x.test/api', active: true, companiesCount: 1 };
const empresa = (companyId, companyName, extra = {}) => ({
  companyId, companyName, companyCode: `E${companyId}`, companyStatus: 'active', moduleEnabled: true, certifier: null,
  environment: null, username: null, hasPassword: false, issuerNit: '44653948', issuerNitValid: true, updatedBy: null, updatedAt: null, ...extra,
});
const conDigifact = { certifier: { id: 1, code: 'digifact', name: 'Digifact' }, environment: 'pruebas', username: 'USER_TEST', hasPassword: true };

function montar(role = 'owner') {
  render(<MemoryRouter><ToastProvider><Certifiers session={{ operator: { role } }} /></ToastProvider></MemoryRouter>);
}
// Fila en escritorio, tarjeta en tablet y teléfono.
const fila = async (nombre) => (await screen.findByText(nombre)).closest('tr, .tbl-card');
const abrir = async (nombre, boton) => {
  fireEvent.click(within(await fila(nombre)).getByRole('button', { name: boton }));
  return screen.findByRole('dialog');
};

describe('Certificadores FEL', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('es');
    Object.assign(back, {
      certificadores: [digifact], llave: true, pedidos: [], falla: null,
      empresas: [empresa(1, 'Zapatería', conDigifact), empresa(2, 'Abarrotería'),
        empresa(3, 'Ferretería', { ...conDigifact, hasPassword: false, moduleEnabled: false }),
        empresa(4, 'Panadería', { ...conDigifact, issuerNit: null, issuerNitValid: false })],
    });
  });

  it('muestra el registro y qué le falta a cada empresa', async () => {
    montar();
    expect(within(await fila('Zapatería')).getByText('Configurado')).toBeInTheDocument();
    expect(within(await fila('Zapatería')).getByText('Digifact · Pruebas')).toBeInTheDocument();
    expect(within(await fila('Abarrotería')).getByText('Sin certificador')).toBeInTheDocument();
    expect(within(await fila('Ferretería')).getByText('Faltan credenciales')).toBeInTheDocument();
    expect(within(await fila('Ferretería')).getByText('Sin FEL en su plan')).toBeInTheDocument();
    expect(within(await fila('Panadería')).getByText('Falta un NIT válido')).toBeInTheDocument();
    expect(screen.getByText('1 empresa')).toBeInTheDocument();
    // La pantalla no promete lo que aún no hace.
    expect(screen.getByText(/certificación de documentos sigue simulada/)).toBeInTheDocument();
  });

  it('asigna un certificador con su ambiente y su cuenta', async () => {
    montar();
    const dlg = await abrir('Abarrotería', 'Asignar');
    expect(within(dlg).getByLabelText('Certificador')).toHaveValue('1');
    fireEvent.change(within(dlg).getByLabelText('Usuario'), { target: { value: ' USER_TEST ' } });
    expect(within(dlg).getByText('Entra como GT.000044653948.USER_TEST')).toBeInTheDocument();
    const clave = within(dlg).getByLabelText('Contraseña');
    expect(clave).toHaveAttribute('type', 'password');
    fireEvent.change(clave, { target: { value: 'secreta' } });
    fireEvent.click(within(dlg).getByRole('button', { name: 'Guardar' }));

    expect(await screen.findByText('Certificador guardado')).toBeInTheDocument();
    expect(back.pedidos).toEqual([['PUT', '/api/platform/companies/2/fel',
      { certifierId: 1, environment: 'pruebas', username: 'USER_TEST', password: 'secreta' }]]);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('al pasar a producción exige la contraseña de esa cuenta', async () => {
    montar();
    const dlg = await abrir('Zapatería', 'Cambiar');
    expect(within(dlg).getByText(/Déjala vacía para conservarla/)).toBeInTheDocument();
    fireEvent.change(within(dlg).getByLabelText('Ambiente'), { target: { value: 'produccion' } });
    fireEvent.click(within(dlg).getByRole('button', { name: 'Guardar' }));
    expect(within(dlg).getByLabelText('Contraseña')).toHaveAttribute('aria-invalid', 'true');
    expect(back.pedidos).toEqual([]);

    fireEvent.change(within(dlg).getByLabelText('Contraseña'), { target: { value: 'otra' } });
    fireEvent.click(within(dlg).getByRole('button', { name: 'Guardar' }));
    await waitFor(() => expect(back.pedidos[0][2]).toMatchObject({ environment: 'produccion', password: 'otra' }));
  });

  it('quitarlo avisa que borra las credenciales', async () => {
    montar();
    const dlg = await abrir('Zapatería', 'Cambiar');
    fireEvent.change(within(dlg).getByLabelText('Certificador'), { target: { value: '' } });
    expect(within(dlg).getByText(/se borran el usuario y la contraseña/)).toBeInTheDocument();
    expect(within(dlg).queryByLabelText('Usuario')).toBeNull();
    fireEvent.click(within(dlg).getByRole('button', { name: 'Quitar certificador' }));
    expect(await screen.findByText('Certificador quitado')).toBeInTheDocument();
    expect(back.pedidos[0]).toEqual(['PUT', '/api/platform/companies/1/fel', { certifierId: null }]);
  });

  it('lo que rechaza el servidor se ve en su campo y no cierra el diálogo', async () => {
    montar();
    const dlg = await abrir('Abarrotería', 'Asignar');
    back.falla = new ApiError(400, 'Revisa los datos', { code: 'VALIDATION', fields: { username: 'Máximo 120 caracteres' } });
    fireEvent.click(within(dlg).getByRole('button', { name: 'Guardar' }));
    expect(await within(dlg).findByText('Máximo 120 caracteres')).toBeInTheDocument();
  });

  it('registra un certificador con sus direcciones sugeridas', async () => {
    back.certificadores = [];
    back.empresas = [];
    montar();
    fireEvent.click(await screen.findByRole('button', { name: 'Nuevo certificador' }));
    const dlg = await screen.findByRole('dialog');
    expect(within(dlg).getByLabelText('Dirección de pruebas')).toHaveValue('https://testnucgt.digifact.com/api');
    fireEvent.change(within(dlg).getByLabelText('Dirección de producción'), { target: { value: 'http://inseguro.test' } });
    fireEvent.click(within(dlg).getByRole('button', { name: 'Guardar' }));
    expect(within(dlg).getByText('Dirección https válida, sin parámetros')).toBeInTheDocument();
    expect(back.pedidos).toEqual([]);

    fireEvent.change(within(dlg).getByLabelText('Dirección de producción'), { target: { value: 'https://prod.test/api' } });
    fireEvent.click(within(dlg).getByRole('button', { name: 'Guardar' }));
    await waitFor(() => expect(back.pedidos[0]).toEqual(['POST', '/api/platform/fel/certifiers',
      { code: 'digifact', name: 'Digifact', testUrl: 'https://testnucgt.digifact.com/api', prodUrl: 'https://prod.test/api' }]));
  });

  it('sin integraciones libres explica por qué no se puede agregar otro', async () => {
    montar();
    fireEvent.click(await screen.findByRole('button', { name: 'Nuevo certificador' }));
    const dlg = await screen.findByRole('dialog');
    expect(within(dlg).getByText(/requiere programar su integración/)).toBeInTheDocument();
    expect(within(dlg).getByRole('button', { name: 'Guardar' })).toBeDisabled();
  });

  it('no se desactiva uno en uso', async () => {
    montar();
    fireEvent.click(await screen.findByRole('button', { name: 'Editar' }));
    const dlg = await screen.findByRole('dialog');
    fireEvent.click(within(dlg).getByRole('switch'));
    back.falla = new ApiError(409, 'Lo usa una empresa: hay que quitárselo antes de desactivarlo', { code: 'CERTIFIER_IN_USE', fields: {} });
    fireEvent.click(within(dlg).getByRole('button', { name: 'Guardar' }));
    expect(await within(dlg).findByText(/Lo usa una empresa/)).toBeInTheDocument();
    expect(back.pedidos[0]).toEqual(['PATCH', '/api/platform/fel/certifiers/1',
      { name: 'Digifact', testUrl: 'https://p.test/api', prodUrl: 'https://x.test/api', active: false }]);
  });

  it('sin la llave del servidor avisa y no deja escribir la contraseña', async () => {
    back.llave = false;
    montar();
    const dlg = await abrir('Abarrotería', 'Asignar');
    expect(screen.getByText(/se puede asignar un certificador, pero no guardar su contraseña/)).toBeInTheDocument();
    expect(within(dlg).getByLabelText('Contraseña')).toBeDisabled();
  });

  it('soporte prueba la conexión pero no cambia nada', async () => {
    montar('support');
    fireEvent.click(within(await fila('Zapatería')).getByRole('button', { name: 'Probar' }));
    expect(await screen.findByText('Conexión correcta con Digifact (pruebas).')).toBeInTheDocument();
    expect(back.pedidos).toEqual([['POST', '/api/platform/companies/1/fel/test', {}]]);
    // Solo se prueba lo que ya tiene todo.
    expect(screen.getAllByRole('button', { name: 'Probar' })).toHaveLength(1);
    ['Asignar', 'Cambiar', 'Editar', 'Nuevo certificador'].forEach((name) => expect(screen.queryByRole('button', { name })).toBeNull());
  });

  it('quien solo mira no ve acciones', async () => {
    montar('viewer');
    expect(within(await fila('Zapatería')).queryByRole('button')).toBeNull();
  });
});
