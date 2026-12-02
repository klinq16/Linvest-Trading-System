import { number, percent } from "@/lib/format";
import { rulerScale } from "@/lib/ruler";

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
  const W = 640;
  const x = (f: number) => 16 + f * (W - 32);
  const gap = base / price - 1;
  const label = `Giá hiện tại ${number(price, 0)} đ/cp; giá hợp lý cơ sở ${number(base, 0)} đ/cp${
    bear != null && bull != null ? `, khoảng bi quan–lạc quan ${number(bear, 0)}–${number(bull, 0)} đ/cp` : ""
  }; chênh lệch ${gap >= 0 ? "+" : ""}${percent(gap)}.`;
  const ticks = [
    bear != null ? { at: r.bandStart, text: `Bi quan ${number(bear, 0)}`, anchor: "start" } : null,
    { at: r.base, text: `Cơ sở ${number(base, 0)}`, anchor: "middle" },
    bull != null ? { at: r.bandEnd, text: `Lạc quan ${number(bull, 0)}`, anchor: "end" } : null,
  ].filter(Boolean) as { at: number; text: string; anchor: "start" | "middle" | "end" }[];
  const priceAnchor = r.price < 0.15 ? "start" : r.price > 0.85 ? "end" : "middle";
  return (
    <figure className="valuation-range">
      <svg viewBox={`0 0 ${W} 86`} role="img" aria-label={label} preserveAspectRatio="xMidYMid meet">
        <title>{label}</title>
        <line x1={16} x2={W - 16} y1={44} y2={44} className="vr-axis" />
        <rect
          x={x(r.bandStart)}
          y={34}
          width={Math.max(4, x(r.bandEnd) - x(r.bandStart))}
          height={20}
          rx={10}
          className="vr-band"
        />
        <line x1={x(r.base)} x2={x(r.base)} y1={28} y2={60} className="vr-base" />
        {ticks.map((t) => (
          <text key={t.text} x={x(t.at)} y={76} textAnchor={t.anchor} className="vr-tick">
            {t.text}
          </text>
        ))}
        <line x1={x(r.price)} x2={x(r.price)} y1={18} y2={56} className="vr-price" />
        <circle cx={x(r.price)} cy={44} r={6} className="vr-price-dot" />
        <text x={x(r.price)} y={12} textAnchor={priceAnchor} className="vr-price-label">
          Giá hiện tại {number(price, 0)}
        </text>
      </svg>
      <figcaption>
        Dải nhạt: kịch bản bi quan → lạc quan; vạch xanh: giá hợp lý cơ sở; đường đen: giá hiện tại
        (đ/cp).
      </figcaption>
    </figure>
  );
}
