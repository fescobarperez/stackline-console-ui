import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import '../i18n/index.js';
import i18n from 'i18next';
import InvoiceDesigns from './InvoiceDesigns.jsx';
import InvoiceDesignEditor from './InvoiceDesignEditor.jsx';
import CompanyInvoiceDesigns from '../components/CompanyInvoiceDesigns.jsx';
import { ConfirmProvider } from '../components/ConfirmDialog.jsx';
import { ToastProvider } from '../components/Toast.jsx';
import { ApiError } from '../api/client.js';

// ERP falso con la forma de API.md → «Diseños de factura».
const back = vi.hoisted(() => ({ designs: [], deEmpresa: [], pedidos: [], fallas: {} }));
vi.mock('../api/client.js', async (original) => {
  const busca = (path) => back.designs.find((d) => String(d.id) === path.split('/invoice-designs/')[1].split('/')[0]);
  const cambia = (d, cambios) => { Object.assign(d, cambios); return { ...d }; };
  const guarda = (d, b) => cambia(d, { name: b.name, style: b.style, company: b.companyId ? { id: b.companyId, name: 'Madera Viva' } : null });
  const mandar = (metodo, responder) => async (path, body) => {
    const corta = path.replace('/api/platform', '');
    back.pedidos.push([metodo, corta, body]);
    const falla = back.fallas[`${metodo} ${corta}`];
    if (falla) throw falla;
    return responder(corta, body);
  };
  return {
    ...(await original()),
    api: {
      get: async (path) => {
        if (back.fallas[`GET ${path.replace('/api/platform', '')}`]) throw back.fallas[`GET ${path.replace('/api/platform', '')}`];
        if (path.includes('/companies/')) return { companyId: 7, designs: back.deEmpresa };
        if (path.includes('/companies')) return { items: [{ id: 7, name: 'Madera Viva', status: 'active' }, { id: 8, name: 'Ya se fue', status: 'cancelled' }], counts: {} };
        return { designs: back.designs.map((d) => ({ ...d })), bases: { roll_80: ['classic', 'modern'], half_letter: ['classic', 'modern', 'band'], letter: ['classic', 'modern', 'band'] } };
      },
      post: mandar('POST', (path, b) => {
        if (path.endsWith('/preview')) return { html: `<p>${b.style.paper} ${b.style.base} ${b.style.options.color} ${b.sample}</p>` };
        if (path === '/invoice-designs') { const d = { ...back.nuevo, id: 50 }; back.designs.push(d); return guarda(d, b); }
        const d = busca(path);
        if (path.endsWith('/publish')) return cambia(d, { status: 'published', version: (d.version || 0) + 1, changed: false });
        if (path.endsWith('/retire')) return cambia(d, { status: 'retired' });
        const copia = { ...d, id: 60, name: `Copia de ${d.name}`, status: 'draft', version: null, standard: false };
        back.designs.push(copia);
        return { ...copia };
      }),
      put: mandar('PUT', (path, b) => {
        if (!path.startsWith('/companies/')) { const d = busca(path); return cambia(guarda(d, b) && d, { changed: d.version != null }); }
        const id = Number(path.split('/').pop());
        back.deEmpresa = back.deEmpresa.map((d) => (d.id === id ? { ...d, enabled: b.enabled, areas: b.enabled ? d.areas : [] } : d));
        return { companyId: 7, designs: back.deEmpresa };
      }),
      del: mandar('DELETE', (path) => { back.designs = back.designs.filter((d) => d !== busca(path)); return null; }),
    },
  };
});

const opciones = { color: '#1d6b57', companyColor: false, logo: true, productCode: false, discountColumn: true, payment: true, cashier: true, signature: false };
const estilo = (paper, base = 'classic') => ({ paper, base, options: { ...opciones } });
const diseno = (id, name, extra = {}) => ({
  id, name, status: 'published', standard: false, company: null, style: estilo('letter'), version: 1, changed: false,
  companiesCount: 0, updatedBy: 'Ana', updatedAt: '2026-12-29T10:00:00Z', html: '<p>muestra</p>', ...extra,
});

function abrir(ruta, role = 'owner') {
  const session = { operator: { role } };
  render(
    <MemoryRouter initialEntries={[ruta]}><ToastProvider><ConfirmProvider>
      <Routes>
        <Route path="/disenos" element={<InvoiceDesigns session={session} />} />
        <Route path="/disenos/:id" element={<InvoiceDesignEditor session={session} />} />
      </Routes>
    </ConfirmProvider></ToastProvider></MemoryRouter>,
  );
}
const boton = (name) => screen.getByRole('button', { name });
const mandado = (metodo, path) => back.pedidos.filter(([m, p]) => m === metodo && p === path).map(([, , b]) => b);
const confirmar = async (nombre) => fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: nombre }));

beforeEach(async () => {
  await i18n.changeLanguage('es');
  back.pedidos = [];
  back.fallas = {};
  back.nuevo = diseno(0, '', { status: 'draft', version: null });
  back.designs = [
    diseno(1, 'Rollo estándar', { standard: true, style: estilo('roll_80') }),
    diseno(2, 'Carta verde', { companiesCount: 3 }),
    diseno(3, 'Carta de Madera', { status: 'draft', version: null, company: { id: 7, name: 'Madera Viva' } }),
    diseno(4, 'La de antes', { status: 'retired' }),
  ];
});

describe('Catálogo de diseños', () => {
  it('dice de quién es cada uno y cuántas empresas lo tienen', async () => {
    abrir('/disenos');
    const tarjeta = async (n) => (await screen.findByRole('button', { name: n })).closest('article');
    expect(within(await tarjeta('Rollo estándar')).getByText('Todas las empresas')).toBeTruthy();
    expect(within(await tarjeta('Carta verde')).getByText('3 empresas')).toBeTruthy();
    const suya = await tarjeta('Carta de Madera');
    expect(within(suya).getByText('Borrador')).toBeTruthy();
    expect(within(suya).getByText('Carta · Solo Madera Viva')).toBeTruthy();
    expect(screen.queryByText('La de antes')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /^Retirados/ }));
    expect(await screen.findByText('La de antes')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Media carta/ })).toBeNull();
  });

  it('soporte los ve pero no crea', async () => {
    abrir('/disenos', 'support');
    await screen.findByText('Carta verde');
    expect(screen.queryByRole('button', { name: /Nuevo diseño/ })).toBeNull();
  });
});

describe('Editor de un diseño', () => {
  it('la vista previa sigue lo que se cambia y la venta que se elige', async () => {
    abrir('/disenos/2');
    const marco = await screen.findByTitle('Vista previa');
    expect(marco.getAttribute('srcdoc')).toBe('<p>letter classic #1d6b57 normal</p>');
    expect(marco.getAttribute('sandbox')).toBe('allow-same-origin');
    fireEvent.change(screen.getByLabelText('Base'), { target: { value: 'band' } });
    fireEvent.click(boton('Anulada'));
    await waitFor(() => expect(screen.getByTitle('Vista previa').getAttribute('srcdoc')).toBe('<p>letter band #1d6b57 voided</p>'));
    // Un color a medio escribir no se pide: se queda la última.
    const antes = back.pedidos.length;
    fireEvent.change(screen.getByRole('textbox', { name: 'Color' }), { target: { value: '#1d' } });
    await new Promise((r) => { setTimeout(r, 260); });
    expect(back.pedidos.length).toBe(antes);
  });

  it('en rollo no ofrece lo que no le aplica', async () => {
    abrir('/disenos/2');
    fireEvent.change(await screen.findByLabelText('Base'), { target: { value: 'band' } });
    fireEvent.change(screen.getByLabelText('Papel'), { target: { value: 'roll_80' } });
    expect(screen.getByLabelText('Base').value).toBe('classic');
    expect(screen.queryByLabelText('Elegir color')).toBeNull();
    expect(screen.queryByRole('switch', { name: /Columna de descuento/ })).toBeNull();
    expect(screen.getByRole('switch', { name: /Logo de la empresa/ })).toBeTruthy();
  });

  it('el motivo de la anulación va encendido aunque el diseño sea de antes, y apagarlo lo quita', async () => {
    abrir('/disenos/2');
    const motivo = await screen.findByRole('switch', { name: /Motivo de la anulación/ });
    expect(motivo.checked).toBe(true);
    fireEvent.click(motivo);
    expect(motivo.checked).toBe(false);
    fireEvent.click(boton('Guardar borrador'));
    expect(await screen.findByText('Cambios sin publicar')).toBeTruthy();
    expect(mandado('PUT', '/invoice-designs/2')[0].style.options.hideVoidReason).toBe(true);
  });

  it('«ANULADA» se saca de su lugar, se gira y se le quita el marco, y se ve en la anulada', async () => {
    abrir('/disenos/2');
    const marco = await screen.findByRole('switch', { name: 'Marco' });
    expect(marco.checked).toBe(true);
    expect(screen.getByLabelText('Dónde va').value).toBe('fixed');
    expect(screen.queryByLabelText(/^Giro/)).toBeNull();
    fireEvent.change(screen.getByLabelText('Dónde va'), { target: { value: 'free' } });
    expect(boton('Anulada').getAttribute('aria-pressed')).toBe('true');
    fireEvent.change(screen.getByLabelText('Giro: 0°'), { target: { value: '-30' } });
    fireEvent.change(screen.getByLabelText('Tamaño: 40 % del ancho'), { target: { value: '65' } });
    fireEvent.click(marco);
    fireEvent.click(boton('Guardar borrador'));
    expect(await screen.findByText('Cambios sin publicar')).toBeTruthy();
    expect(mandado('PUT', '/invoice-designs/2')[0].style.options).toMatchObject({ voidMark: { x: 50, y: 50, size: 65, angle: -30 }, voidFrame: false });
    // De vuelta a como estaba no queda nada por guardar.
    fireEvent.change(screen.getByLabelText('Dónde va'), { target: { value: 'fixed' } });
    fireEvent.click(marco);
    fireEvent.click(boton('Guardar borrador'));
    await waitFor(() => expect(mandado('PUT', '/invoice-designs/2')).toHaveLength(2));
    expect(mandado('PUT', '/invoice-designs/2')[1].style.options).toMatchObject({ voidMark: null, voidFrame: null });
  });

  it('en un rollo el marco viene apagado, y el estándar no se arrastra', async () => {
    abrir('/disenos/1');
    const marco = await screen.findByRole('switch', { name: 'Marco' });
    expect(marco.checked).toBe(false);
    expect(marco.disabled && screen.getByLabelText('Dónde va').disabled).toBe(true);
    fireEvent.click(boton('Anulada'));
    fireEvent.load(await screen.findByTitle('Vista previa'));
    expect(screen.queryByRole('group', { name: /arrástralo/ })).toBeNull();
  });

  it('uno nuevo se guarda, y al publicarlo se queda publicado en pantalla', async () => {
    abrir('/disenos/nuevo');
    fireEvent.change(await screen.findByLabelText('Nombre'), { target: { value: ' Carta azul ' } });
    fireEvent.change(await screen.findByLabelText('Para quién'), { target: { value: '7' } });
    expect(screen.queryByRole('option', { name: 'Ya se fue' })).toBeNull();
    fireEvent.click(screen.getByRole('switch', { name: /Línea de firma/ }));
    fireEvent.click(boton('Publicar'));
    expect(await screen.findByText('Publicado · versión 1')).toBeTruthy();
    const [b] = mandado('POST', '/invoice-designs');
    expect(b).toMatchObject({ name: 'Carta azul', companyId: 7, style: { paper: 'letter', options: { signature: true } } });
    expect(mandado('POST', '/invoice-designs/50/publish')).toHaveLength(1);
    await new Promise((r) => { setTimeout(r, 30); });
    expect(screen.getByRole('heading', { name: 'Carta azul' })).toBeTruthy();
    expect(screen.queryByText('Borrador')).toBeNull();
    expect(boton('Publicar').disabled).toBe(true);
  });

  it('publicar uno que ya usan pide confirmar, y guardar no', async () => {
    abrir('/disenos/2');
    fireEvent.click(await screen.findByRole('switch', { name: /Código del producto/ }));
    fireEvent.click(boton('Guardar borrador'));
    expect(await screen.findByText('Cambios sin publicar')).toBeTruthy();
    expect(mandado('POST', '/invoice-designs/2/publish')).toHaveLength(0);
    fireEvent.click(boton('Publicar'));
    expect((await screen.findByRole('alertdialog')).textContent).toContain('3 empresas lo tienen habilitado: sus facturas nuevas saldrán así. Las ya emitidas no cambian.');
    await confirmar('Publicar');
    expect(await screen.findByText('Publicado · versión 2')).toBeTruthy();
    expect(mandado('PUT', '/invoice-designs/2')).toHaveLength(1);
  });

  it('el error de un campo sale en su campo y lo escrito se queda', async () => {
    back.fallas['PUT /invoice-designs/2'] = new ApiError(409, 'Ya hay un diseño con ese nombre', { code: 'DESIGN_TAKEN', fields: { name: 'Ya hay un diseño con ese nombre' } });
    abrir('/disenos/2');
    fireEvent.change(await screen.findByLabelText('Nombre'), { target: { value: 'Rollo estándar' } });
    fireEvent.click(boton('Guardar borrador'));
    expect(await screen.findByText('Ya hay un diseño con ese nombre')).toBeTruthy();
    expect(screen.getByLabelText('Nombre').value).toBe('Rollo estándar');
    fireEvent.change(screen.getByLabelText('Nombre'), { target: { value: 'Otro nombre' } });
    expect(screen.queryByText('Ya hay un diseño con ese nombre')).toBeNull();
  });

  it('el estándar no se edita, se duplica', async () => {
    abrir('/disenos/1');
    expect((await screen.findByLabelText('Nombre')).disabled).toBe(true);
    for (const n of ['Guardar borrador', 'Publicar', 'Retirar', 'Eliminar']) expect(screen.queryByRole('button', { name: n })).toBeNull();
    fireEvent.click(boton('Duplicar'));
    expect(await screen.findByRole('heading', { name: 'Copia de Rollo estándar' })).toBeTruthy();
    expect(screen.getByLabelText('Nombre').disabled).toBe(false);
  });

  it('un borrador se elimina; uno publicado solo se retira', async () => {
    abrir('/disenos/3');
    fireEvent.click(await screen.findByRole('button', { name: 'Eliminar' }));
    await confirmar('Eliminar');
    expect(await screen.findByRole('button', { name: 'Carta verde' })).toBeTruthy();
    expect(screen.queryByText('Carta de Madera')).toBeNull();
    fireEvent.click(boton('Carta verde'));
    fireEvent.click(await screen.findByRole('button', { name: 'Retirar' }));
    expect(screen.queryByRole('button', { name: 'Eliminar' })).toBeNull();
    await confirmar('Retirar');
    expect(await screen.findByText('Retirado')).toBeTruthy();
  });

  it('salir con cambios pregunta, y soporte solo mira', async () => {
    abrir('/disenos/2');
    fireEvent.change(await screen.findByLabelText('Nombre'), { target: { value: 'Otra' } });
    fireEvent.click(boton(/Diseños de factura/));
    await confirmar('Seguir editando');
    expect(screen.getByLabelText('Nombre').value).toBe('Otra');
  });

  it('soporte solo mira', async () => {
    abrir('/disenos/2', 'support');
    expect((await screen.findByLabelText('Nombre')).disabled).toBe(true);
    expect(screen.queryByRole('button', { name: 'Duplicar' })).toBeNull();
    expect(boton('Anulada').disabled).toBe(false);
  });

  it('si la vista previa falla lo dice y se puede reintentar', async () => {
    back.fallas['POST /invoice-designs/preview'] = new ApiError(0, 'Sin conexión con el ERP');
    abrir('/disenos/2');
    expect((await screen.findByRole('alert')).textContent).toContain('Sin conexión con el ERP');
    back.fallas = {};
    fireEvent.click(boton('Reintentar'));
    expect(await screen.findByTitle('Vista previa')).toBeTruthy();
  });
});

describe('Diseños de una empresa', () => {
  const montar = (role = 'owner', status = 'active') => render(
    <ToastProvider><ConfirmProvider>
      <CompanyInvoiceDesigns company={{ id: 7, status }} operator={{ role }} />
    </ConfirmProvider></ToastProvider>,
  );
  const suyo = (id, name, extra) => ({ id, name, status: 'published', standard: false, exclusive: false, style: estilo('letter'), version: 1, enabled: false, areas: [], ...extra });
  beforeEach(() => {
    back.deEmpresa = [
      suyo(1, 'Rollo estándar', { standard: true, enabled: true, style: estilo('roll_80') }),
      suyo(2, 'Carta verde'),
      suyo(3, 'Carta de Madera', { exclusive: true, enabled: true, areas: ['proyectos', 'salud'] }),
    ];
  });

  it('el estándar está siempre y los demás se habilitan con un clic', async () => {
    montar();
    expect((await screen.findByRole('switch', { name: /Rollo estándar/ })).disabled).toBe(true);
    expect(screen.getByText('2 de 3 habilitados')).toBeTruthy();
    fireEvent.click(screen.getByRole('switch', { name: /Carta verde/ }));
    expect(await screen.findByText('3 de 3 habilitados')).toBeTruthy();
    expect(mandado('PUT', '/companies/7/invoice-designs/2')).toEqual([{ enabled: true, confirm: false }]);
  });

  it('quitar uno en uso dice dónde lo usa y qué pasa', async () => {
    montar();
    const s = await screen.findByRole('switch', { name: /Carta de Madera/ });
    expect(screen.getByText('Carta · Lo usa en Proyectos, Salud')).toBeTruthy();
    fireEvent.click(s);
    expect((await screen.findByRole('alertdialog')).textContent).toContain('las facturas nuevas volverán al Rollo estándar; las ya emitidas no cambian');
    await confirmar('Cancelar');
    expect(back.pedidos).toEqual([]);
    fireEvent.click(screen.getByRole('switch', { name: /Carta de Madera/ }));
    await confirmar('Quitar');
    expect(await screen.findByText('1 de 3 habilitados')).toBeTruthy();
    expect(mandado('PUT', '/companies/7/invoice-designs/3')).toEqual([{ enabled: false, confirm: true }]);
  });

  it('si el ERP lo rechaza se avisa y se vuelve a leer', async () => {
    montar();
    await screen.findByText('2 de 3 habilitados');
    back.fallas['PUT /companies/7/invoice-designs/2'] = new ApiError(409, 'Solo se habilita un diseño publicado');
    back.deEmpresa = back.deEmpresa.filter((d) => d.id !== 2);
    fireEvent.click(screen.getByRole('switch', { name: /Carta verde/ }));
    expect(await screen.findByText('Solo se habilita un diseño publicado')).toBeTruthy();
    expect(await screen.findByText('2 de 2 habilitados')).toBeTruthy();
  });

  it('soporte y una empresa cancelada no cambian, pero sí se ve la factura', async () => {
    montar('support');
    expect((await screen.findByRole('switch', { name: /Carta verde/ })).disabled).toBe(true);
    fireEvent.click(boton('Ver Carta verde'));
    const dialogo = await screen.findByRole('dialog', { name: 'Carta verde' });
    expect(await within(dialogo).findByTitle('Vista previa')).toBeTruthy();
  });
});
