"use client";
import { useEffect, useRef, useState } from "react";
import {
  CandlestickSeries,
  LineSeries,
  createChart,
  createSeriesMarkers,
  type SeriesMarker,
  type Time,
} from "lightweight-charts";
import { CHART } from "@/lib/chart-theme";
import { date, number } from "@/lib/format";

export type Bar = [string, number, number, number, number, number | null, number | null];
export type Trade = {
  entry_time: string;
  entry_price: number;
  time: string;
  exit_price: number;
  return: number;
  sessions: number;
  reason: string | null;
  shares: number;
};

/** Daily candles with EMA29/EMA50 and the simulated buys (▲ below the bar)
 *  and sells (▼ above). Orders fill at the next session's open. */
export default function TradeChart({
  bars,
  trades,
  open,
}: {
  bars: Bar[];
  trades: Trade[];
  open?: { entry_session: string | null } | null;
}) {
  const host = useRef<HTMLDivElement>(null);
  const [readout, setReadout] = useState("");
  useEffect(() => {
    if (!host.current || !bars.length) return;
    const chart = createChart(host.current, {
      autoSize: true,
      height: 380,
      layout: { textColor: CHART.tick, background: { color: "#ffffff" }, attributionLogo: true },
      grid: { vertLines: { color: "#eef2f7" }, horzLines: { color: "#eef2f7" } },
      rightPriceScale: { scaleMargins: { top: 0.08, bottom: 0.08 } },
      timeScale: { borderColor: "#dfe6ef", rightOffset: 3 },
      localization: { locale: "vi-VN", priceFormatter: (v: number) => number(v, 0) },
      handleScroll: { vertTouchDrag: false },
    });
    const candles = chart.addSeries(CandlestickSeries, {
      upColor: CHART.candleUp,
      downColor: CHART.candleDown,
      wickUpColor: CHART.candleUp,
      wickDownColor: CHART.candleDown,
      borderVisible: false,
    });
    candles.setData(bars.map((b) => ({ time: b[0] as Time, open: b[1], high: b[2], low: b[3], close: b[4] })));
    const line = (index: 5 | 6, color: string, title: string) => {
      const s = chart.addSeries(LineSeries, {
        color,
        lineWidth: 2,
        title,
        priceLineVisible: false,
        lastValueVisible: false,
        crosshairMarkerVisible: false,
      });
      s.setData(bars.filter((b) => b[index] != null).map((b) => ({ time: b[0] as Time, value: b[index] as number })));
      return s;
    };
    line(5, CHART.stock, "EMA29");
    line(6, CHART.hold, "EMA50");
    const days = new Set(bars.map((b) => b[0]));
    const markers: SeriesMarker<Time>[] = [];
    for (const t of trades) {
      if (days.has(t.entry_time))
        markers.push({ time: t.entry_time as Time, position: "belowBar", color: CHART.up, shape: "arrowUp", text: "Mua" });
      if (days.has(t.time))
        markers.push({ time: t.time as Time, position: "aboveBar", color: CHART.down, shape: "arrowDown", text: "Bán" });
    }
    if (open?.entry_session && days.has(open.entry_session))
      markers.push({ time: open.entry_session as Time, position: "belowBar", color: CHART.up, shape: "arrowUp", text: "Mua (đang giữ)" });
    markers.sort((a, b) => String(a.time).localeCompare(String(b.time)));
    createSeriesMarkers(candles, markers);
    chart.timeScale().fitContent();
    chart.subscribeCrosshairMove((e) => {
      const p = e.seriesData.get(candles);
      if (!p || !("open" in p)) return setReadout("");
      setReadout(
        `${date(String(e.time))} · Mở ${number(p.open, 0)} · Cao ${number(p.high, 0)} · Thấp ${number(p.low, 0)} · Đóng ${number(p.close, 0)}`,
      );
    });
    return () => chart.remove();
  }, [bars, trades, open]);
  return (
    <figure className="trade-chart">
      <div ref={host} className="trade-chart-host" role="img" aria-label={`Biểu đồ nến ${bars.length} phiên với ${trades.length} giao dịch mô phỏng`} />
      <figcaption>
        <span className="legend-line" style={{ background: CHART.stock }} aria-hidden="true" /> EMA29
        <span className="legend-line" style={{ background: CHART.hold }} aria-hidden="true" /> EMA50
        <span className="legend-mark up" aria-hidden="true">▲</span> Mua mô phỏng
        <span className="legend-mark down" aria-hidden="true">▼</span> Bán mô phỏng
        <span className="trade-readout" aria-live="off">{readout}</span>
      </figcaption>
    </figure>
  );
}
