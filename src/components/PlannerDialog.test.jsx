import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import '../i18n/index.js';
import i18n from 'i18next';
import PlannerDialog from './PlannerDialog.jsx';
import { DEFAULT_CATALOG_WORDS } from '../lib/planner.js';

const categorias = [{ id: 2, name: 'Pérgolas y Terrazas', parentId: null }];
const planificador = {
  id: 30, name: 'Planificador Madera Viva', publicKey: 'pk_x', allowedOrigins: ['https://www.maderaviva.gt'],
  title: null, accentColor: '#8B6549', lang: 'es', categoryIds: [2], projectTypes: [],
  fitThresholdPct: 90, retentionDays: 7, maxOptions: 10, contactWhatsapp: null,
  chatCatalog: true, catalogWords: ['opciones', 'qué tienen'], active: true, tenantAgentId: null,
};

describe('PlannerDialog: catálogo en el chat', () => {
  beforeEach(async () => { await i18n.changeLanguage('es'); });

  it('uno nuevo propone las frases de su idioma y las cambia con él', async () => {
    const onSubmit = vi.fn(async () => {});
    render(<PlannerDialog agents={[]} categories={categorias} onClose={() => {}} onSubmit={onSubmit} />);
    const frases = screen.getByLabelText('Frases que lo abren al enviar');
    expect(frases.value).toBe(DEFAULT_CATALOG_WORDS.es.join('\n'));
    fireEvent.change(screen.getByLabelText('Idioma'), { target: { value: 'en' } });
    expect(frases.value).toBe(DEFAULT_CATALOG_WORDS.en.join('\n'));

    fireEvent.change(screen.getByLabelText('Nombre'), { target: { value: 'Planificador' } });
    fireEvent.change(screen.getByLabelText('Dominios permitidos'), { target: { value: 'https://www.maderaviva.gt' } });
    fireEvent.click(screen.getByLabelText('Pérgolas y Terrazas'));
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit.mock.calls[0][0]).toMatchObject({ chatCatalog: true, catalogWords: DEFAULT_CATALOG_WORDS.en });
  });

  it('se apaga y se editan las frases de uno que ya existe', async () => {
    const onSubmit = vi.fn(async () => {});
    render(<PlannerDialog planner={planificador} agents={[]} categories={categorias} onClose={() => {}} onSubmit={onSubmit} />);
    fireEvent.change(screen.getByLabelText('Frases que lo abren al enviar'), { target: { value: 'opciones\nmodelos\nOPCIONES' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0]).toMatchObject({ chatCatalog: true, catalogWords: ['opciones', 'modelos'] });
  });

  it('apagado oculta las frases y las conserva para cuando lo encienda', async () => {
    const onSubmit = vi.fn(async () => {});
    render(<PlannerDialog planner={planificador} agents={[]} categories={categorias} onClose={() => {}} onSubmit={onSubmit} />);
    fireEvent.click(screen.getByLabelText(/Mostrar el catálogo en el chat/));
    expect(screen.queryByLabelText('Frases que lo abren al enviar')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit.mock.calls[0][0]).toMatchObject({ chatCatalog: false, catalogWords: ['opciones', 'qué tienen'] });
  });

  it('avisa si una frase es muy larga', async () => {
    const onSubmit = vi.fn(async () => {});
    render(<PlannerDialog planner={planificador} agents={[]} categories={categorias} onClose={() => {}} onSubmit={onSubmit} />);
    fireEvent.change(screen.getByLabelText('Frases que lo abren al enviar'), { target: { value: 'x'.repeat(41) } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    expect(await screen.findByText(/máximo 40 caracteres/)).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });
});

describe('PlannerDialog: productos para comparar', () => {
  beforeEach(async () => { await i18n.changeLanguage('es'); });

  it('propone 3 en uno nuevo y guarda el que se escriba', async () => {
    const onSubmit = vi.fn(async () => {});
    render(<PlannerDialog agents={[]} categories={categorias} onClose={() => {}} onSubmit={onSubmit} />);
    const campo = screen.getByLabelText('Productos para comparar');
    expect(campo.value).toBe('3');
    fireEvent.change(campo, { target: { value: '2' } });
    fireEvent.change(screen.getByLabelText('Nombre'), { target: { value: 'Planificador' } });
    fireEvent.change(screen.getByLabelText('Dominios permitidos'), { target: { value: 'https://www.maderaviva.gt' } });
    fireEvent.click(screen.getByLabelText('Pérgolas y Terrazas'));
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit.mock.calls[0][0]).toMatchObject({ compareMax: 2 });
  });

  it('muestra el guardado y no deja pasar de 5', async () => {
    const onSubmit = vi.fn(async () => {});
    render(<PlannerDialog planner={{ ...planificador, compareMax: 1 }} agents={[]} categories={categorias} onClose={() => {}} onSubmit={onSubmit} />);
    const campo = screen.getByLabelText('Productos para comparar');
    expect(campo.value).toBe('1');
    fireEvent.change(campo, { target: { value: '6' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    expect(await screen.findByText('Entero entre 1 y 5')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });
});

describe('PlannerDialog: estilo de Tino', () => {
  beforeEach(async () => { await i18n.changeLanguage('es'); });

  it('uno sin estilo guardado es el clásico y se puede pasar a madera', async () => {
    const onSubmit = vi.fn(async () => {});
    render(<PlannerDialog planner={planificador} agents={[]} categories={categorias} onClose={() => {}} onSubmit={onSubmit} />);
    const campo = screen.getByLabelText('Estilo de Tino');
    expect(campo.value).toBe('classic');
    fireEvent.change(campo, { target: { value: 'wood' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit.mock.calls[0][0]).toMatchObject({ tinoStyle: 'wood' });
  });

  it('muestra el guardado y lo conserva al cambiar otra cosa', async () => {
    const onSubmit = vi.fn(async () => {});
    render(<PlannerDialog planner={{ ...planificador, tinoStyle: 'wood' }} agents={[]} categories={categorias} onClose={() => {}} onSubmit={onSubmit} />);
    expect(screen.getByLabelText('Estilo de Tino').value).toBe('wood');
    fireEvent.change(screen.getByLabelText('Nombre'), { target: { value: 'Otro nombre' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit.mock.calls[0][0]).toMatchObject({ name: 'Otro nombre', tinoStyle: 'wood' });
  });
});

describe('PlannerDialog: lo que piensa Tino mientras se espera', () => {
  beforeEach(async () => { await i18n.changeLanguage('es'); });

  it('guarda una por línea, con sus comas, y vacío deja las de siempre', async () => {
    const onSubmit = vi.fn(async () => {});
    render(<PlannerDialog planner={{ ...planificador, thinkPhrases: ['Sacando el metro…'] }} agents={[]} categories={categorias} onClose={() => {}} onSubmit={onSubmit} />);
    const pensar = screen.getByLabelText('Lo que piensa Tino al responder');
    expect(pensar.value).toBe('Sacando el metro…');
    fireEvent.change(pensar, { target: { value: '' } });
    fireEvent.change(screen.getByLabelText('Lo que piensa Tino al preparar el render'), { target: { value: 'Lijando, con calma…\n\nBarnizando…' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit.mock.calls[0][0]).toMatchObject({ thinkPhrases: [], renderPhrases: ['Lijando, con calma…', 'Barnizando…'] });
  });

  it('avisa si una frase no cabe en la nubecita', async () => {
    const onSubmit = vi.fn(async () => {});
    render(<PlannerDialog planner={planificador} agents={[]} categories={categorias} onClose={() => {}} onSubmit={onSubmit} />);
    fireEvent.change(screen.getByLabelText('Lo que piensa Tino al preparar el render'), { target: { value: 'x'.repeat(61) } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    expect(await screen.findByText(/máximo 60 caracteres/)).toBeTruthy();
    expect(onSubmit).not.toHaveBeenCalled();
  });
});
