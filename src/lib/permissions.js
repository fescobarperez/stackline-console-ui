// Permisos del rol que hace cumplir el ERP (ver API.md → «Permisos del rol de
// una empresa»): lo que la consola calcula a partir de lo que devuelve.

/** Días que se pueden revisar en la lista de negaciones. */
export const DENIAL_DAYS = [7, 30, 90];

/** El modo que regirá si se guarda `mode` ('' o null = el del servidor). */
export const effectiveAfter = (mode, defaultMode) => mode || defaultMode;

/** Se pide confirmación solo cuando el cambio pasa la empresa a aplicar. */
export const needsConfirm = (currentEffective, mode, defaultMode) =>
  effectiveAfter(mode, defaultMode) === 'enforce' && currentEffective !== 'enforce';

/** Cuántas veces se negó en total (cada fila agrupa varias). */
export const totalHits = (rows) => rows.reduce((s, r) => s + (r.hits || 0), 0);

/** La operación legible: la regla de una ruta puntual ya trae el método. */
export const operationOf = (d) => (d.rule?.startsWith(`${d.method} `) ? d.rule : `${d.method} ${d.rule}`);

/** Llave estable de una fila (el backend no les da id). */
export const denialKey = (d) =>
  [d.method, d.rule, d.roleId ?? 0, d.viaAgent ? 1 : 0, d.enforced ? 1 : 0, d.required.join(',')].join('|');
