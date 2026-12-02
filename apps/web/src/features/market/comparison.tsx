"use client";
import { useState } from "react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useApi } from "@/lib/api/client";
import { ChartTooltip, endLabel } from "@/components/ui/chart-parts";
import { CHART, axisDate, axisProps, spanDays } from "@/lib/chart-theme";
import { date, number } from "@/lib/format";
import {
  Badge,
  Empty,
  Panel,
  SectionTitle,
  State,
  Change,
} from "@/components/ui/common";
import { normalizeIndices, type ComparisonPoint, type IndexBar } from "./comparison-data";

type History = {
  bars: IndexBar[];
  stale: boolean;
  source: string;
  as_of: string | null;
};
const series = [
  { symbol: "VNINDEX", name: "VN-Index", color: CHART.stock },
  { symbol: "HNXINDEX", name: "HNX-Index", color: CHART.hnx },
  { symbol: "UPCOMINDEX", name: "UPCoM-Index", color: CHART.upcom },
];
const ranges = {
  "1w": { label: "1 tuần", days: 7 },
  "1m": { label: "1 tháng", days: 30 },
  "3m": { label: "3 tháng", days: 90 },
  "6m": { label: "6 tháng", days: 180 },
  "1y": { label: "1 năm", days: 365 },
};

export default function MarketComparison() {
  const [range, setRange] = useState<keyof typeof ranges>("3m");
  const [retry, setRetry] = useState(0);
  const suffix = retry ? `&retry=${retry}` : "";
  const vn = useApi<History>(
    `/api/v1/indices/VNINDEX/prices?days=365${suffix}`,
    60000,
  );
  const hnx = useApi<History>(
    `/api/v1/indices/HNXINDEX/prices?days=365${suffix}`,
    60000,
  );
  const upcom = useApi<History>(
    `/api/v1/indices/UPCOMINDEX/prices?days=365${suffix}`,
    60000,
  );
  const resources = [vn, hnx, upcom];
  const loading = resources.some((r) => r.loading);
  const error =
    [...new Set(resources.map((r) => r.error).filter(Boolean))].join(" ") ||
    null;
  const points = normalizeIndices(
    {
      VNINDEX: vn.data?.bars ?? [],
      HNXINDEX: hnx.data?.bars ?? [],
      UPCOMINDEX: upcom.data?.bars ?? [],
    },
    ranges[range].days,
  );
  const [visible, setVisible] = useState<Record<string, boolean>>({
    VNINDEX: true,
    HNXINDEX: true,
    UPCOMINDEX: true,
  });
  const ready = !loading && !error && points.length >= 2;
  // Two readings of the same rebased series: growth in % from the first
  // common session, or the index level rebased to 100.
  const [mode, setMode] = useState<"growth" | "base">("growth");
  const shown =
    mode === "growth"
      ? points.map((p) => {
          const q: ComparisonPoint = { time: p.time };
          for (const s of series) q[s.symbol] = Number(p[s.symbol]) - 100;
          return q;
        })
      : points;
  return (
    <Panel className="market-comparison">
      <SectionTitle
        title="So sánh hiệu suất thị trường"
        sub="Chuẩn hóa VN-Index, HNX-Index và UPCoM-Index về 100 tại cùng phiên đầu kỳ"
        action={
          <Badge tone={resources.some((r) => r.data?.stale) ? "amber" : "blue"}>
            {resources.some((r) => r.data?.stale)
              ? "Dữ liệu cache cũ"
              : "SSI FastConnect REST"}
          </Badge>
        }
      />
      <div className="seg small comparison-mode" role="group" aria-label="Cách hiển thị">
        <button type="button" aria-pressed={mode === "growth"} onClick={() => setMode("growth")}>
          Tăng trưởng (%)
        </button>
        <button type="button" aria-pressed={mode === "base"} onClick={() => setMode("base")}>
          Chuẩn hóa 100
        </button>
      </div>
      <div className="comparison-toolbar">
        <span>
          {ready
            ? `${points.length} phiên chung · ${date(points[0].time)} – ${date(points.at(-1)?.time)}`
            : "Dùng các phiên có đủ dữ liệu cho cả ba chỉ số"}
        </span>
        <div
          className="index-ranges"
          role="group"
          aria-label="Kỳ so sánh hiệu suất"
        >
          {Object.entries(ranges).map(([key, value]) => (
            <button
              key={key}
              type="button"
              aria-pressed={range === key}
              className={range === key ? "selected" : ""}
              onClick={() => setRange(key as keyof typeof ranges)}
            >
              {value.label}
            </button>
          ))}
        </div>
      </div>
      <State loading={loading} error={error} />
      {error && (
        <button
          className="button"
          type="button"
          onClick={() => setRetry((v) => v + 1)}
        >
          Thử lại biểu đồ so sánh
        </button>
      )}
      {ready ? (
        <>
          <div
            className="comparison-chart"
            role="img"
            aria-label={`So sánh ba chỉ số, gốc 100 ngày ${date(points[0].time)}`}
          >
            <ResponsiveContainer width="100%" height="100%">
              <LineChart
                data={shown}
                margin={{ top: 18, right: 92, left: 0, bottom: 8 }}
              >
                <CartesianGrid vertical={false} stroke={CHART.grid} />
                <XAxis
                  dataKey="time"
                  {...axisProps}
                  tickFormatter={axisDate(spanDays(points[0]?.time, points.at(-1)?.time))}
                  minTickGap={40}
                />
                <YAxis
                  domain={["auto", "auto"]}
                  {...axisProps}
                  tickFormatter={(v) => (mode === "growth" ? `${number(Number(v), 0)}%` : number(Number(v), 1))}
                  width={48}
                />
                <ReferenceLine y={mode === "growth" ? 0 : 100} stroke={CHART.reference} strokeDasharray="4 4" />
                <Tooltip
                  content={
                    visible.VNINDEX ? (
                      <ChartTooltip against="VNINDEX" againstLabel="VN-Index" unit={mode === "growth" ? "%" : ""} />
                    ) : (
                      <ChartTooltip />
                    )
                  }
                />
                {series
                  .filter((s) => visible[s.symbol])
                  .map((s) => (
                    <Line
                      key={s.symbol}
                      type="linear"
                      dataKey={s.symbol}
                      name={s.name}
                      stroke={s.color}
                      strokeWidth={s.symbol === "VNINDEX" ? 2.6 : 2}
                      label={endLabel(s.name.replace("-Index", ""), s.color, shown.length)}
                      dot={false}
                      activeDot={{ r: 5, stroke: "white", strokeWidth: 2 }}
                      connectNulls={false}
                      isAnimationActive={false}
                    />
                  ))}
              </LineChart>
            </ResponsiveContainer>
          </div>
          <div
            className="comparison-legend"
            role="group"
            aria-label="Hiện hoặc ẩn chỉ số"
          >
            {series.map((s) => {
              const value = Number(points.at(-1)?.[s.symbol]) - 100;
              return (
                <button
                  key={s.symbol}
                  type="button"
                  aria-pressed={visible[s.symbol]}
                  className={visible[s.symbol] ? "" : "inactive"}
                  onClick={() =>
                    setVisible((prev) =>
                      Object.values(prev).filter(Boolean).length === 1 &&
                      prev[s.symbol]
                        ? prev
                        : { ...prev, [s.symbol]: !prev[s.symbol] },
                    )
                  }
                >
                  <i style={{ background: s.color }} />
                  {s.name}
                  <strong>
                    <Change value={value} points />
                  </strong>
                </button>
              );
            })}
          </div>
          <details className="chart-data">
            <summary>Xem số liệu chuẩn hóa</summary>
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Phiên</th>
                    {series.map((s) => (
                      <th key={s.symbol} className="numeric">
                        {s.name}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {points.map((p) => (
                    <tr key={p.time}>
                      <td>{date(p.time)}</td>
                      {series.map((s) => (
                        <td key={s.symbol} className="numeric">
                          {number(Number(p[s.symbol]), 2)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        </>
      ) : (
        !loading &&
        !error && (
          <Empty title="Chưa đủ dữ liệu để so sánh">
            Cần ít nhất hai phiên chung có giá hợp lệ của cả ba chỉ số.
          </Empty>
        )
      )}
      <p className="footnote">
        Dữ liệu SSI thật. Giá trị chuẩn hóa = điểm chỉ số / điểm tại phiên chung
        đầu kỳ × 100. Chỉ dùng các phiên đủ dữ liệu cho cả ba; không nội suy
        hoặc lấy phiên khác để bù. Đây là biến động chỉ số giá, không phải lợi
        suất đã gồm cổ tức.
      </p>
    </Panel>
  );
}
