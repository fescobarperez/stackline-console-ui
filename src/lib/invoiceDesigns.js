// Diseños de factura sin React: el papel, qué opciones aplican y cuándo hay
// cambios. Qué bases hay para cada papel lo dice el ERP (`bases`).

/** Ancho y alto de cada papel en pantalla (96 puntos por pulgada). El rollo mide lo que ocupe. */
export const PAPER_SIZE = {
  roll_80: { width: 302 },
  half_letter: { width: 816, height: 528 },
  letter: { width: 816, height: 1056 },
};
export const paperSize = (paper) => PAPER_SIZE[paper] || PAPER_SIZE.letter;

export const SAMPLES = ['normal', 'long', 'note', 'voided', 'pending'];

/** Un rollo se imprime en un solo color y no tiene columnas: estas opciones no le aplican. */
export const isRoll = (style) => style.paper === 'roll_80';

/** Con lo que empieza un diseño nuevo. */
export const NEW_STYLE = {
  paper: 'letter',
  base: 'classic',
  options: {
    color: '#1f3a5f', companyColor: true, logo: true, productCode: false,
    discountColumn: true, payment: true, cashier: true, signature: false, hideVoidReason: false,
    voidFrame: null, voidMark: null,
  },
};

/** Al cambiar de papel la base puede no existir ahí: se pasa a la primera que sí. */
export function withPaper(style, paper, bases) {
  const hay = bases[paper] || [];
  return { ...style, paper, base: hay.includes(style.base) ? style.base : hay[0] };
}

/** Lo que el ERP no manda va apagado, menos lo que sin decirlo es «como el papel» o «en su lugar». */
const valor = (options, k) => options[k] ?? (NEW_STYLE.options[k] === null ? null : false);
export const sameStyle = (a, b) =>
  a.paper === b.paper && a.base === b.base && Object.keys(NEW_STYLE.options).every((k) => (
    k === 'voidMark' ? MARCA.every((x) => a.options[k]?.[x] === b.options[k]?.[x]) : valor(a.options, k) === valor(b.options, k)));
const MARCA = ['x', 'y', 'size', 'angle'];

/** Lo que se está editando contra lo guardado. */
export const sameDesign = (a, b) =>
  a.name.trim() === b.name.trim() && (a.companyId || null) === (b.companyId || null) && sameStyle(a.style, b.style);

/** Los del catálogo que pide el filtro: 'all', 'exclusive', 'retired' o un papel. */
export function filterDesigns(designs, filter) {
  if (filter === 'retired') return designs.filter((d) => d.status === 'retired');
  const vigentes = designs.filter((d) => d.status !== 'retired');
  if (filter === 'all') return vigentes;
  if (filter === 'exclusive') return vigentes.filter((d) => d.company);
  return vigentes.filter((d) => d.style.paper === filter);
}
