"use client";
import {
  Cpu,
  Factory,
  Fuel,
  HeartPulse,
  Landmark,
  Layers3,
  Pickaxe,
  RadioTower,
  ShoppingBasket,
  Store,
  Wallet,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { number, percent } from "@/lib/format";

export type Period = "1d" | "1m" | "3m";
export type Basis = "median" | "weighted";
export type Perf = { median: number | null; weighted: number | null; contribution: number | null; comparable: number };
export type Medians = Record<
  "pe" | "pb" | "roe" | "roa" | "net_margin" | "gross_margin" | "debt_to_assets" | "current_ratio" | "bank_nim" | "bank_cir" | "bank_ldr" | "bank_credit_cost",
  number | null
>;
export type SectorSummary = {
  name: string;
  slug: string;
  count: number;
  reported: number;
  market_cap: number;
  cap_share: number | null;
  bank: boolean;
  medians: Medians;
  performance: Record<Period, Perf>;
  industries: { name: string; count: number }[];
};
export type SectorOverview = {
  year: number;
  as_of: string | null;
  market_ready: boolean;
  count: number;
  reported: number;
  medians: { pe: number | null; pb: number | null; roe: number | null };
  sectors: SectorSummary[];
  note: string;
};

export const PERIODS: { id: Period; label: string; long: string }[] = [
  { id: "1d", label: "1 phiên", long: "1 phiên" },
  { id: "1m", label: "1 tháng", long: "1 tháng" },
  { id: "3m", label: "3 tháng", long: "3 tháng" },
];

const ICONS: Record<string, LucideIcon> = {
  "ngan-hang": Landmark,
  "tai-chinh": Wallet,
  "cong-nghiep": Factory,
  "hang-tieu-dung": ShoppingBasket,
  "dich-vu-tieu-dung": Store,
  "nguyen-vat-lieu": Pickaxe,
  "tien-ich-cong-dong": Zap,
  "vien-thong": RadioTower,
  "dau-khi": Fuel,
  "cong-nghe-thong-tin": Cpu,
  "duoc-pham-va-y-te": HeartPulse,
};

export function SectorIcon({ slug, size = 20 }: { slug: string; size?: number }) {
  const Icon = ICONS[slug] ?? Layers3;
  return <Icon size={size} aria-hidden="true" />;
}

export const multiple = (v: number | null | undefined, digits = 1) =>
  v == null || !Number.isFinite(v) || v <= 0 ? "—" : `${number(v, digits)}x`;
export const trillion = (v: number | null | undefined) => (v == null ? "—" : number(v / 1e12, v >= 1e14 ? 0 : 1));

type Box = { x0: number; y0: number; x1: number; y1: number };
type Label = { x: number; y: number; anchor: "start" | "middle" | "end" } | null;

// Label each bubble just outside its edge (right, left, above, below), taking
// the first spot that overlaps no bubble and no earlier label.
function placeBubbleLabels(points: { x: number; y: number; r: number; text: string }[], w: number, h: number): Label[] {
  const boxes: Box[] = points.map((p) => ({ x0: p.x - p.r, y0: p.y - p.r, x1: p.x + p.r, y1: p.y + p.r }));
  const hit = (b: Box) =>
    b.x0 < 4 || b.x1 > w - 4 || b.y0 < 4 || b.y1 > h - 4 ||
    boxes.some((o) => b.x0 < o.x1 && b.x1 > o.x0 && b.y0 < o.y1 && b.y1 > o.y0);
  return points.map((p) => {
    const tw = p.text.length * 7.2;
    const options: { x: number; y: number; anchor: "start" | "middle" | "end"; box: Box }[] = [
      { x: p.x + p.r + 5, y: p.y + 4, anchor: "start", box: { x0: p.x + p.r + 4, y0: p.y - 8, x1: p.x + p.r + 6 + tw, y1: p.y + 6 } },
      { x: p.x - p.r - 5, y: p.y + 4, anchor: "end", box: { x0: p.x - p.r - 6 - tw, y0: p.y - 8, x1: p.x - p.r - 4, y1: p.y + 6 } },
      { x: p.x, y: p.y - p.r - 6, anchor: "middle", box: { x0: p.x - tw / 2, y0: p.y - p.r - 19, x1: p.x + tw / 2, y1: p.y - p.r - 3 } },
      { x: p.x, y: p.y + p.r + 15, anchor: "middle", box: { x0: p.x - tw / 2, y0: p.y + p.r + 3, x1: p.x + tw / 2, y1: p.y + p.r + 19 } },
    ];
    for (const o of options) {
      if (!hit(o.box)) {
        boxes.push(o.box);
        return { x: o.x, y: o.y, anchor: o.anchor };
      }
    }
    return null;
  });
}

const W = 640;
const H = 360;
const PAD = { l: 56, r: 20, t: 18, b: 44 };

/** Each sector placed by median P/B (x) and median ROE (y); bubble area by
 *  market cap. Dashed lines are the whole-market medians. */
export function SectorMatrix({
  sectors,
  market,
  onSelect,
}: {
  sectors: SectorSummary[];
  market: { pb: number | null; roe: number | null };
  onSelect: (slug: string) => void;
}) {
  const pts = sectors.filter((s) => s.medians.pb != null && s.medians.roe != null);
  if (!pts.length) return null;
  const xs = pts.map((s) => s.medians.pb!).concat(market.pb ?? []);
  const ys = pts.map((s) => s.medians.roe! * 100).concat(market.roe != null ? market.roe * 100 : []);
  const xLo = Math.max(0, Math.floor((Math.min(...xs) - 0.15) * 10) / 10);
  const xHi = Math.ceil((Math.max(...xs) + 0.15) * 10) / 10;
  const yLo = Math.max(-10, Math.floor(Math.min(...ys) - 2));
  const yHi = Math.ceil(Math.max(...ys) + 2);
  const x = (v: number) => PAD.l + ((v - xLo) / (xHi - xLo || 1)) * (W - PAD.l - PAD.r);
  const y = (v: number) => PAD.t + ((yHi - v) / (yHi - yLo || 1)) * (H - PAD.t - PAD.b);
  const maxCap = Math.max(...pts.map((s) => s.market_cap));
  const r = (cap: number) => 6 + 16 * Math.sqrt(cap / maxCap);
  const xStep = xHi - xLo > 1.2 ? 0.2 : 0.1;
  const xTicks: number[] = [];
  for (let v = Math.ceil(xLo / xStep) * xStep; v <= xHi + 1e-9; v += xStep) xTicks.push(Math.round(v * 10) / 10);
  const yStep = yHi - yLo > 20 ? 5 : 2;
  const yTicks: number[] = [];
  for (let v = Math.ceil(yLo / yStep) * yStep; v <= yHi; v += yStep) yTicks.push(v);
  // Largest first, so the big sectors get the first label spots.
  const coords = pts
    .map((s) => ({ s, x: x(s.medians.pb!), y: y(s.medians.roe! * 100), r: r(s.market_cap), text: s.name }))
    .sort((a, b) => b.r - a.r);
  const placed = placeBubbleLabels(coords, W, H);
  const mx = market.pb != null ? x(market.pb) : null;
  const my = market.roe != null ? y(market.roe * 100) : null;
  return (
    <figure className="vn30-matrix sector-matrix">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Ma trận P/B và ROE trung vị của ${pts.length} ngành`}>
        {mx != null && my != null && (
          <>
            <rect x={PAD.l} y={PAD.t} width={mx - PAD.l} height={my - PAD.t} fill="#e9f0fd" />
            <rect x={mx} y={my} width={W - PAD.r - mx} height={H - PAD.b - my} fill="#fbf1e6" />
          </>
        )}
        {yTicks.map((v) => (
          <g key={v}>
            <line x1={PAD.l} x2={W - PAD.r} y1={y(v)} y2={y(v)} stroke="#e1e7ef" />
            <text x={PAD.l - 8} y={y(v) + 4} textAnchor="end" className="mx-tick">
              {v}%
            </text>
          </g>
        ))}
        {xTicks.map((v) => (
          <text key={v} x={x(v)} y={H - PAD.b + 18} textAnchor="middle" className="mx-tick">
            {number(v, 1)}x
          </text>
        ))}
        {mx != null && <line x1={mx} x2={mx} y1={PAD.t} y2={H - PAD.b} stroke="#8a97a8" strokeDasharray="4 4" />}
        {my != null && <line x1={PAD.l} x2={W - PAD.r} y1={my} y2={my} stroke="#8a97a8" strokeDasharray="4 4" />}
        <text x={PAD.l + 8} y={PAD.t + 16} className="mx-quad">ROE cao · P/B thấp</text>
        <text x={W - PAD.r - 8} y={H - PAD.b - 10} textAnchor="end" className="mx-quad">ROE thấp · P/B cao</text>
        <text x={(PAD.l + W - PAD.r) / 2} y={H - 6} textAnchor="middle" className="mx-axis">
          P/B trung vị →
        </text>
        <text x={14} y={(PAD.t + H - PAD.b) / 2} textAnchor="middle" className="mx-axis" transform={`rotate(-90 14 ${(PAD.t + H - PAD.b) / 2})`}>
          ROE trung vị FY
        </text>
        {coords.map((c, i) => {
          const l = placed[i];
          const rad = c.r;
          return (
            <g key={c.s.slug} className="mx-point" onClick={() => onSelect(c.s.slug)} aria-hidden="true">
              <title>
                {c.s.name}: P/B {number(c.s.medians.pb, 2)}x · ROE {percent(c.s.medians.roe)}
              </title>
              <circle cx={c.x} cy={c.y} r={rad} fill="#315be8" fillOpacity={0.22} stroke="#315be8" strokeWidth={1.5} />
              <circle cx={c.x} cy={c.y} r={3} fill="#315be8" />
              {l && (
                <text x={l.x} y={l.y} textAnchor={l.anchor} className="mx-label">
                  {c.s.name}
                </text>
              )}
            </g>
          );
        })}
      </svg>
      <figcaption>
        Kích thước bong bóng theo vốn hóa ngành. Đường nét đứt: trung vị toàn thị trường (P/B{" "}
        {multiple(market.pb, 2)}, ROE {percent(market.roe)}). Góc trên trái: sinh lời cao hơn trong khi
        giá so với giá trị sổ sách thấp hơn thị trường. Bấm một ngành để mở phân tích.
      </figcaption>
    </figure>
  );
}
