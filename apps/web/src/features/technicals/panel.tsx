"use client";
import { useApi } from "@/lib/api/client";
import { date, number } from "@/lib/format";
import { Panel, State } from "@/components/ui/common";
import type { Technical } from "@/features/reports/types";
import Candlestick from "./candlestick";
import type { DailyBar } from "./chart-data";
import "./panel.css";

const labels: Record<string, string> = {
  rsi14: "RSI14 · Wilder",
  sma20: "SMA20",
  sma50: "SMA50",
  sma200: "SMA200",
  macd: "MACD (12,26)",
  macd_signal: "Tín hiệu EMA9",
  macd_histogram: "MACD histogram",
  atr14: "ATR14 · Wilder",
  bb_upper: "Bollinger trên",
  bb_lower: "Bollinger dưới",
  volume_avg20: "KL trung bình 20 phiên",
  volume_ratio: "KL / trung bình 20 phiên",
};
export function TechnicalMetrics({ data }: { data: Technical }) {
  return (
    <>
      <p className="footnote">
        {data.count} phiên · Đến {date(data.as_of)}
        {data.stale ? " · Cache cũ, nguồn đang lỗi" : ""}
      </p>
      <dl className="technical-metrics">
        {Object.entries(labels).map(([key, label]) => (
          <div key={key}>
            <dt>{label}</dt>
            <dd>{number(data.metrics[key], key === "volume_avg20" ? 0 : 2)}</dd>
          </div>
        ))}
      </dl>
      {data.observations.map((text) => (
        <p key={text}>{text}</p>
      ))}
      <p className="footnote">
        {data.methodology} {data.basis}
      </p>
    </>
  );
}
export default function TechnicalPanel({ ticker }: { ticker: string }) {
  const result = useApi<Technical & { bars: DailyBar[] }>(
    `/api/v1/stocks/${ticker}/technical`,
  );
  return (
    <Panel>
      <h2>Chỉ báo theo nến ngày</h2>
      <State error={result.error} loading={result.loading} />
      {result.data && (
        <>
          <p className="footnote">
            {result.data.count} phiên · Đến {date(result.data.as_of)} · Nến ngày
            SSI{result.data.stale ? " · Cache cũ, nguồn đang lỗi" : ""}
          </p>
          <Candlestick
            key={ticker}
            bars={result.data.bars ?? []}
            ticker={ticker}
          />
          <p className="footnote">{result.data.basis}</p>
          <details className="technical-details">
            <summary>Xem chỉ báo và nhận xét</summary>
            <TechnicalMetrics data={result.data} />
          </details>
        </>
      )}
    </Panel>
  );
}
