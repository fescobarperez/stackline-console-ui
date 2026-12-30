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

const FULL_LOGIN = /^GT\.([^.]+)\.(.+)$/i;

/** El usuario ya trae su NIT: el que entra es ese, no el de la empresa. */
export const isFullLogin = (username) => FULL_LOGIN.test((username || '').trim());

/** El usuario con que Digifact autentica: GT.<NIT a 12 dígitos>.<usuario>. Si ya viene completo, con el NIT que trae. */
export function digifactLogin(nit, username) {
  const u = username.trim();
  const [, suNit, suUsuario] = FULL_LOGIN.exec(u) || [null, nit, u];
  return suNit && suUsuario ? `GT.${suNit.padStart(12, '0')}.${suUsuario}` : '';
}

// ── Las facturas ──

/** Frases del ISR según el RTU del emisor (códigos de la SAT). */
export const ISR_PHRASES = [1, 2];

/** Cómo salen las facturas de la empresa: 'simulated', 'test' (ambiente de pruebas) o 'live'. */
export function invoiceMode(fel) {
  if (!fel.certifier || !fel.certify) return 'simulated';
  return fel.environment === 'produccion' ? 'live' : 'test';
}

/** Con este cambio la empresa empieza a emitir facturas reales. */
export const goesLive = (fel, { environment, certify }) =>
  invoiceMode({ ...fel, environment, certify }) === 'live' && invoiceMode(fel) !== 'live';

const TEXTOS = ['name', 'establishmentName', 'address', 'postalCode', 'municipality', 'department'];
const NUMEROS = ['isrPhrase', 'establishmentCode', 'finalConsumerMax'];

/** Los datos del emisor para el formulario: todo texto, salvo el interruptor. */
export function issuerForm(fel) {
  const i = fel.issuer || {};
  return {
    ...Object.fromEntries([...TEXTOS, ...NUMEROS].map((k) => [k, i[k] == null ? '' : String(i[k])])),
    ivaWithholder: Boolean(i.ivaWithholder),
  };
}

/** Vacío viaja como null; un número mal escrito también, y el ERP dice qué falta. */
export function issuerPayload(f) {
  const numero = (v) => {
    const s = String(v).replace(/,/g, '').trim();
    return s === '' || Number.isNaN(Number(s)) ? null : Number(s);
  };
  return {
    ...Object.fromEntries(TEXTOS.map((k) => [k, f[k].trim() || null])),
    ...Object.fromEntries(NUMEROS.map((k) => [k, numero(f[k])])),
    ivaWithholder: f.ivaWithholder,
  };
}
