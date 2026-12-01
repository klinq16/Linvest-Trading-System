import {
  macd,
  movingAverage,
  readIndicators,
  rsi,
  validCandle,
} from "@/features/technicals/chart-data";
import { billion, date, number } from "@/lib/format";
import { paddedDomain, visibleBars } from "./chart-data";
import type { Report } from "./types";

const W = 700,
  LEFT = 66,
  RIGHT = 650;

export function CandleChart({
  history,
  days,
}: {
  history: Report["price_history"];
  days: number;
}) {
  if (!history?.bars.length)
    return (
      <p className="report-empty">
        Chưa có lịch sử OHLC để vẽ nến cho bản báo cáo này.
      </p>
    );
  const all = history.bars;
  const shown = visibleBars(all, days);
  const candles = shown.filter(validCandle);
  if (!candles.length)
    return (
      <p className="report-empty">
        Lịch sử có giá đóng cửa nhưng thiếu OHLC hợp lệ; không tự dựng nến.
      </p>
    );
  const start = shown[0].time,
    end = shown.at(-1)!.time;
  const overlays = [29, 50].map((period, i) => ({
    period,
    color: ["#e29316", "#8056dc"][i],
    points: movingAverage(all, { kind: "EMA", period }).filter(
      (p) => p.time >= start && p.time <= end,
    ),
  }));
  const times = shown.map((b) => b.time);
  const indices = new Map(times.map((t, i) => [t, i]));
  const step = (RIGHT - LEFT) / Math.max(times.length, 1);
  const x = (time: string) => LEFT + (indices.get(time)! + 0.5) * step;
  const [lo, hi] = paddedDomain([
    ...candles.flatMap((b) => [b.low!, b.high!]),
    ...overlays.flatMap((l) => l.points.map((p) => p.value)),
  ]);
  const y = (v: number) => 260 - ((v - lo) / (hi - lo)) * 230;
  const volumes = shown.filter(
    (b) => b.volume != null && Number.isFinite(b.volume) && b.volume >= 0,
  );
  const vmax = Math.max(...volumes.map((b) => b.volume!), 1);
  const width = Math.max(0.4, Math.min(step * 0.65, 10));
  const last = candles.at(-1)!;
  return (
    <figure className="report-chart report-candle-chart">
      <svg
        viewBox={`0 0 ${W} 405`}
        role="img"
        aria-label={`Biểu đồ nến ${history.source}: OHLC, khối lượng và EMA29, EMA50; ${date(start)} đến ${date(end)}`}
      >
        <text x={LEFT} y="16">
          Giá · VND/cp
        </text>
        {[0, 0.25, 0.5, 0.75, 1].map((f) => {
          const v = lo + (hi - lo) * f;
          return (
            <g key={f}>
              <line x1={LEFT} y1={y(v)} x2={RIGHT} y2={y(v)} stroke="#e4e8e2" />
              <text x={LEFT - 8} y={y(v) + 3} textAnchor="end">
                {number(v, 0)}
              </text>
            </g>
          );
        })}
        {candles.map((b) => {
          const color = b.close >= b.open! ? "#169b70" : "#df525e";
          return (
            <g key={b.time} data-candle={b.time}>
              <line
                x1={x(b.time)}
                y1={y(b.high!)}
                x2={x(b.time)}
                y2={y(b.low!)}
                stroke={color}
                strokeWidth="1"
              />
              <rect
                x={x(b.time) - width / 2}
                y={Math.min(y(b.open!), y(b.close))}
                width={width}
                height={Math.max(1, Math.abs(y(b.open!) - y(b.close)))}
                fill={color}
              />
            </g>
          );
        })}
        {overlays.map((line) => (
          <path
            key={line.period}
            data-overlay={`EMA${line.period}`}
            d={line.points
              .map(
                (p, i) =>
                  `${i ? "L" : "M"}${x(p.time).toFixed(2)},${y(p.value).toFixed(2)}`,
              )
              .join(" ")}
            fill="none"
            stroke={line.color}
            strokeWidth="1.8"
          />
        ))}
        <text x={LEFT} y="292">
          Khối lượng · cổ phiếu
        </text>
        <line x1={LEFT} y1="365" x2={RIGHT} y2="365" stroke="#dbe3d8" />
        {volumes.map((b) => (
          <rect
            key={b.time}
            data-volume={b.time}
            x={x(b.time) - width / 2}
            y={365 - (b.volume! / vmax) * 62}
            width={width}
            height={(b.volume! / vmax) * 62}
            fill={
              b.open != null && b.close < b.open ? "#df525e88" : "#169b7088"
            }
          />
        ))}
        {[
          ...new Set([0, Math.floor((times.length - 1) / 2), times.length - 1]),
        ].map((i, n) => (
          <text
            key={i}
            x={x(times[i])}
            y="387"
            textAnchor={
              n === 0 ? "start" : i === times.length - 1 ? "end" : "middle"
            }
          >
            {date(times[i])}
          </text>
        ))}
      </svg>
      <figcaption>
        <span className="report-legend" style={{ color: "#169b70" }}>
          Nến tăng
        </span>
        <span className="report-legend" style={{ color: "#df525e" }}>
          Nến giảm
        </span>
        {overlays.map((l) => (
          <span
            key={l.period}
            className="report-legend"
            style={{ color: l.color }}
          >
            EMA{l.period}
            {l.points.length ? "" : " · thiếu lịch sử"}
          </span>
        ))}
      </figcaption>
      <p className="report-caption">
        {candles.length}/{shown.length} phiên có OHLC hợp lệ · {date(start)} –{" "}
        {date(end)}. EMA tính trên toàn bộ lịch sử trước khi chọn khoảng hiển
        thị, cùng công thức trên web. {history.source}
        {history.stale ? " · Nguồn cache cũ" : ""}.
      </p>
      <p className="report-caption">
        Phiên {date(last.time)}: O {number(last.open, 0)} · H{" "}
        {number(last.high, 0)} · L {number(last.low, 0)} · C{" "}
        {number(last.close, 0)} · KL {number(last.volume, 0)}.
      </p>
    </figure>
  );
}

export function FinancialTrend({ rows }: { rows: Report["summary"] }) {
  const values = rows
    .flatMap((r) => [r.revenue, r.profit])
    .filter((v): v is number => v != null);
  if (!values.length) return null;
  const [lo, hi] = paddedDomain(values, true);
  const y = (v: number) => 205 - ((v - lo) / (hi - lo)) * 170;
  const step = (RIGHT - LEFT) / Math.max(rows.length, 1),
    width = Math.min(25, step * 0.28);
  return (
    <figure className="report-chart">
      <svg
        viewBox={`0 0 ${W} 252`}
        role="img"
        aria-label="Biểu đồ doanh thu và lợi nhuận sau thuế theo năm, đơn vị tỷ VND"
      >
        <text x={LEFT} y="16">
          Tỷ VND · BCTC năm
        </text>
        {[...new Set([lo, 0, (lo + hi) / 2, hi])].map((v, i) => (
          <g key={i}>
            <line x1={LEFT} y1={y(v)} x2={RIGHT} y2={y(v)} stroke="#e4e8e2" />
            <text x={LEFT - 8} y={y(v) + 3} textAnchor="end">
              {billion(v)}
            </text>
          </g>
        ))}
        {rows.map((r, i) => (
          <g key={r.year}>
            {(["revenue", "profit"] as const).map((key, j) => {
              const v = r[key];
              if (v == null) return null;
              return (
                <rect
                  key={key}
                  x={LEFT + (i + 0.5) * step + (j - 1) * (width + 2)}
                  y={Math.min(y(v), y(0))}
                  width={width}
                  height={Math.abs(y(v) - y(0))}
                  fill={["#315be8", "#aabdf8"][j]}
                />
              );
            })}
            <text x={LEFT + (i + 0.5) * step} y="235" textAnchor="middle">
              FY{r.year}
            </text>
          </g>
        ))}
      </svg>
      <figcaption>
        <span className="report-legend" style={{ color: "#315be8" }}>
          Doanh thu / thu nhập hoạt động
        </span>
        <span className="report-legend" style={{ color: "#aabdf8" }}>
          LNST theo ánh xạ
        </span>
      </figcaption>
    </figure>
  );
}

// Printable RSI14 and MACD(12,26,9) panes, computed on the full history and
// clipped to the same window as the candle chart (same formulas as the web).
export function IndicatorChart({
  history,
  days,
}: {
  history: Report["price_history"];
  days: number;
}) {
  if (!history?.bars.length) return null;
  const all = history.bars;
  const shown = visibleBars(all, days);
  if (shown.length < 2) return null;
  const start = shown[0].time,
    end = shown.at(-1)!.time;
  const inWindow = (p: { time: string }) => p.time >= start && p.time <= end;
  const r = rsi(all).filter(inWindow);
  const m = macd(all);
  const line = m.macd.filter(inWindow);
  const signal = m.signal.filter(inWindow);
  const hist = m.histogram.filter(inWindow);
  if (!r.length && !line.length) return null;
  const times = shown.map((b) => b.time);
  const indices = new Map(times.map((t, i) => [t, i]));
  const step = (RIGHT - LEFT) / Math.max(times.length, 1);
  const x = (time: string) => LEFT + (indices.get(time)! + 0.5) * step;
  // RSI pane: y 20–110; MACD pane: y 150–250.
  const yr = (v: number) => 110 - (v / 100) * 90;
  const extent = Math.max(
    ...[...line, ...signal, ...hist].map((p) => Math.abs(p.value)),
    1e-9,
  );
  const ym = (v: number) => 200 - (v / extent) * 48;
  const path = (points: { time: string; value: number }[], y: (v: number) => number) =>
    points
      .map((p, i) => `${i ? "L" : "M"}${x(p.time).toFixed(2)},${y(p.value).toFixed(2)}`)
      .join(" ");
  const width = Math.max(0.4, Math.min(step * 0.65, 8));
  const reading = readIndicators(rsi(all), m);
  return (
    <figure className="report-chart">
      <svg
        viewBox={`0 0 ${W} 270`}
        role="img"
        aria-label={`RSI14 và MACD ${date(start)} đến ${date(end)}`}
      >
        <text x={LEFT} y="14">RSI14</text>
        {[30, 50, 70].map((v) => (
          <g key={v}>
            <line
              x1={LEFT}
              y1={yr(v)}
              x2={RIGHT}
              y2={yr(v)}
              stroke={v === 50 ? "#e4e8e2" : v === 70 ? "#df525e66" : "#169b7066"}
              strokeDasharray={v === 50 ? undefined : "4 3"}
            />
            <text x={LEFT - 8} y={yr(v) + 3} textAnchor="end">
              {v}
            </text>
          </g>
        ))}
        <path d={path(r, yr)} fill="none" stroke="#8056dc" strokeWidth="1.6" />
        <text x={LEFT} y="144">MACD (12, 26, 9)</text>
        <line x1={LEFT} y1={ym(0)} x2={RIGHT} y2={ym(0)} stroke="#dbe3d8" />
        {hist.map((p) => (
          <rect
            key={p.time}
            x={x(p.time) - width / 2}
            y={Math.min(ym(p.value), ym(0))}
            width={width}
            height={Math.abs(ym(p.value) - ym(0))}
            fill={p.value >= 0 ? "#169b7088" : "#df525e88"}
          />
        ))}
        <path d={path(line, ym)} fill="none" stroke="#315be8" strokeWidth="1.6" />
        <path d={path(signal, ym)} fill="none" stroke="#e29316" strokeWidth="1.2" />
      </svg>
      <figcaption>
        <span className="report-legend" style={{ color: "#8056dc" }}>RSI14</span>
        <span className="report-legend" style={{ color: "#315be8" }}>MACD</span>
        <span className="report-legend" style={{ color: "#e29316" }}>Tín hiệu</span>
      </figcaption>
      {reading.map((t) => (
        <p className="report-caption" key={t}>
          {t}
        </p>
      ))}
    </figure>
  );
}
