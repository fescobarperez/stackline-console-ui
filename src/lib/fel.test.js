import { describe, expect, it } from 'vitest';
import { certifierErrors, digifactLogin, felState, isValidUrl, needsPassword, SUGGESTED } from './fel.js';

describe('certificadores FEL', () => {
  it('las credenciales solo viajan por https, salvo hacia la propia máquina', () => {
    ['https://digifact.test/api', 'https://digifact.test/api/', 'http://localhost:9090/api', 'http://127.0.0.1:9090']
      .forEach((u) => expect(isValidUrl(u), u).toBe(true));
    ['', 'http://digifact.test/api', 'ftp://digifact.test', 'digifact.test/api', 'https://', 'https://digifact.test/api?x=1',
      'https://digifact.test/api?', 'https://digifact.test/#x', 'https://ana:clave@digifact.test/api', 'https://con espacio.test',
      `https://digifact.test/${'a'.repeat(300)}`]
      .forEach((u) => expect(isValidUrl(u), u).toBe(false));
  });

  it('lo sugerido para cada integración ya es válido', () => {
    Object.entries(SUGGESTED).forEach(([code, d]) => expect(certifierErrors({ code, ...d })).toEqual({}));
    expect(certifierErrors({ code: '', name: ' ', testUrl: '', prodUrl: 'http://x.test' }))
      .toEqual({ code: 'required', name: 'required', testUrl: 'url', prodUrl: 'url' });
  });

  it('pide la contraseña de nuevo solo si cambia la cuenta', () => {
    const fel = { certifier: { id: 1 }, environment: 'pruebas', hasPassword: true };
    const form = { certifierId: 1, environment: 'pruebas', password: '' };
    expect(needsPassword(fel, form)).toBe(false);
    expect(needsPassword(fel, { ...form, environment: 'produccion' })).toBe(true);
    expect(needsPassword(fel, { ...form, certifierId: 2 })).toBe(true);
    expect(needsPassword(fel, { ...form, environment: 'produccion', password: 'nueva' })).toBe(false);
    // Sin contraseña guardada puede quedar pendiente, y al quitarlo no hace falta.
    expect(needsPassword({ ...fel, hasPassword: false }, { ...form, environment: 'produccion' })).toBe(false);
    expect(needsPassword(fel, { ...form, certifierId: null })).toBe(false);
  });

  it('dice qué le falta a cada empresa', () => {
    const completa = { certifier: { id: 1 }, username: 'U', hasPassword: true, issuerNitValid: true };
    expect(felState(completa)).toBe('ready');
    expect(felState({ ...completa, certifier: null })).toBe('none');
    expect(felState({ ...completa, hasPassword: false })).toBe('incomplete');
    expect(felState({ ...completa, username: null })).toBe('incomplete');
    expect(felState({ ...completa, issuerNitValid: false })).toBe('nit');
  });

  it('arma el usuario de Digifact como lo hace el ERP', () => {
    expect(digifactLogin('44653948', ' USER_TEST ')).toBe('GT.000044653948.USER_TEST');
    expect(digifactLogin('44653948', 'GT.000044653948.USER_TEST')).toBe('GT.000044653948.USER_TEST');
    expect(digifactLogin(null, 'USER_TEST')).toBe('');
    expect(digifactLogin('44653948', '')).toBe('');
  });
});
