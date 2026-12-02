"use client";
import { number, percent } from "@/lib/format";
import { BUCKETS, bucketOf, type Bucket, type Vn30Row } from "@/lib/vn30";

// Fill colours for points/segments, one per valuation bucket (blue → grey →
// amber; never green/red, which mean price up/down on this site).
export const BUCKET_FILL: Record<Bucket, string> = {
  low: "#2f5fd0",
  fair: "#7b8797",
  high: "#c46a12",
  none: "#c5cfdb",
};

const W = 640;
const H = 380;
const PAD = { l: 52, r: 18, t: 18, b: 44 };

function scale(lo: number, hi: number, a: number, b: number) {
  return (v: number) => a + ((v - lo) / (hi - lo || 1)) * (b - a);
}

type Placed = { dx: number; dy: number; anchor: "start" | "end" } | null;

// Greedy label placement: try right, left, above and below each dot and keep
// the first spot that overlaps no earlier label or dot; otherwise no label
// (the dot stays, and the chip row still names it).
export function placeLabels(points: { x: number; y: number; text: string }[]) {
  const boxes: { x0: number; y0: number; x1: number; y1: number }[] = points.map((p) => ({
    x0: p.x - 7, y0: p.y - 7, x1: p.x + 7, y1: p.y + 7,
  }));
  const hit = (b: { x0: number; y0: number; x1: number; y1: number }) =>
    boxes.some((o) => b.x0 < o.x1 && b.x1 > o.x0 && b.y0 < o.y1 && b.y1 > o.y0);
  const options: { dx: number; dy: number; anchor: "start" | "end" }[] = [
    { dx: 9, dy: 4, anchor: "start" },
    { dx: -9, dy: 4, anchor: "end" },
    { dx: 9, dy: -9, anchor: "start" },
    { dx: 9, dy: 16, anchor: "start" },
    { dx: -9, dy: -9, anchor: "end" },
    { dx: -9, dy: 16, anchor: "end" },
  ];
  return points.map((p): Placed => {
    const w = p.text.length * 7.6;
    for (const o of options) {
      const x0 = o.anchor === "start" ? p.x + o.dx : p.x + o.dx - w;
      const b = { x0, y0: p.y + o.dy - 11, x1: x0 + w, y1: p.y + o.dy + 2 };
      if (!hit(b)) {
        boxes.push(b);
        return o;
      }
    }
    return null;
  });
}

/** Fundamental score (x) against the gap to fair value (y). */
export function ValuationMatrix({
  rows,
  selected,
  onSelect,
}: {
  rows: Vn30Row[];
  selected: string | null;
  onSelect: (ticker: string) => void;
}) {
  const pts = rows.filter(
    (r) => r.total_score != null && r.upside != null && r.confidence !== "THẤP",
  );
  const ys = pts.map((r) => r.upside! * 100);
  const yLo = Math.min(-30, Math.floor((Math.min(...ys, 0) - 5) / 10) * 10);
  const yHi = Math.max(40, Math.ceil((Math.max(...ys, 0) + 5) / 10) * 10);
  // Zoom the score axis to the data (scores cluster around 40–80) but keep 50 in view.
  const xs = pts.map((r) => r.total_score!);
  const xLo = Math.max(0, Math.min(40, Math.floor((Math.min(...xs, 50) - 5) / 10) * 10));
  const xHi = Math.min(100, Math.max(60, Math.ceil((Math.max(...xs, 50) + 5) / 10) * 10));
  const x = scale(xLo, xHi, PAD.l, W - PAD.r);
  const y = scale(yHi, yLo, PAD.t, H - PAD.b);
  const midX = x(50);
  const zeroY = y(0);
  const yTicks = [];
  for (let v = yLo; v <= yHi; v += yHi - yLo > 100 ? 20 : 10) yTicks.push(v);
  const hidden = rows.length - pts.length;
  return (
    <figure className="vn30-matrix">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Ma trận điểm cơ bản và chênh lệch định giá của ${pts.length} mã`}>
        <rect x={midX} y={PAD.t} width={W - PAD.r - midX} height={zeroY - PAD.t} fill="#e9f0fd" />
        <rect x={PAD.l} y={PAD.t} width={midX - PAD.l} height={zeroY - PAD.t} fill="#f3f6fb" />
        <rect x={PAD.l} y={zeroY} width={midX - PAD.l} height={H - PAD.b - zeroY} fill="#fbf1e6" />
        <rect x={midX} y={zeroY} width={W - PAD.r - midX} height={H - PAD.b - zeroY} fill="#f6f2ec" />
        {yTicks.map((v) => (
          <g key={v}>
            <line x1={PAD.l} x2={W - PAD.r} y1={y(v)} y2={y(v)} stroke="#e1e7ef" />
            <text x={PAD.l - 8} y={y(v) + 4} textAnchor="end" className="mx-tick">
              {v > 0 ? "+" : ""}
              {v}%
            </text>
          </g>
        ))}
        {Array.from({ length: (xHi - xLo) / 10 + 1 }, (_, i) => xLo + i * 10).map((v) => (
          <text key={v} x={x(v)} y={H - PAD.b + 18} textAnchor="middle" className="mx-tick">
            {v}
          </text>
        ))}
        <line x1={midX} x2={midX} y1={PAD.t} y2={H - PAD.b} stroke="#8a97a8" strokeDasharray="4 4" />
        <line x1={PAD.l} x2={W - PAD.r} y1={zeroY} y2={zeroY} stroke="#8a97a8" strokeDasharray="4 4" />
        <text x={W - PAD.r - 8} y={PAD.t + 16} textAnchor="end" className="mx-quad">Điểm cao · giá dưới hợp lý</text>
        <text x={PAD.l + 8} y={PAD.t + 16} className="mx-quad">Điểm thấp · giá dưới hợp lý</text>
        <text x={PAD.l + 8} y={H - PAD.b - 10} className="mx-quad">Điểm thấp · giá trên hợp lý</text>
        <text x={W - PAD.r - 8} y={H - PAD.b - 10} textAnchor="end" className="mx-quad">Điểm cao · giá trên hợp lý</text>
        <text x={(PAD.l + W - PAD.r) / 2} y={H - 6} textAnchor="middle" className="mx-axis">
          Điểm cơ bản tổng hợp (0–100) →
        </text>
        <text x={14} y={(PAD.t + H - PAD.b) / 2} textAnchor="middle" className="mx-axis" transform={`rotate(-90 14 ${(PAD.t + H - PAD.b) / 2})`}>
          Chênh lệch so với giá hợp lý
        </text>
        {(() => {
          const coords = pts.map((r) => ({
            r,
            x: x(r.total_score!),
            y: y(Math.max(yLo, Math.min(yHi, r.upside! * 100))),
            text: r.ticker,
          }));
          // The selected stock is labelled first so it always gets a spot.
          const order = [...coords].sort((a, b) => Number(b.r.ticker === selected) - Number(a.r.ticker === selected));
          const placed = placeLabels(order);
          return order.map((c, i) => {
            const on = selected === c.r.ticker;
            const l = placed[i];
            return (
              <g key={c.r.ticker} className="mx-point" onClick={() => onSelect(c.r.ticker)} aria-hidden="true">
                <title>{c.r.ticker}</title>
                {on && <circle cx={c.x} cy={c.y} r={11} fill="none" stroke="#172b42" strokeWidth={2} />}
                <circle cx={c.x} cy={c.y} r={on ? 7 : 6} fill={BUCKET_FILL[bucketOf(c.r)]} stroke="#fff" strokeWidth={1.5} />
                {l && (
                  <text x={c.x + l.dx} y={c.y + l.dy} textAnchor={l.anchor} className={on ? "mx-label on" : "mx-label"}>
                    {c.r.ticker}
                  </text>
                )}
              </g>
            );
          });
        })()}
      </svg>
      <figcaption>
        Đường dọc: điểm 50; đường ngang: giá bằng giá hợp lý cơ sở. {hidden > 0 && `${hidden} mã chưa đủ cơ sở định giá không được vẽ.`}
      </figcaption>
    </figure>
  );
}

export type Segment = { key: string; label: string; value: number; color: string; dashed?: boolean };

export function Donut({ segments, total, caption }: { segments: Segment[]; total: number; caption: string }) {
  const r = 42;
  const c = 2 * Math.PI * r;
  let offset = 0;
  return (
    <svg viewBox="0 0 110 110" className="vn30-donut" role="img" aria-label={segments.map((s) => `${s.label} ${s.value}`).join(", ")}>
      <circle cx="55" cy="55" r={r} fill="none" stroke="#eef1f5" strokeWidth="14" />
      {segments.map((s) => {
        const len = total ? (s.value / total) * c : 0;
        const el = (
          <circle
            key={s.key}
            cx="55"
            cy="55"
            r={r}
            fill="none"
            stroke={s.color}
            strokeWidth="14"
            strokeDasharray={`${len} ${c - len}`}
            strokeDashoffset={-offset}
            transform="rotate(-90 55 55)"
          />
        );
        offset += len;
        return el;
      })}
      <text x="55" y="56" textAnchor="middle" className="donut-total">
        {number(total)}
      </text>
      <text x="55" y="70" textAnchor="middle" className="donut-sub">
        {caption}
      </text>
    </svg>
  );
}

/** Clickable horizontal count bars (sector mix, confidence mix). */
export function CountBars({
  items,
  total,
  selected,
  onSelect,
  unit = "mã",
}: {
  items: { key: string; label: string; count: number; color: string }[];
  total: number;
  selected: string | null;
  onSelect: (key: string | null) => void;
  unit?: string;
}) {
  const max = Math.max(1, ...items.map((i) => i.count));
  return (
    <ul className="count-bars">
      {items.map((i) => (
        <li key={i.key}>
          <button
            type="button"
            aria-pressed={selected === i.key}
            onClick={() => onSelect(selected === i.key ? null : i.key)}
          >
            <span className="count-bars-head">
              <span>{i.label}</span>
              <b>
                {i.count} {unit}
                <small> · {percent(total ? i.count / total : 0)}</small>
              </b>
            </span>
            <span className="count-bars-track" aria-hidden="true">
              <span style={{ width: `${(i.count / max) * 100}%`, background: i.color }} />
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}

/** Annual volatility (x) against the deepest 1-year drawdown (y). */
export function RiskMap({ rows, onSelect }: { rows: Vn30Row[]; onSelect: (ticker: string) => void }) {
  const pts = rows.filter((r) => r.volatility != null && r.max_drawdown != null);
  if (!pts.length) return null;
  const xs = pts.map((r) => r.volatility! * 100);
  const ys = pts.map((r) => Math.abs(r.max_drawdown!) * 100);
  const xLo = Math.floor(Math.min(...xs) / 5) * 5;
  const xHi = Math.ceil(Math.max(...xs) / 5) * 5;
  const yLo = Math.floor(Math.min(...ys) / 10) * 10;
  const yHi = Math.ceil(Math.max(...ys) / 10) * 10;
  const x = scale(xLo, xHi, PAD.l, W - PAD.r);
  // Deeper drawdowns sit lower, so "bottom right" reads as the riskiest corner.
  const y = scale(yLo, yHi, PAD.t, H - PAD.b);
  const xt = [];
  for (let v = xLo; v <= xHi; v += 5) xt.push(v);
  const yt = [];
  for (let v = yLo; v <= yHi; v += 10) yt.push(v);
  return (
    <figure className="vn30-matrix risk">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Bản đồ rủi ro ${pts.length} mã: biến động năm và mức giảm sâu nhất 1 năm`}>
        {yt.map((v) => (
          <g key={`y${v}`}>
            <line x1={PAD.l} x2={W - PAD.r} y1={y(v)} y2={y(v)} stroke="#e1e7ef" />
            <text x={PAD.l - 8} y={y(v) + 4} textAnchor="end" className="mx-tick">
              −{v}%
            </text>
          </g>
        ))}
        {xt.map((v) => (
          <text key={`x${v}`} x={x(v)} y={H - PAD.b + 18} textAnchor="middle" className="mx-tick">
            {v}%
          </text>
        ))}
        <text x={(PAD.l + W - PAD.r) / 2} y={H - 6} textAnchor="middle" className="mx-axis">
          Biến động năm → (cao hơn = giá dao động mạnh hơn)
        </text>
        <text x={14} y={(PAD.t + H - PAD.b) / 2} textAnchor="middle" className="mx-axis" transform={`rotate(-90 14 ${(PAD.t + H - PAD.b) / 2})`}>
          Giảm sâu nhất 1 năm ↓
        </text>
        {(() => {
          const coords = pts.map((r) => ({ r, x: x(r.volatility! * 100), y: y(Math.abs(r.max_drawdown!) * 100), text: r.ticker }));
          const placed = placeLabels(coords);
          return coords.map((c, i) => (
            <g key={c.r.ticker} className="mx-point" onClick={() => onSelect(c.r.ticker)} aria-hidden="true">
              <title>{c.r.ticker}</title>
              <circle cx={c.x} cy={c.y} r={6} fill={BUCKET_FILL[bucketOf(c.r)]} stroke="#fff" strokeWidth={1.5} />
              {placed[i] && (
                <text x={c.x + placed[i]!.dx} y={c.y + placed[i]!.dy} textAnchor={placed[i]!.anchor} className="mx-label">
                  {c.r.ticker}
                </text>
              )}
            </g>
          ));
        })()}
      </svg>
      <figcaption>
        Màu chấm theo nhóm định giá: {BUCKETS.map((b) => b.short.toLowerCase()).join(" · ")}. Góc dưới bên phải: dao động mạnh và từng giảm sâu.
      </figcaption>
    </figure>
  );
}
