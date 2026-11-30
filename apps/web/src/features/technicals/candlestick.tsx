"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  CandlestickSeries,
  HistogramSeries,
  LineSeries,
  createChart,
  type IChartApi,
  type ISeriesApi,
  type Time,
} from "lightweight-charts";
import { date, number } from "@/lib/format";
import {
  averageId,
  movingAverage,
  validCandle,
  type Average,
  type DailyBar,
} from "./chart-data";

const colors = [
  "#e29316",
  "#8056dc",
  "#168cc1",
  "#dd5986",
  "#3d9566",
  "#b27c48",
  "#5368d9",
  "#a04f94",
];
const presets: Average[] = [20, 29, 50, 100, 200].map((period) => ({
  kind: "EMA",
  period,
}));
presets.push(
  ...[20, 50, 200].map((period) => ({ kind: "SMA" as const, period })),
);

export default function Candlestick({
  bars,
  ticker,
}: {
  bars: DailyBar[];
  ticker: string;
}) {
  const host = useRef<HTMLDivElement>(null);
  const chart = useRef<IChartApi | null>(null);
  const overlays = useRef<ISeriesApi<"Line">[]>([]);
  const [selected, setSelected] = useState<Average[]>([
    { kind: "EMA", period: 29 },
    { kind: "EMA", period: 50 },
  ]);
  const [kind, setKind] = useState<"EMA" | "SMA">("EMA");
  const [period, setPeriod] = useState("29");
  const [range, setRange] = useState(90);
  const [readout, setReadout] = useState(
    "Di chuyển chuột hoặc chạm để xem OHLC và các đường chỉ báo.",
  );
  const menu = useRef<HTMLDetailsElement>(null);
  const candles = useMemo(() => bars.filter(validCandle), [bars]);
  const lines = useMemo(
    () =>
      selected.map((line, i) => ({
        ...line,
        color: colors[i % colors.length],
        points: movingAverage(bars, line),
      })),
    [bars, selected],
  );
  const choices = [
    ...presets,
    ...selected.filter(
      (line) => !presets.some((p) => averageId(p) === averageId(line)),
    ),
  ];
  const toggle = (line: Average) =>
    setSelected((current) =>
      current.some((p) => averageId(p) === averageId(line))
        ? current.filter((p) => averageId(p) !== averageId(line))
        : [...current, line],
    );

  useEffect(() => {
    if (!host.current || !candles.length) return;
    const instance = createChart(host.current, {
      autoSize: true,
      height: 480,
      layout: {
        textColor: "#63758c",
        background: { color: "#ffffff" },
        attributionLogo: true,
      },
      grid: {
        vertLines: { color: "#f1f4f8" },
        horzLines: { color: "#edf1f6" },
      },
      rightPriceScale: { scaleMargins: { top: 0.08, bottom: 0.24 } },
      timeScale: { borderColor: "#dfe6ef", rightOffset: 3 },
      localization: {
        locale: "vi-VN",
        priceFormatter: (value: number) => number(value, 2),
      },
      handleScroll: { vertTouchDrag: false },
    });
    chart.current = instance;
    const series = instance.addSeries(CandlestickSeries, {
      upColor: "#169b70",
      downColor: "#df525e",
      wickUpColor: "#169b70",
      wickDownColor: "#df525e",
      borderVisible: false,
    });
    series.setData(
      candles.map((b) => ({
        time: b.time,
        open: b.open!,
        high: b.high!,
        low: b.low!,
        close: b.close,
      })),
    );
    const volume = instance.addSeries(HistogramSeries, {
      priceScaleId: "volume",
      priceFormat: { type: "volume" },
      lastValueVisible: false,
      priceLineVisible: false,
    });
    volume
      .priceScale()
      .applyOptions({ scaleMargins: { top: 0.83, bottom: 0 }, visible: false });
    volume.setData(
      candles
        .filter(
          (b) =>
            b.volume !== null && Number.isFinite(b.volume) && b.volume >= 0,
        )
        .map((b) => ({
          time: b.time,
          value: b.volume!,
          color: b.close >= b.open! ? "#169b7055" : "#df525e55",
        })),
    );
    instance.subscribeCrosshairMove((event) => {
      const point = event.seriesData.get(series);
      if (!point || !("open" in point)) return;
      const v = event.seriesData.get(volume);
      const values = Array.from(event.seriesData.entries())
        .filter(([s, p]) => s !== volume && "value" in p)
        .map(
          ([s, p]) =>
            `${s.options().title}: ${"value" in p ? number(p.value, 2) : "—"}`,
        );
      setReadout(
        `${date(String(event.time))} · O ${number(point.open, 2)} · H ${number(point.high, 2)} · L ${number(point.low, 2)} · C ${number(point.close, 2)} · KL ${v && "value" in v ? number(v.value) : "—"}${values.length ? " · " + values.join(" · ") : ""}`,
      );
    });
    return () => {
      instance.remove();
      chart.current = null;
      overlays.current = [];
    };
  }, [candles]);

  useEffect(() => {
    if (!chart.current) return;
    overlays.current.forEach((s) => chart.current!.removeSeries(s));
    overlays.current = lines.map((line) => {
      const series = chart.current!.addSeries(LineSeries, {
        color: line.color,
        lineWidth: 2,
        title: averageId(line),
        priceLineVisible: false,
        lastValueVisible: false,
      });
      series.setData(line.points);
      return series;
    });
  }, [lines, candles]);

  useEffect(() => {
    if (!chart.current || !candles.length) return;
    if (!range) chart.current.timeScale().fitContent();
    else {
      const last = new Date(candles[candles.length - 1].time + "T00:00:00Z");
      last.setUTCDate(last.getUTCDate() - range);
      chart.current
        .timeScale()
        .setVisibleRange({
          from: last.toISOString().slice(0, 10) as Time,
          to: candles[candles.length - 1].time as Time,
        });
    }
  }, [range, candles]);

  useEffect(() => {
    const close = (event: Event) => {
      if (menu.current && !menu.current.contains(event.target as Node))
        menu.current.open = false;
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape" && menu.current) menu.current.open = false;
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", escape);
    };
  }, []);

  return (
    <>
      <div className="candle-toolbar">
        <div className="candle-ranges" aria-label="Khoảng thời gian biểu đồ">
          {[
            [30, "1T"],
            [90, "3T"],
            [180, "6T"],
            [365, "1N"],
            [0, "Tất cả"],
          ].map(([value, label]) => (
            <button
              key={value}
              type="button"
              aria-pressed={range === value}
              onClick={() => setRange(Number(value))}
            >
              {label}
            </button>
          ))}
        </div>
        <details className="candle-selector" ref={menu}>
          <summary>Đường chỉ báo ({selected.length})</summary>
          <div className="candle-options">
            <strong>Đường trung bình</strong>
            {choices.map((line) => (
              <label key={averageId(line)}>
                <input
                  type="checkbox"
                  checked={selected.some(
                    (s) => averageId(s) === averageId(line),
                  )}
                  onChange={() => toggle(line)}
                />
                {averageId(line)}
              </label>
            ))}
            <form
              onSubmit={(event) => {
                event.preventDefault();
                const n = Number(period);
                if (!Number.isInteger(n) || n < 2 || n > 250) return;
                setSelected((current) =>
                  current.some((p) => p.kind === kind && p.period === n)
                    ? current
                    : [...current, { kind, period: n }],
                );
              }}
            >
              <label>
                Loại đường
                <select
                  aria-label="Loại đường"
                  value={kind}
                  onChange={(e) => setKind(e.target.value as "EMA" | "SMA")}
                >
                  <option>EMA</option>
                  <option>SMA</option>
                </select>
              </label>
              <label>
                Số phiên
                <input
                  aria-label="Số phiên"
                  type="number"
                  min="2"
                  max="250"
                  required
                  step="1"
                  value={period}
                  onChange={(e) => setPeriod(e.target.value)}
                />
              </label>
              <button type="submit">Thêm đường</button>
            </form>
            <button type="button" onClick={() => setSelected([])}>
              Ẩn tất cả
            </button>
          </div>
        </details>
      </div>
      <div className="candle-legend">
        {lines.map((line) => (
          <button
            type="button"
            key={averageId(line)}
            onClick={() => toggle(line)}
            style={{ color: line.color }}
            title="Bấm để ẩn đường"
          >
            ● {averageId(line)}{" "}
            {line.points.length
              ? number(line.points[line.points.length - 1].value, 2)
              : "Chưa đủ phiên"}{" "}
            ×
          </button>
        ))}
      </div>
      <p className="candle-readout">{readout}</p>
      {candles.length ? (
        <div
          ref={host}
          className="candle-chart"
          role="img"
          aria-label={`Biểu đồ nến ngày ${ticker}, kéo để di chuyển, cuộn để thu phóng`}
        />
      ) : (
        <p>Chưa có dữ liệu OHLC hợp lệ để vẽ nến.</p>
      )}
      <p className="footnote">
        Giá: VND · Khối lượng: cổ phiếu · Kéo để di chuyển, cuộn hoặc chụm hai
        ngón để thu phóng.{" "}
        {bars.length - candles.length > 0
          ? `${bars.length - candles.length} phiên thiếu OHLC hợp lệ, không vẽ nến.`
          : ""}{" "}
        EMA khởi tạo bằng SMA; đường chỉ xuất hiện sau đủ số phiên.{" "}
        <a href="https://www.tradingview.com/" target="_blank" rel="noreferrer">
          TradingView Lightweight Charts™ · Copyright (с) 2025 TradingView, Inc.
        </a>
      </p>
    </>
  );
}
