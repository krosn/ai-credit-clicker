// Number formatting shared by the HUD and the office.

/** Whole number with thousands separators. */
export const fmt = (n) => Math.floor(n).toLocaleString('en-US');

const UNITS = ['', 'K', 'M', 'B', 'T', 'Qa', 'Qi'];

/** Short form for big numbers: 1,234,000 becomes "1.23M". Small numbers stay whole. */
export function compact(n) {
  n = Math.floor(n);
  if (n < 10_000) return n.toLocaleString('en-US');
  if (n >= 1e21) return n.toExponential(2).replace('+', '');
  let u = 0;
  let x = n;
  while (x >= 1000 && u < UNITS.length - 1) { x /= 1000; u++; }
  const text = x >= 100 ? x.toFixed(0) : x >= 10 ? x.toFixed(1) : x.toFixed(2);
  // only trim zeros after a decimal point: "100" must stay "100"
  const trimmed = text.includes('.') ? text.replace(/\.?0+$/, '') : text;
  return `${trimmed}${UNITS[u]}`;
}
