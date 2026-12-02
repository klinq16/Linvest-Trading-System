"use client";
import { useState } from "react";
import { ArrowUpRight } from "lucide-react";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ChartTooltip } from "@/components/ui/chart-parts";
import { Change, Skeleton } from "@/components/ui/common";
import { Modal } from "@/components/ui/modal";
import { useApi } from "@/lib/api/client";
import { CHART, axisDate, axisProps, spanDays } from "@/lib/chart-theme";
import { date, number, percent } from "@/lib/format";
import { indexStats } from "@/lib/index-stats";
import { windowBars, type IndexBar } from "@/lib/market";
import type { SSIIndex } from "./ssi-chart";

const INDICES = [
  { symbol: "VNINDEX", name: "VN-Index", color: CHART.stock },
  { symbol: "HNXINDEX", name: "HNX-Index", color: CHART.hnx },
  { symbol: "UPCOMINDEX", name: "UPCoM-Index", color: CHART.upcom },
] as const;
const RANGES = [
  ["1w", "1T"],
  ["1m", "1Th"],
  ["3m", "3Th"],
  ["6m", "6Th"],
  ["1y", "1N"],
  ["ytd", "YTD"],
] as const;
type Range = (typeof RANGES)[number][0];
type History = { bars: IndexBar[]; as_of: string | null; source: string; stale: boolean };

function useIndex(symbol: string) {
  return {
    quote: useApi<SSIIndex>(`/api/v1/indices/${symbol}/summary`, 60000),
    history: useApi<History>(`/api/v1/indices/${symbol}/prices?days=400`),
  };
}

function Sparkline({ bars, color, label }: { bars: IndexBar[]; color: string; label: string }) {
  const v = bars.map((b) => b.close);
  const lo = Math.min(...v);
  const span = Math.max(...v) - lo || 1;
  const points = v.map((x, i) => `${(i / Math.max(1, v.length - 1)) * 120},${34 - ((x - lo) / span) * 30}`).join(" ");
  return (
    <svg className="spark" viewBox="0 0 120 36" role="img" aria-label={label} preserveAspectRatio="none">
      <polyline points={points} fill="none" stroke={color} strokeWidth="2" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

export default function IndexStrip() {
  const all = [useIndex("VNINDEX"), useIndex("HNXINDEX"), useIndex("UPCOMINDEX")];
  const [open, setOpen] = useState<number | null>(null);
  return (
    <>
      <ul className="index-strip" aria-label="Chỉ số thị trường">
        {INDICES.map((ix, i) => {
          const q = all[i].quote.data;
          const bars = all[i].history.data?.bars ?? [];
          const down = (q?.change_percent ?? 0) < 0;
          return (
            <li key={ix.symbol}>
              <button type="button" className="index-tile" onClick={() => setOpen(i)}>
                <span className="index-tile-head">
                  {ix.name}
                  <ArrowUpRight size={15} aria-hidden="true" />
                </span>
                <strong>{number(q?.price ?? bars.at(-1)?.close, 2)}</strong>
                <span className="index-tile-change">
                  <Change value={q?.change_percent} points />
                  {q?.change != null && (
                    <small>
                      {q.change >= 0 ? "+" : ""}
                      {number(q.change, 2)} điểm
                    </small>
                  )}
                </span>
                {bars.length > 1 ? (
                  <Sparkline
                    bars={bars.slice(-21)}
                    color={down ? CHART.down : CHART.up}
                    label={`Diễn biến 21 phiên ${ix.name}`}
                  />
                ) : (
                  <span className="spark skeleton-line" aria-hidden="true" />
                )}
                <small className="index-tile-foot">
                  Phiên {date(q?.as_of ?? all[i].history.data?.as_of)} · Xem chi tiết chỉ số
                </small>
              </button>
            </li>
          );
        })}
      </ul>
      <Modal
        open={open !== null}
        onClose={() => setOpen(null)}
        title="Chi tiết chỉ số thị trường"
      >
        {open !== null && <IndexDetail index={open} onIndex={setOpen} data={all} />}
      </Modal>
    </>
  );
}

function IndexDetail({
  index,
  onIndex,
  data,
}: {
  index: number;
  onIndex: (i: number) => void;
  data: ReturnType<typeof useIndex>[];
}) {
  const [range, setRange] = useState<Range>("1m");
  const ix = INDICES[index];
  const q = data[index].quote.data;
  const all = data[index].history.data?.bars ?? [];
  const bars = windowBars(all, range);
  const stats = indexStats(all);
  const change = bars.length > 1 ? bars.at(-1)!.close / bars[0].close - 1 : null;
  return (
    <div className="index-detail">
      <div className="seg" role="tablist" aria-label="Chọn chỉ số">
        {INDICES.map((x, i) => (
          <button
            key={x.symbol}
            type="button"
            role="tab"
            aria-selected={i === index}
            onClick={() => onIndex(i)}
          >
            {x.name}
          </button>
        ))}
      </div>
      <div className="index-detail-price">
        <strong>{number(q?.price ?? all.at(-1)?.close, 2)}</strong>
        <Change value={q?.change_percent} points pill />
        <small>Phiên {date(q?.as_of ?? data[index].history.data?.as_of)}</small>
      </div>
      <div className="seg small" role="group" aria-label="Khoảng thời gian">
        {RANGES.map(([id, label]) => (
          <button key={id} type="button" aria-pressed={range === id} onClick={() => setRange(id)}>
            {label}
          </button>
        ))}
        {change != null && (
          <span className="seg-note">
            Trong kỳ: <Change value={change * 100} points />
          </span>
        )}
      </div>
      {bars.length > 1 ? (
        <div className="index-detail-chart" role="img" aria-label={`${ix.name} ${bars.length} phiên`}>
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={bars} margin={{ top: 10, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid vertical={false} stroke={CHART.grid} />
              <XAxis
                dataKey="time"
                {...axisProps}
                minTickGap={40}
                tickFormatter={axisDate(spanDays(bars[0].time, bars.at(-1)!.time))}
              />
              <YAxis domain={["auto", "auto"]} width={58} {...axisProps} tickFormatter={(v) => number(Number(v))} />
              <Tooltip content={<ChartTooltip />} />
              <Area
                type="linear"
                dataKey="close"
                name={ix.name}
                stroke={ix.color}
                fill={ix.color}
                fillOpacity={0.08}
                strokeWidth={2.2}
                isAnimationActive={false}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <Skeleton rows={5} label="Đang tải lịch sử chỉ số" />
      )}
      {stats && (
        <dl className="index-detail-stats">
          <div>
            <dt>Giá trị giao dịch phiên</dt>
            <dd>{q?.value == null ? "—" : `${number(q.value / 1e9)} tỷ`}</dd>
          </div>
          <div>
            <dt>Cao nhất 52 tuần</dt>
            <dd>{number(stats.high52, 2)}</dd>
          </div>
          <div>
            <dt>Thấp nhất 52 tuần</dt>
            <dd>{number(stats.low52, 2)}</dd>
          </div>
          <div>
            <dt>Biến động năm</dt>
            <dd>{percent(stats.volatility)}</dd>
          </div>
          <div>
            <dt>Mã tăng / đứng / giảm</dt>
            <dd>
              <span className="positive">{number(q?.advances)}</span> /{" "}
              <span>{number(q?.unchanged)}</span> /{" "}
              <span className="negative">{number(q?.declines)}</span>
            </dd>
          </div>
          <div>
            <dt>Khối lượng phiên</dt>
            <dd>{q?.volume == null ? "—" : `${number(q.volume / 1e6)} triệu CP`}</dd>
          </div>
        </dl>
      )}
      {stats && (
        <section className="index-detail-tech" aria-label="Chỉ báo kỹ thuật">
          <h3>Chỉ báo kỹ thuật</h3>
          <dl>
            <div>
              <dt>Xu hướng EMA20/50</dt>
              <dd>
                {stats.trend === "up"
                  ? "Tăng: EMA20 nằm trên EMA50"
                  : stats.trend === "down"
                    ? "Giảm: EMA20 nằm dưới EMA50"
                    : "—"}
              </dd>
            </div>
            <div>
              <dt>RSI (14)</dt>
              <dd>
                {stats.rsi == null ? "—" : number(stats.rsi, 1)}
                {stats.rsi != null && (
                  <small>
                    {stats.rsi > 70 ? " · vùng quá mua" : stats.rsi < 30 ? " · vùng quá bán" : " · trung tính"}
                  </small>
                )}
              </dd>
            </div>
            <div>
              <dt>MACD</dt>
              <dd>
                {stats.macd === "positive"
                  ? "Dương: đà tăng mạnh hơn"
                  : stats.macd === "negative"
                    ? "Âm: đà giảm mạnh hơn"
                    : "—"}
              </dd>
            </div>
          </dl>
          <p className="footnote">
            Tính từ giá đóng cửa SSI của chỉ số; chỉ báo mô tả quá khứ, không phải dự báo.
          </p>
        </section>
      )}
    </div>
  );
}
