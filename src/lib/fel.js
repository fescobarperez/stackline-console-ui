// Certificadores FEL (API.md → «Certificadores FEL»): lo que la consola valida
// antes de mandarlo y lo que calcula de la respuesta. Los errores son códigos;
// el texto lo pone cada diálogo.

/** Ambientes del certificador. Cada uno es otra cuenta. */
export const ENVIRONMENTS = ['pruebas', 'produccion'];

/** Datos conocidos de cada integración, para no escribirlos al registrarla. */
export const SUGGESTED = {
  digifact: {
    name: 'Digifact',
    testUrl: 'https://testnucgt.digifact.com/api',
    prodUrl: 'https://nucgt.digifact.com/gt.com.apinuc/api',
  },
};

/** https y sin parámetros: por ahí viajan credenciales. http solo hacia la propia máquina. */
export function isValidUrl(url) {
  const v = url.trim();
  if (!v || v.length > 300 || /[?#\s]/.test(v)) return false;
  let u;
  try { u = new URL(v); } catch { return false; }
  if (u.username || u.password) return false;
  return u.protocol === 'https:' || (u.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(u.hostname));
}

export function certifierErrors(c) {
  const e = {};
  if (!c.code) e.code = 'required';
  if (!c.name.trim()) e.name = 'required';
  if (!isValidUrl(c.testUrl)) e.testUrl = 'url';
  if (!isValidUrl(c.prodUrl)) e.prodUrl = 'url';
  return e;
}

/** La contraseña guardada es de un certificador y un ambiente: en otro es otra cuenta. */
export const sameAccount = (fel, form) =>
  fel.certifier?.id === form.certifierId && fel.environment === form.environment;

/** Hay una guardada, cambió la cuenta y no se escribió la nueva. */
export const needsPassword = (fel, form) =>
  form.certifierId != null && fel.hasPassword && !sameAccount(fel, form) && !form.password.trim();

/** Qué le falta a la empresa para usar su certificador. 'nit': sin uno válido no puede autenticarse. */
export function felState(fel) {
  if (!fel.certifier) return 'none';
  if (!fel.username || !fel.hasPassword) return 'incomplete';
  return fel.issuerNitValid ? 'ready' : 'nit';
}

/** El usuario con que Digifact autentica: GT.<NIT a 12 dígitos>.<usuario>, o tal cual si ya viene completo. */
export function digifactLogin(nit, username) {
  const u = username.trim();
  if (!u || !nit) return '';
  return /^GT\./i.test(u) ? u : `GT.${nit.padStart(12, '0')}.${u}`;
}
