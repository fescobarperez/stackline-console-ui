// Planificador por presupuesto: las mismas reglas que valida agents-services
// (PlannerWidgetRules), para avisar en el formulario antes de guardar.

export const MAX_TYPES = 12;
export const MAX_CATEGORIES = 12;
export const DEFAULT_ACCENT = '#8B6549';
export const FIT = { min: 50, max: 100, def: 90 };
export const RETENTION = { min: 1, max: 90, def: 7 };
export const OPTIONS = { min: 1, max: 26, def: 10 };
/** Productos del catálogo que el visitante puede apartar para compararlos (1 = elige directo). */
export const COMPARE = { min: 1, max: 5, def: 3 };
export const LANGS = ['es', 'en'];
/** Acabados de Tino en el planificador; el primero es el de siempre. */
export const TINO_STYLES = ['classic', 'wood'];
/** Lo que Tino va pensando mientras el visitante espera (cabe en su nubecita). */
export const MAX_THOUGHTS = 15;
export const THOUGHT_MAX = 60;
export const MAX_WORDS = 30;
export const WORD_MAX = 40;

/**
 * Frases que, al escribirlas en el chat del planificador, abren el catálogo
 * filtrado. Son la propuesta para uno nuevo (las mismas con que la migración
 * llenó los que ya existían); la empresa las cambia a su gusto.
 */
export const DEFAULT_CATALOG_WORDS = {
  es: ['opciones', 'catálogo', 'productos', 'modelos', 'qué tienen', 'qué venden', 'qué ofrecen', 'qué hay'],
  en: ['options', 'catalog', 'products', 'models', 'what do you have', 'what do you sell', 'what do you offer'],
};

const CODE = /^[a-z][a-z0-9_]{0,39}$/;

/** Código de un tipo a partir de su nombre: «Pérgola de madera» → «pergola_de_madera». */
export function typeCode(label) {
  const base = String(label || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 40);
  if (!base) return '';
  return /^[a-z]/.test(base) ? base : `t_${base}`.slice(0, 40);
}

export const validCode = (c) => CODE.test(String(c || ''));

/** «+502 1234-5678» → «50212345678»; null si no son 8 a 15 dígitos (con código de país, sin el +). */
export function normalizeWhatsapp(raw) {
  const s = String(raw ?? '').trim();
  if (!s) return '';
  if (!/^[0-9 +\-().]+$/.test(s)) return null;
  const d = s.replace(/\D/g, '');
  return d.length >= 8 && d.length <= 15 ? d : null;
}

/**
 * Las frases del catálogo en el chat, una por línea (o separadas por coma):
 * sin vacías ni repetidas (sin importar mayúsculas), como agents-services.
 * Devuelve { words } o { error: 'long' | 'max', word }.
 */
export const parseWords = (text) => frases(text, /[\n,]/, WORD_MAX, MAX_WORDS);

/** Los pensamientos de Tino, uno por línea (la coma es parte de la frase). Mismo resultado que parseWords. */
export const parseThoughts = (text) => frases(text, /\n/, THOUGHT_MAX, MAX_THOUGHTS);

function frases(text, corte, largo, max) {
  const words = [];
  const lineas = String(text ?? '').split(corte).map((w) => w.trim().replace(/\s+/g, ' ')).filter(Boolean);
  for (const w of lineas) {
    if (w.length > largo) return { error: 'long', word: w };
    if (!words.some((x) => x.toLowerCase() === w.toLowerCase())) words.push(w);
  }
  if (words.length > max) return { error: 'max' };
  return { words };
}

/**
 * Valida los tipos de proyecto del formulario ([{ label, code, productId }]).
 * Devuelve { types, error } con los tipos listos para mandar o el primer error.
 */
export function parseTypes(rows) {
  const limpios = rows.map((r) => ({ label: String(r.label || '').trim(), code: String(r.code || '').trim(), productId: String(r.productId ?? '').trim() }))
    .filter((r) => r.label || r.code || r.productId);
  // Sin tipos también vale: el planificador puede trabajar solo con categorías.
  if (!limpios.length) return { types: [] };
  if (limpios.length > MAX_TYPES) return { error: 'max' };
  const vistos = new Set();
  const types = [];
  for (let i = 0; i < limpios.length; i += 1) {
    const r = limpios[i];
    if (!r.label || r.label.length > 40) return { error: 'label', index: i };
    if (!validCode(r.code)) return { error: 'code', index: i };
    if (vistos.has(r.code)) return { error: 'dup', index: i, code: r.code };
    if (!/^\d{1,18}$/.test(r.productId) || Number(r.productId) <= 0) return { error: 'product', index: i };
    vistos.add(r.code);
    types.push({ code: r.code, label: r.label, productId: Number(r.productId) });
  }
  return { types };
}

/**
 * El código que la empresa pega donde quiere el planificador (un bloque, no una
 * burbuja). En una línea: el campo de copiar es de una sola línea.
 */
export function plannerSnippet(scriptUrl, publicKey, lang = 'es') {
  return `<div id="planificador"></div><script src="${scriptUrl}" data-key="${publicKey}" data-target="#planificador" data-lang="${lang}" async></script>`;
}

/**
 * Las categorías del ERP en orden de lectura: cada raíz y debajo sus
 * subcategorías, con su nivel (`depth`) para la sangría. Tolera ciclos y
 * padres que no vinieron (quedan como raíz).
 */
export function categoryTree(cats) {
  const lista = Array.isArray(cats) ? cats : [];
  const ids = new Set(lista.map((c) => c.id));
  const out = [];
  const vistos = new Set();
  const bajar = (padre, depth) => {
    lista.filter((c) => (padre == null ? c.parentId == null || !ids.has(c.parentId) : c.parentId === padre))
      .forEach((c) => {
        if (vistos.has(c.id)) return;
        vistos.add(c.id);
        out.push({ id: c.id, name: c.name, depth });
        bajar(c.id, depth + 1);
      });
  };
  bajar(null, 0);
  return out;
}
