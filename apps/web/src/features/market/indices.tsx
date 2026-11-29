"use client";
import { useState } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useApi } from "@/lib/api/client";
import { number, date } from "@/lib/format";
import { Panel, SectionTitle, State, Empty } from "@/components/ui/common";
import type { SSIIndex } from "./ssi-chart";

const indices = [
  { symbol: "VNINDEX", name: "VN-Index", color: "#315be8" },
  { symbol: "HNXINDEX", name: "HNX-Index", color: "#8b46de" },
  { symbol: "UPCOMINDEX", name: "UPCoM-Index", color: "#10859b" },
] as const;
type Bar = { time: string; close: number; volume: number | null };
type History = {
  bars: Bar[];
  as_of: string | null;
  source: string;
  stale: boolean;
  note?: string;
};
const ranges = {
  "1w": { label: "1 tuần", days: 7 },
  "1m": { label: "1 tháng", days: 30 },
  "3m": { label: "3 tháng", days: 90 },
  "6m": { label: "6 tháng", days: 180 },
  "1y": { label: "1 năm", days: 365 },
};
function useIndex(symbol: string) {
  return {
    quote: useApi<SSIIndex>(`/api/v1/indices/${symbol}/summary`, 30000),
    history: useApi<History>(
      `/api/v1/indices/${symbol}/prices?days=365`,
      60000,
    ),
  };
}
function sparkline(bars: Bar[]) {
  const values = bars.map((b) => b.close),
    lo = Math.min(...values),
    span = Math.max(...values) - lo || 1;
  return values
    .map(
      (v, i) =>
        `${8 + (i / Math.max(1, values.length - 1)) * 284},${66 - ((v - lo) / span) * 52}`,
    )
    .join(" ");
}

export default function MarketIndices() {
  const vn = useIndex("VNINDEX"),
    hnx = useIndex("HNXINDEX"),
    upcom = useIndex("UPCOMINDEX");
  const resources = [vn, hnx, upcom];
  const [selected, setSelected] = useState(0);
  const [range, setRange] = useState<keyof typeof ranges>("1m");
  const config = indices[selected],
    resource = resources[selected];
  const allBars = resource.history.data?.bars ?? [];
  const lastDate = allBars.at(-1)?.time;
  const cutoff = lastDate ? new Date(`${lastDate}T00:00:00Z`) : null;
  cutoff?.setUTCDate(cutoff.getUTCDate() - ranges[range].days);
  const bars = cutoff
    ? allBars.filter((b) => b.time >= cutoff.toISOString().slice(0, 10))
    : [];
  const quote = resource.quote.data;
  return (
    <Panel className="market-indices">
      <SectionTitle
        title="Tổng quan thị trường"
        sub="HOSE · HNX · UPCoM — chọn một chỉ số để xem chi tiết"
      />
      <div
        className="index-cards"
        role="group"
        aria-label="Chọn chỉ số thị trường"
      >
        {indices.map((item, i) => {
          const r = resources[i],
            history = r.history.data?.bars.slice(-21) ?? [],
            q = r.quote.data;
          return (
            <button
              key={item.symbol}
              type="button"
              className={`index-card ${selected === i ? "selected" : ""}`}
              aria-pressed={selected === i}
              onClick={() => setSelected(i)}
              style={{ "--index-color": item.color } as React.CSSProperties}
            >
              <span className="index-card-title">
                {item.name}
                <span>
                  {q?.stale || r.history.data?.stale ? "Cache cũ" : "SSI REST"}
                </span>
              </span>
              <strong>{number(q?.price ?? history.at(-1)?.close, 2)}</strong>
              <span
                className={
                  q?.change_percent == null
                    ? "muted"
                    : q.change_percent >= 0
                      ? "positive"
                      : "negative"
                }
              >
                {q?.change_percent != null && q.change_percent > 0 ? "+" : ""}
                {number(q?.change_percent, 2)}
                {q?.change_percent != null ? "%" : ""}
              </span>
              {history.length > 1 ? (
                <svg
                  viewBox="0 0 300 78"
                  role="img"
                  aria-label={`Diễn biến 21 phiên ${item.name}`}
                >
                  <polyline
                    points={sparkline(history)}
                    fill="none"
                    stroke={item.color}
                    strokeWidth="3"
                    vectorEffect="non-scaling-stroke"
                  />
                </svg>
              ) : (
                <span className="index-card-empty">
                  {r.history.loading
                    ? "Đang đọc biểu đồ…"
                    : "Chưa có lịch sử từ SSI"}
                </span>
              )}
              <small>Phiên {date(q?.as_of ?? r.history.data?.as_of)}</small>
            </button>
          );
        })}
      </div>
      <section
        className="selected-index"
        aria-label={`Biểu đồ chi tiết ${config.name}`}
      >
        <div className="selected-index-heading">
          <div>
            <h2>{config.name}</h2>
            <div className="ssi-price">
              <strong>{number(quote?.price ?? bars.at(-1)?.close, 2)}</strong>
              <span
                className={
                  (quote?.change_percent ?? 0) >= 0 ? "positive" : "negative"
                }
              >
                {quote?.change_percent != null
                  ? `${quote.change_percent > 0 ? "+" : ""}${number(quote.change_percent, 2)}%`
                  : "—"}
              </span>
            </div>
          </div>
          <div
            className="index-ranges"
            role="group"
            aria-label="Khoảng thời gian biểu đồ"
          >
            {Object.entries(ranges).map(([key, value]) => (
              <button
                type="button"
                key={key}
                aria-pressed={range === key}
                className={range === key ? "selected" : ""}
                onClick={() => setRange(key as keyof typeof ranges)}
              >
                {value.label}
              </button>
            ))}
          </div>
        </div>
        <State
          loading={resource.history.loading}
          error={resource.history.error || resource.quote.error}
        />
        {bars.length ? (
          <>
            <div
              className="chart-frame index-detail-chart"
              role="img"
              aria-label={`Lịch sử ${config.name} ${ranges[range].label}`}
            >
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={bars}
                  margin={{ top: 16, right: 12, left: 0, bottom: 5 }}
                >
                  <CartesianGrid vertical={false} stroke="#e7edf4" />
                  <XAxis
                    dataKey="time"
                    tickFormatter={(v) => date(String(v)).slice(0, 5)}
                    minTickGap={35}
                    tickLine={false}
                    axisLine={false}
                  />
                  <YAxis
                    domain={["auto", "auto"]}
                    width={65}
                    tickFormatter={(v) => number(Number(v))}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    labelFormatter={(v) => date(String(v))}
                    formatter={(v) => [number(Number(v), 2), "Điểm"]}
                  />
                  <Area
                    type="linear"
                    dataKey="close"
                    name="Điểm"
                    stroke={config.color}
                    fill={config.color}
                    fillOpacity={0.07}
                    strokeWidth={2.5}
                    isAnimationActive={false}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
            <p className="footnote">
              {bars.length} phiên · {date(bars[0].time)} –{" "}
              {date(bars.at(-1)?.time)} · {resource.history.data?.source}
              {resource.history.data?.stale ? " · Cache cũ" : ""}
            </p>
          </>
        ) : (
          !resource.history.loading &&
          !resource.history.error && (
            <Empty title="Chưa có lịch sử chỉ số">
              Nguồn chưa trả dữ liệu cho chỉ số này.
            </Empty>
          )
        )}
        {quote && (
          <div className="ssi-breadth index-breadth">
            <span>
              Tăng giá <b className="positive">{number(quote.advances)}</b>
            </span>
            <span>
              Giảm giá <b className="negative">{number(quote.declines)}</b>
            </span>
            <span>
              Đứng giá <b>{number(quote.unchanged)}</b>
            </span>
            <span>
              GTGD{" "}
              <b>
                {quote.value == null ? "—" : `${number(quote.value / 1e9)} tỷ`}
              </b>
            </span>
          </div>
        )}
        <p className="footnote">
          Dữ liệu thật SSI FastConnect REST; biểu đồ nhỏ hiển thị tối đa 21
          phiên. Khung thời gian tính theo ngày lịch từ phiên cuối; không nội
          suy khi thiếu dữ liệu.
        </p>
      </section>
    </Panel>
  );
}
