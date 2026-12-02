"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowRight, ShieldCheck } from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ChartTooltip, endLabel } from "@/components/ui/chart-parts";
import { Change, Skeleton } from "@/components/ui/common";
import { RatingPill } from "@/components/ui/rating-pill";
import { API, useApi } from "@/lib/api/client";
import { CHART, axisDate, axisProps, spanDays } from "@/lib/chart-theme";
import { date, number, percent } from "@/lib/format";
import { isLargeGap } from "@/lib/rating";
import { bucketOf, type Vn30Row } from "@/lib/vn30";
import ValuationRange from "@/features/recommendations/valuation-range";

type Bars = { bars: { time: string; close: number }[] };
const signed = (v: number | null | undefined) =>
  v == null ? "—" : `${v >= 0 ? "+" : "−"}${percent(Math.abs(v))}`;
const COMPARE_COLORS = [CHART.stock, CHART.hold, CHART.upcom, CHART.hnx];

/** One stock: price trend, valuation, scenarios and risk, all from saved data. */
export function StockDetail({ row }: { row: Vn30Row }) {
  const history = useApi<Bars>(`/api/v1/stocks/${row.ticker}/prices?days=120`);
  const bars = history.data?.bars ?? [];
  const low = bucketOf(row) === "none";
  return (
    <div className="vn30-detail">
      <div className="vn30-detail-head">
        <div>
          <span className="muted">{row.sector ?? "—"} · HOSE</span>
          <p className="vn30-detail-name">{row.name}</p>
        </div>
        <RatingPill code={row.rating} />
      </div>
      <div className="vn30-detail-price">
        <strong>{number(row.price, 0)} đ</strong>
        <span>
          1 tháng <Change value={row.return_1m == null ? null : row.return_1m * 100} points /> · VN-Index{" "}
          <Change value={row.benchmark_1m == null ? null : row.benchmark_1m * 100} points />
        </span>
      </div>
      {bars.length > 1 ? (
        <div className="vn30-detail-chart" role="img" aria-label={`Giá ${row.ticker} ${bars.length} phiên gần nhất`}>
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={bars} margin={{ top: 6, right: 6, left: 0, bottom: 0 }}>
              <CartesianGrid vertical={false} stroke={CHART.grid} />
              <XAxis dataKey="time" {...axisProps} minTickGap={40} tickFormatter={axisDate(spanDays(bars[0].time, bars.at(-1)!.time))} />
              <YAxis domain={["auto", "auto"]} width={56} {...axisProps} tickFormatter={(v) => number(Number(v))} />
              <Tooltip content={<ChartTooltip digits={0} />} />
              <Area type="linear" dataKey="close" name="Giá" stroke={CHART.stock} fill={CHART.stock} fillOpacity={0.08} strokeWidth={2} isAnimationActive={false} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      ) : history.loading ? (
        <Skeleton rows={4} label="Đang tải giá" />
      ) : null}

      <section>
        <h3>Đánh giá cơ bản</h3>
        <div className="vn30-detail-grid">
          <div>
            <span>Giá trị hợp lý cơ sở</span>
            <b>{number(row.target_base, 0)}</b>
          </div>
          <div>
            <span>Chênh lệch so với giá</span>
            <b>{low ? "Chưa đủ căn cứ" : signed(row.upside)}</b>
          </div>
          <div className="span-2">
            <span>
              Điểm cơ bản tổng hợp <b>{row.total_score == null ? "—" : `${number(row.total_score, 0)}/100`}</b>
            </span>
            <progress max={100} value={row.total_score ?? 0} aria-label="Điểm cơ bản tổng hợp" />
          </div>
        </div>
        <ConfidenceNote row={row} />
      </section>

      {!low && (
        <section>
          <h3>Ba kịch bản định giá</h3>
          <ValuationRange price={row.price} bear={row.target_bear} base={row.target_base} bull={row.target_bull} />
          <ul className="val-scenarios">
            {(
              [
                ["Bi quan", row.target_bear, false],
                ["Cơ sở", row.target_base, true],
                ["Lạc quan", row.target_bull, false],
              ] as [string, number | null | undefined, boolean][]
            ).map(([name, v, base]) => (
              <li key={name} className={base ? "is-base" : ""}>
                <span>{name}</span>
                <b>{number(v, 0)}</b>
                <small>{v != null && row.price ? `${signed(v / row.price - 1)} so với giá` : "—"}</small>
              </li>
            ))}
          </ul>
          {isLargeGap(row.upside) && (
            <p className="footnote">Chênh lệch trên 40% thường phản ánh giả định (bội số, chi phí vốn), cần đọc kỹ phần định giá.</p>
          )}
        </section>
      )}

      <section>
        <h3>Rủi ro</h3>
        <dl className="vn30-detail-grid three">
          <div>
            <dt>Biến động năm</dt>
            <dd>{percent(row.volatility)}</dd>
          </div>
          <div>
            <dt>Giảm sâu nhất 1 năm</dt>
            <dd>{percent(row.max_drawdown)}</dd>
          </div>
          <div>
            <dt>Thanh khoản 20 phiên</dt>
            <dd>{row.liquidity == null ? "—" : `${number(row.liquidity / 1e9)} tỷ`}</dd>
          </div>
        </dl>
      </section>

      <Link className="start-cta wide" href={`/stock/${row.ticker}?tab=recommendation`}>
        Xem phân tích đầy đủ {row.ticker} <ArrowRight size={16} aria-hidden="true" />
      </Link>
      <p className="footnote">
        Giá đến {date(row.prices_as_of)}, định giá phiên {date(row.session)}. Công cụ phân tích học thuật, không phải khuyến nghị đầu tư.
      </p>
    </div>
  );
}

export function ConfidenceNote({ row }: { row: Vn30Row }) {
  return (
    <div className="val-confidence">
      <ShieldCheck size={20} aria-hidden="true" />
      <div>
        <b>Độ tin cậy định giá</b>
        <p>{row.confidence_reason ? `${row.confidence_reason}. ` : ""}Đây không phải xác suất sinh lời.</p>
      </div>
      <span className={`conf-badge conf-${(row.confidence || "").toLowerCase().replace(/\s+/g, "-")}`}>
        {row.confidence ? row.confidence.charAt(0) + row.confidence.slice(1).toLowerCase() : "—"}
      </span>
    </div>
  );
}

type Perf = { time: string } & Record<string, number | string>;

/** Rebase each stock's closes to 100 on their first common session. */
function usePerformance(tickers: string[]) {
  const [data, setData] = useState<Perf[] | null>(null);
  const key = tickers.join(",");
  useEffect(() => {
    let live = true;
    setData(null);
    Promise.all(
      tickers.map((t) =>
        fetch(`${API}/api/v1/stocks/${t}/prices?days=120`)
          .then((r) => (r.ok ? r.json() : { bars: [] }))
          .then((j: Bars) => new Map(j.bars.map((b) => [b.time, b.close]))),
      ),
    )
      .then((maps) => {
        const common = [...maps[0].keys()].filter((d) => maps.every((m) => m.has(d))).sort();
        const out = common.map((d) => {
          const p: Perf = { time: d };
          tickers.forEach((t, i) => (p[t] = (maps[i].get(d)! / maps[i].get(common[0])!) * 100));
          return p;
        });
        if (live) setData(out);
      })
      .catch(() => live && setData([]));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return data;
}

/** Side-by-side comparison of 2–4 selected stocks. */
export function CompareView({ rows }: { rows: Vn30Row[] }) {
  const perf = usePerformance(rows.map((r) => r.ticker));
  const metrics: { label: string; value: (r: Vn30Row) => React.ReactNode }[] = [
    { label: "Ngành", value: (r) => r.sector ?? "—" },
    { label: "Giá tham chiếu", value: (r) => number(r.price, 0) },
    { label: "Giá hợp lý cơ sở", value: (r) => number(r.target_base, 0) },
    { label: "Chênh lệch", value: (r) => (bucketOf(r) === "none" ? "Chưa đủ căn cứ" : signed(r.upside)) },
    { label: "Nhãn", value: (r) => <RatingPill code={r.rating} small /> },
    { label: "Độ tin cậy", value: (r) => (r.confidence ? r.confidence.toLowerCase() : "—") },
    { label: "Biến động năm", value: (r) => percent(r.volatility) },
    { label: "Giảm sâu nhất 1 năm", value: (r) => percent(r.max_drawdown) },
    { label: "Thanh khoản 20 phiên", value: (r) => (r.liquidity == null ? "—" : `${number(r.liquidity / 1e9)} tỷ`) },
    { label: "1 tháng", value: (r) => <Change value={r.return_1m == null ? null : r.return_1m * 100} points /> },
  ];
  return (
    <div className="vn30-compare">
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              <th scope="col">Chỉ tiêu</th>
              {rows.map((r, i) => (
                <th key={r.ticker} scope="col" className="numeric">
                  <span className="compare-key" style={{ background: COMPARE_COLORS[i] }} aria-hidden="true" /> {r.ticker}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {metrics.map((m) => (
              <tr key={m.label}>
                <th scope="row">{m.label}</th>
                {rows.map((r) => (
                  <td key={r.ticker} className="numeric">
                    {m.value(r)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <section>
        <h3>Điểm cơ bản tổng hợp</h3>
        <ul className="count-bars static">
          {rows.map((r, i) => (
            <li key={r.ticker}>
              <span className="count-bars-head">
                <span>{r.ticker}</span>
                <b>{r.total_score == null ? "—" : `${number(r.total_score, 0)}/100`}</b>
              </span>
              <span className="count-bars-track" aria-hidden="true">
                <span style={{ width: `${r.total_score ?? 0}%`, background: COMPARE_COLORS[i] }} />
              </span>
            </li>
          ))}
        </ul>
      </section>
      <section>
        <h3>Hiệu suất giá (gốc 100 tại phiên chung đầu kỳ)</h3>
        {perf == null ? (
          <Skeleton rows={4} label="Đang tải giá để so sánh" />
        ) : perf.length > 1 ? (
          <div className="vn30-detail-chart tall" role="img" aria-label={`So sánh giá ${rows.map((r) => r.ticker).join(", ")}`}>
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={perf} margin={{ top: 10, right: 70, left: 0, bottom: 0 }}>
                <CartesianGrid vertical={false} stroke={CHART.grid} />
                <XAxis dataKey="time" {...axisProps} minTickGap={40} tickFormatter={axisDate(spanDays(perf[0].time, perf.at(-1)!.time))} />
                <YAxis domain={["auto", "auto"]} width={44} {...axisProps} tickFormatter={(v) => number(Number(v))} />
                <Tooltip content={<ChartTooltip digits={1} />} />
                {rows.map((r, i) => (
                  <Line
                    key={r.ticker}
                    dataKey={r.ticker}
                    name={r.ticker}
                    stroke={COMPARE_COLORS[i]}
                    strokeWidth={2}
                    dot={false}
                    isAnimationActive={false}
                    label={endLabel(r.ticker, COMPARE_COLORS[i], perf.length)}
                  />
                ))}
              </LineChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <p className="empty-note">Chưa đủ phiên giá chung để so sánh.</p>
        )}
      </section>
      <p className="footnote">Số liệu từ bản đánh giá đã lưu và giá SSI; so sánh không phải khuyến nghị chọn mã.</p>
    </div>
  );
}
