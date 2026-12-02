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
