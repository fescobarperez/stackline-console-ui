import { describe, expect, it } from 'vitest';
import { ApiError } from './client.js';

describe('ApiError', () => {
  // Los diálogos hacen `err.fields || { _: err.message }`: con un objeto vacío
  // la falla no se veía en ningún lado.
  it('sin errores por campo deja `fields` en null', () => {
    expect(new ApiError(409, 'En uso', { code: 'IN_USE' }).fields).toBeNull();
    expect(new ApiError(409, 'En uso', { fields: {} }).fields).toBeNull();
    expect(new ApiError(0, 'Sin red').fields).toBeNull();
    expect(new ApiError(400, 'Revisa', { fields: { name: 'Falta' } }).fields).toEqual({ name: 'Falta' });
  });
});
