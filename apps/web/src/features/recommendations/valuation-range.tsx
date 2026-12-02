import { number, percent } from "@/lib/format";
import { rulerScale, spreadLabels } from "@/lib/ruler";

const W = 640;



// The three valuation scenarios as one band (bear → bull) with the base fair
// value marked and the current price drawn across it, in đ/cp.
export default function ValuationRange({
  price,
  bear,
  base,
  bull,
}: {
  price: number | null | undefined;
  bear: number | null | undefined;
  base: number | null | undefined;
  bull: number | null | undefined;
}) {
  const r = rulerScale(price, bear, base, bull, 0.08);
  if (!r || price == null || base == null) return null;
  const x = (f: number) => 16 + f * (W - 32);
  const gap = base / price - 1;
  const label = `Giá tham chiếu ${number(price, 0)} đ/cp; giá hợp lý cơ sở ${number(base, 0)} đ/cp${
    bear != null && bull != null ? `, khoảng bi quan–lạc quan ${number(bear, 0)}–${number(bull, 0)} đ/cp` : ""
  }; chênh lệch ${gap >= 0 ? "+" : ""}${percent(gap)}.`;
  const ticks = [
    bear != null ? { at: x(r.bandStart), name: "Bi quan", value: bear, base: false } : null,
    { at: x(r.base), name: "Cơ sở", value: base, base: true },
    bull != null ? { at: x(r.bandEnd), name: "Lạc quan", value: bull, base: false } : null,
  ].filter(Boolean) as { at: number; name: string; value: number; base: boolean }[];
  const placed = spreadLabels(ticks.map((t) => t.at));
  const px = x(r.price);
  const priceX = Math.min(Math.max(px, 60), W - 60);
  const where =
    bear != null && price < bear
      ? "thấp hơn cả kịch bản bi quan"
      : bull != null && price > bull
        ? "cao hơn cả kịch bản lạc quan"
        : price < base
          ? "trong vùng giá trị hợp lý, dưới mức cơ sở"
          : "trong vùng giá trị hợp lý, trên mức cơ sở";
  return (
    <figure className="valuation-range">
      <figcaption className="vr-summary">
        Giá tham chiếu <b>{number(price, 0)} đ/cp</b> — {where}.
      </figcaption>
      <svg viewBox={`0 0 ${W} 128`} role="img" aria-label={label} preserveAspectRatio="xMidYMid meet">
        <title>{label}</title>
        <text x={priceX} y={14} textAnchor="middle" className="vr-price-name">
          Giá tham chiếu
        </text>
        <text x={priceX} y={32} textAnchor="middle" className="vr-price-label">
          {number(price, 0)}
        </text>
        <line x1={16} x2={W - 16} y1={60} y2={60} className="vr-axis" />
        <rect
          x={x(r.bandStart)}
          y={48}
          width={Math.max(4, x(r.bandEnd) - x(r.bandStart))}
          height={24}
          rx={8}
          className="vr-band"
        />
        <line x1={x(r.base)} x2={x(r.base)} y1={42} y2={78} className="vr-base" />
        <line x1={px} x2={px} y1={38} y2={60} className="vr-price" />
        <circle cx={px} cy={60} r={7} className="vr-price-dot" />
        {ticks.map((t, i) => (
          <g key={t.name}>
            <path
              d={`M${t.at},80 L${t.at},88 L${placed[i]},92`}
              className="vr-leader"
              fill="none"
            />
            <text x={placed[i]} y={106} textAnchor="middle" className="vr-tick">
              {t.name}
            </text>
            <text
              x={placed[i]}
              y={123}
              textAnchor="middle"
              className={t.base ? "vr-tick-value base" : "vr-tick-value"}
            >
              {number(t.value, 0)}
            </text>
          </g>
        ))}
      </svg>
    </figure>
  );
}
