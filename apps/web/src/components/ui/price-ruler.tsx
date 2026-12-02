import { number, percent } from "@/lib/format";
import { rulerScale } from "@/lib/ruler";

// Small gauge: shaded bear–bull band, tick at the base fair value, dot at the
// current price. Shows at a glance where today's price sits.
export function PriceRuler({
  price,
  bear,
  base,
  bull,
  width = 140,
}: {
  price: number | null | undefined;
  bear?: number | null;
  base: number | null | undefined;
  bull?: number | null;
  width?: number;
}) {
  const r = rulerScale(price, bear, base, bull);
  if (!r || price == null || base == null) return null;
  const gap = base / price - 1;
  const label = `Giá ${number(price, 0)} ${gap >= 0 ? "thấp hơn" : "cao hơn"} giá hợp lý cơ sở ${number(base, 0)} (${gap >= 0 ? "+" : ""}${percent(gap)})${
    bear != null && bull != null ? `; khoảng bi quan–lạc quan ${number(bear, 0)}–${number(bull, 0)}` : ""
  }`;
  const x = (f: number) => 4 + f * (width - 8);
  return (
    <svg
      className="price-ruler"
      width={width}
      height={18}
      viewBox={`0 0 ${width} 18`}
      role="img"
      aria-label={label}
    >
      <title>{label}</title>
      <line x1={4} x2={width - 4} y1={9} y2={9} className="ruler-axis" />
      <rect
        x={x(r.bandStart)}
        y={5}
        width={Math.max(2, x(r.bandEnd) - x(r.bandStart))}
        height={8}
        rx={4}
        className="ruler-band"
      />
      <line x1={x(r.base)} x2={x(r.base)} y1={2} y2={16} className="ruler-base" />
      <circle cx={x(r.price)} cy={9} r={4.5} className="ruler-price" />
    </svg>
  );
}
