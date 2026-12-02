// Position of the current price against the bear–base–bull fair-value range,
// as fractions 0..1 of a shared axis that always contains every point.
export type Ruler = {
  price: number;
  base: number;
  bandStart: number;
  bandEnd: number;
};

export function rulerScale(
  price: number | null | undefined,
  bear: number | null | undefined,
  base: number | null | undefined,
  bull: number | null | undefined,
  padding = 0.06,
): Ruler | null {
  if (price == null || base == null || !(price > 0) || !(base > 0)) return null;
  const low = Math.min(price, base, bear ?? base, bull ?? base);
  const high = Math.max(price, base, bear ?? base, bull ?? base);
  const span = high - low || base * 0.1;
  const min = low - span * padding;
  const max = high + span * padding;
  const at = (v: number) => (v - min) / (max - min);
  return {
    price: at(price),
    base: at(base),
    bandStart: at(Math.min(bear ?? base, base)),
    bandEnd: at(Math.max(bull ?? base, base)),
  };
}

// Spread label centres so neighbours stay `min` apart and inside the frame,
// keeping them as close as possible to their own tick.
export function spreadLabels(xs: number[], min = 96, lo = 40, hi = 600) {
  const out = [...xs];
  for (let i = 1; i < out.length; i++) out[i] = Math.max(out[i], out[i - 1] + min);
  out[out.length - 1] = Math.min(out[out.length - 1], hi);
  for (let i = out.length - 2; i >= 0; i--) out[i] = Math.min(out[i], out[i + 1] - min);
  out[0] = Math.max(out[0], lo);
  for (let i = 1; i < out.length; i++) out[i] = Math.max(out[i], out[i - 1] + min);
  return out;
}
