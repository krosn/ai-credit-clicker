// Number formatting shared by the HUD and the office.

const UNITS = ['', 'K', 'M', 'B', 'T', 'Qa', 'Qi', 'Sx'];

/**
 * Whole number with thousands separators. Up to four groups of digits are
 * shown in full (999,999,999,999). Beyond that it gets a suffix and keeps four
 * groups: 1,234,567,890,123 is "1,234,567,890K".
 */
export function fmt(n) {
  const neg = n < 0;
  n = Math.floor(Math.abs(n));
  let text;
  if (n < 1e12) text = n.toLocaleString('en-US');
  else if (n >= 1e30) text = n.toExponential(2).replace('+', '');
  else {
    let u = 1; // start at K
    let x = n / 1e3;
    while (x >= 1e12 && u < UNITS.length - 1) { x /= 1e3; u++; }
    text = `${Math.floor(x).toLocaleString('en-US')}${UNITS[u]}`;
  }
  return neg ? `-${text}` : text;
}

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

/**
 * Eases a displayed number toward the real value, once per frame, so every
 * digit keeps moving even when the real value jumps in round steps.
 */
export function smoother(rate = 10) {
  let shown = null;
  return (target, dt) => {
    if (shown === null || !Number.isFinite(target)) shown = target;
    else {
      shown += (target - shown) * (1 - Math.exp(-dt * rate));
      if (Math.abs(target - shown) < 0.5) shown = target;
    }
    return shown;
  };
}
