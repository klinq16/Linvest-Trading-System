"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  CandlestickSeries,
  HistogramSeries,
  LineSeries,
  LineStyle,
  createChart,
  type IChartApi,
  type ISeriesApi,
  type Time,
} from "lightweight-charts";
import { date, number } from "@/lib/format";
import { Term } from "@/components/ui/common";
import {
  averageId,
  bollinger,
  macd,
  movingAverage,
  readIndicators,
  rsi,
  validCandle,
  type Average,
  type DailyBar,
} from "./chart-data";

// Main pane height and extra height per indicator pane (pixels).
const MAIN_HEIGHT = 420;
const PANE_HEIGHT = { rsi: 130, macd: 150 };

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
  // RSI and MACD panes are on by default; Bollinger bands are opt-in.
  const [show, setShow] = useState({ rsi: true, macd: true, bands: false });
  const rsiPoints = useMemo(() => rsi(bars), [bars]);
  const macdData = useMemo(() => macd(bars), [bars]);
  const bands = useMemo(() => bollinger(bars), [bars]);
  const reading = useMemo(
    () => readIndicators(rsiPoints, macdData),
    [rsiPoints, macdData],
  );
  const chartHeight =
    MAIN_HEIGHT +
    (show.rsi ? PANE_HEIGHT.rsi : 0) +
    (show.macd ? PANE_HEIGHT.macd : 0);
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
      height: chartHeight,
      layout: {
        textColor: "#5f6f84",
        background: { color: "#ffffff" },
        attributionLogo: true,
      },
      grid: {
        vertLines: { color: "#eef2f7" },
        horzLines: { color: "#eef2f7" },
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
    const thin = {
      lineWidth: 1 as const,
      priceLineVisible: false,
      lastValueVisible: false,
    };
    if (show.bands) {
      (
        [
          ["BB trên", bands.upper, "#9aa9bd"],
          ["BB giữa", bands.middle, "#c3cdd9"],
          ["BB dưới", bands.lower, "#9aa9bd"],
        ] as const
      ).forEach(([title, points, color]) => {
        const line = instance.addSeries(LineSeries, {
          ...thin,
          color,
          title,
          lineStyle: LineStyle.Dashed,
        });
        line.setData(points);
      });
    }
    let pane = 1;
    if (show.rsi) {
      const line = instance.addSeries(
        LineSeries,
        { color: "#8056dc", lineWidth: 2, title: "RSI14", priceLineVisible: false },
        pane,
      );
      line.setData(rsiPoints);
      // Axis label already shows 70/30; a title would print it twice.
      line.createPriceLine({ price: 70, color: "#df525e", lineStyle: LineStyle.Dashed, lineWidth: 1, axisLabelVisible: true, title: "" });
      line.createPriceLine({ price: 30, color: "#169b70", lineStyle: LineStyle.Dashed, lineWidth: 1, axisLabelVisible: true, title: "" });
      pane += 1;
    }
    if (show.macd) {
      const hist = instance.addSeries(
        HistogramSeries,
        { title: "Histogram", priceLineVisible: false, lastValueVisible: false },
        pane,
      );
      hist.setData(
        macdData.histogram.map((p) => ({
          ...p,
          color: p.value >= 0 ? "#169b7088" : "#df525e88",
        })),
      );
      const line = instance.addSeries(
        LineSeries,
        { color: "#315be8", lineWidth: 2, title: "MACD", priceLineVisible: false },
        pane,
      );
      line.setData(macdData.macd);
      const signal = instance.addSeries(
        LineSeries,
        { color: "#e29316", lineWidth: 1, title: "Tín hiệu", priceLineVisible: false },
        pane,
      );
      signal.setData(macdData.signal);
    }
    // Size panes only after all exist: adding a pane re-splits the height,
    // which squeezed RSI to a sliver when it was sized before MACD was added.
    // Repeat on the next frame because autoSize measures the host async.
    // Stretch factors are proportional, so all panes keep their share; calling
    // setHeight per pane let the last call steal height from the RSI pane.
    const sizePanes = () => {
      const panes = instance.panes();
      panes[0]?.setStretchFactor(MAIN_HEIGHT);
      let i = 1;
      if (show.rsi) panes[i++]?.setStretchFactor(PANE_HEIGHT.rsi);
      if (show.macd) panes[i]?.setStretchFactor(PANE_HEIGHT.macd);
    };
    sizePanes();
    const frame = requestAnimationFrame(sizePanes);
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
      cancelAnimationFrame(frame);
      instance.remove();
      chart.current = null;
      overlays.current = [];
    };
  }, [candles, show]);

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
  }, [lines, candles, show]);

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
  }, [range, candles, show]);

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
          <summary>
            Đường chỉ báo (
            {selected.length + Object.values(show).filter(Boolean).length})
          </summary>
          <div className="candle-options">
            <strong>Chỉ báo dưới biểu đồ</strong>
            {(
              [
                ["rsi", "RSI14 (sức mạnh tương đối)"],
                ["macd", "MACD (12, 26, 9)"],
                ["bands", "Dải Bollinger (20, ±2)"],
              ] as const
            ).map(([key, label]) => (
              <label key={key}>
                <input
                  type="checkbox"
                  checked={show[key]}
                  onChange={() => setShow((s) => ({ ...s, [key]: !s[key] }))}
                />
                {label}
              </label>
            ))}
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
          style={{ height: chartHeight }}
          role="img"
          aria-label={`Biểu đồ nến ngày ${ticker}, kéo để di chuyển, cuộn để thu phóng`}
        />
      ) : (
        <p className="empty-note">Chưa có dữ liệu giá mở–cao–thấp–đóng hợp lệ để vẽ nến. Mã có thể mới niêm yết, tạm ngừng giao dịch hoặc chưa được đồng bộ từ SSI.</p>
      )}
      {!!reading.length && (
        <ul className="indicator-reading">
          {reading.map((text) => (
            <li key={text}>{text}</li>
          ))}
        </ul>
      )}
      <details className="indicator-guide">
        <summary>Cách đọc nhanh các chỉ báo</summary>
        <dl>
          <dt>
            <Term k="rsi" />
          </dt>
          <dd>
            Từ 0 đến 100. Trên 70 là giá đã tăng nhanh (&ldquo;quá mua&rdquo;),
            dưới 30 là đã giảm nhanh (&ldquo;quá bán&rdquo;). Cổ phiếu có thể ở
            vùng này rất lâu; đây không phải tín hiệu mua/bán chắc chắn.
          </dd>
          <dt>
            <Term k="macd" />
          </dt>
          <dd>
            Đường MACD (xanh) cắt lên đường tín hiệu (cam) cho thấy đà tăng mạnh
            lên; cắt xuống là đà giảm mạnh lên. Cột histogram là khoảng cách
            giữa hai đường. Chỉ báo này đi sau giá.
          </dd>
          <dt>Dải Bollinger</dt>
          <dd>
            Hai đường cách trung bình 20 phiên ±2 độ lệch chuẩn. Dải hẹp là giá
            đang ít biến động; giá chạm dải trên/dưới cho thấy biến động mạnh
            so với gần đây, không phải mức đảo chiều chắc chắn.
          </dd>
        </dl>
        <p className="footnote">
          Trang Backtest cho thấy một bộ quy tắc dùng EMA, MACD, RSI chưa thắng
          mua-và-giữ sau phí và thuế trong giai đoạn kiểm tra.
        </p>
      </details>
      <p className="footnote">
        Giá: VND · Khối lượng: cổ phiếu · Kéo để di chuyển, cuộn hoặc chụm hai
        ngón để thu phóng.{" "}
        {bars.length - candles.length > 0
          ? `${bars.length - candles.length} phiên thiếu OHLC hợp lệ, không vẽ nến.`
          : ""}{" "}
        EMA khởi tạo bằng SMA; RSI14 và ATR theo Wilder; MACD (12, 26, 9);
        Bollinger 20 phiên ±2 độ lệch chuẩn. Đường chỉ xuất hiện sau đủ số
        phiên.{" "}
        <a href="https://www.tradingview.com/" target="_blank" rel="noreferrer">
          TradingView Lightweight Charts™ · Copyright (с) 2025 TradingView, Inc.
        </a>
      </p>
    </>
  );
}
