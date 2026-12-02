"use client";
import {
  Area,
  AreaChart,
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ChartTooltip, endLabel } from "@/components/ui/chart-parts";
import { CHART, axisDate, axisProps, spanDays } from "@/lib/chart-theme";
import { drawdowns, type EquityPoint } from "@/lib/backtest";
import { number } from "@/lib/format";

export type Stats = {
  return: number;
  cagr: number;
  sharpe: number;
  max_drawdown: number;
  trades?: number;
  win_rate?: number | null;
  open_positions?: number;
};
export type Equity = { time: string; rule_v1: number; hold: number };

export const STRATEGY = "EMA29/50 · MACD · RSI";

export const REASONS: Record<string, string> = {
  ready: "Đủ cùng kỳ",
  no_data: "Chưa có giá",
  failed: "Lỗi nguồn giá",
  stale_price: "Thiếu phiên cuối",
  insufficient_history: "Lịch sử ngắn",
  insufficient_indicators: "Thiếu chỉ báo",
  insufficient_data: "Chưa đủ dữ liệu",
  calculation_failed: "Chưa tính được",
  suspected_unadjusted_price: "Nghi giá chưa điều chỉnh quyền",
};

const pct1Format = new Intl.NumberFormat("vi-VN", { style: "percent", minimumFractionDigits: 1, maximumFractionDigits: 1 });
/** Fraction as a percentage with one decimal, so 0,0297 reads "3,0%" like the report. */
export const pct1 = (v: number | null | undefined) => (v == null || !Number.isFinite(v) ? "—" : pct1Format.format(v));

/** Signed percentage-point gap, e.g. "+3,2 điểm %". */
export function points(v: number | null | undefined, digits = 1) {
  if (v == null || !Number.isFinite(v)) return "—";
  return `${v > 0 ? "+" : v < 0 ? "−" : ""}${number(Math.abs(v), digits)} điểm %`;
}

export function EquityChart({ rows, height = 300 }: { rows: EquityPoint[]; height?: number }) {
  const span = spanDays(rows[0]?.time, rows.at(-1)?.time);
  // Keep the two end labels apart when the lines finish close together.
  const last = rows.at(-1);
  const gap = last ? Number(last.rule_v1) - Number(last.hold) : 0;
  const near = Number.isFinite(gap) && Math.abs(gap) < 4;
  const ruleDy = near ? (gap >= 0 ? -7 : 7) : 0;
  return (
    <div className="backtest-equity" style={{ height }} role="img" aria-label="Đường vốn quy tắc và mua-và-giữ, gốc 100">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={rows} margin={{ top: 14, right: 112, left: 0, bottom: 6 }}>
          <CartesianGrid stroke={CHART.grid} vertical={false} />
          <XAxis dataKey="time" {...axisProps} tickFormatter={axisDate(span)} minTickGap={48} />
          <YAxis width={44} domain={["auto", "auto"]} {...axisProps} tickFormatter={(v) => number(Number(v), 0)} />
          <ReferenceLine y={100} stroke={CHART.reference} strokeDasharray="4 4" />
          <Tooltip content={<ChartTooltip against="hold" againstLabel="mua và giữ" digits={1} />} />
          <Line name="Quy tắc" type="linear" dataKey="rule_v1" stroke={CHART.rule} dot={false} strokeWidth={2.2} isAnimationActive={false} label={endLabel("Quy tắc", CHART.rule, rows.length, 1, ruleDy)} />
          <Line name="Mua và giữ" type="linear" dataKey="hold" stroke={CHART.hold} dot={false} strokeWidth={2} strokeDasharray="5 4" isAnimationActive={false} label={endLabel("Mua và giữ", CHART.hold, rows.length, 1, -ruleDy)} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

export function DrawdownChart({ rows, height = 200 }: { rows: EquityPoint[]; height?: number }) {
  const data = drawdowns(rows, ["rule_v1", "hold"]);
  const span = spanDays(rows[0]?.time, rows.at(-1)?.time);
  return (
    <div className="backtest-equity" style={{ height }} role="img" aria-label="Mức sụt giảm từ đỉnh của quy tắc và mua-và-giữ">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 16, left: 0, bottom: 6 }}>
          <CartesianGrid stroke={CHART.grid} vertical={false} />
          <XAxis dataKey="time" {...axisProps} tickFormatter={axisDate(span)} minTickGap={48} />
          <YAxis width={44} {...axisProps} tickFormatter={(v) => `${number(Number(v), 0)}%`} />
          <Tooltip content={<ChartTooltip digits={1} unit="%" />} />
          <Area name="Mua và giữ" type="linear" dataKey="hold" stroke={CHART.hold} fill={CHART.hold} fillOpacity={0.08} strokeWidth={1.4} strokeDasharray="5 4" isAnimationActive={false} />
          <Area name="Quy tắc" type="linear" dataKey="rule_v1" stroke={CHART.down} fill={CHART.down} fillOpacity={0.14} strokeWidth={1.8} isAnimationActive={false} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
