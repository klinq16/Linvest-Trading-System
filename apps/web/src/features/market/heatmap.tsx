"use client";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useApi } from "@/lib/api/client";
import { number, date } from "@/lib/format";
import { Panel, SectionTitle, State, Empty } from "@/components/ui/common";

type Tile = {
  name?: string;
  ticker?: string;
  value: number;
  performance: number | null;
  count?: number;
  comparable?: number;
  as_of?: string;
  price?: number;
  stale_price?: boolean;
  children?: Tile[];
};
type MapData = {
  state: string;
  sectors: Tile[];
  total: number;
  represented: number;
  as_of?: string;
  fetched_at?: string;
  source?: string;
  basis?: string;
  note: string;
  error_count?: number;
};
type Rect = { item: Tile; x: number; y: number; width: number; height: number };

export function partition(
  items: Tile[],
  x = 0,
  y = 0,
  width = 1000,
  height = 520,
): Rect[] {
  if (!items.length) return [];
  if (items.length === 1) return [{ item: items[0], x, y, width, height }];
  const total = items.reduce((n, t) => n + t.value, 0);
  let split = 1,
    left = items[0].value;
  while (
    split < items.length - 1 &&
    Math.abs(left + items[split].value - total / 2) < Math.abs(left - total / 2)
  ) {
    left += items[split].value;
    split++;
  }
  const ratio = left / total;
  return width >= height
    ? [
        ...partition(items.slice(0, split), x, y, width * ratio, height),
        ...partition(
          items.slice(split),
          x + width * ratio,
          y,
          width * (1 - ratio),
          height,
        ),
      ]
    : [
        ...partition(items.slice(0, split), x, y, width, height * ratio),
        ...partition(
          items.slice(split),
          x,
          y + height * ratio,
          width,
          height * (1 - ratio),
        ),
      ];
}
const performance = (value: number | null) =>
  value == null
    ? "Chưa đủ dữ liệu"
    : `${value > 0 ? "+" : ""}${number(value, 1)}%`;
function color(value: number | null) {
  if (value == null) return "#e6ebf1";
  const strength = Math.min(1, Math.abs(value) / 10);
  const end = value >= 0 ? [8, 124, 101] : [196, 66, 83];
  return `rgb(${end.map((v, i) => Math.round([243, 246, 250][i] * (1 - strength) + v * strength)).join(",")})`;
}
const cap = (value: number) => `${number(value / 1e12, 1)} nghìn tỷ`;

export default function SectorHeatmap() {
  const router = useRouter();
  const plot = useRef<HTMLDivElement>(null);
  const [period, setPeriod] = useState("1m");
  const [selected, setSelected] = useState("");
  const [tip, setTip] = useState<{ item: Tile; x: number; y: number } | null>(
    null,
  );
  const r = useApi<MapData>(`/api/v1/market/heatmap?period=${period}`, 60000);
  const sector = r.data?.sectors.find((s) => s.name === selected);
  const items = sector?.children ?? r.data?.sectors ?? [];
  const rects = partition(items);
  function activate(item: Tile) {
    setTip(null);
    if (item.ticker) router.push(`/stock/${encodeURIComponent(item.ticker)}`);
    else setSelected(item.name ?? "");
  }
  function hover(item: Tile, clientX: number, clientY: number) {
    const bounds = plot.current?.getBoundingClientRect();
    if (bounds)
      setTip({
        item,
        x: Math.max(
          8,
          Math.min(clientX - bounds.left + 12, bounds.width - 268),
        ),
        y: Math.max(
          8,
          Math.min(clientY - bounds.top + 12, bounds.height - 130),
        ),
      });
  }
  return (
    <Panel className="sector-heatmap-panel">
      <SectionTitle
        title="Bản đồ thị trường · từ ngành đến từng mã"
        sub={
          r.data?.as_of
            ? `Dữ liệu phiên ${date(r.data.as_of)} · ${r.data.source}`
            : "Khám phá phân bố và hiệu suất giá theo ngành"
        }
      />
      <div className="heatmap-controls">
        <label htmlFor="heatmap-period">
          Màu theo hiệu suất{" "}
          <select
            id="heatmap-period"
            value={period}
            onChange={(e) => {
              setPeriod(e.target.value);
              setTip(null);
            }}
          >
            <option value="1d">1 phiên</option>
            <option value="1m">1 tháng</option>
            <option value="3m">3 tháng</option>
          </select>
        </label>
        <span>
          {number(r.data?.represented)} / {number(r.data?.total)} mã · diện tích
          theo vốn hóa niêm yết ước tính
        </span>
      </div>
      <State loading={r.loading} error={r.error} />
      {r.data?.state === "pending" && (
        <Empty title="Bản đồ đang chờ dữ liệu thị trường">
          Dữ liệu sẽ hiển thị sau khi được cập nhật từ nguồn.
        </Empty>
      )}
      {r.data?.state === "ready" && (
        <>
          <div className="heatmap-breadcrumb">
            <button
              type="button"
              onClick={() => {
                setSelected("");
                setTip(null);
              }}
            >
              Toàn thị trường
            </button>
            {sector && (
              <>
                <span>/</span>
                <strong>{sector.name}</strong>
              </>
            )}
            <span>
              {sector
                ? "Bấm một mã để mở hồ sơ doanh nghiệp"
                : "Bấm một ngành để xem các mã"}
            </span>
          </div>
          <div className="heatmap-legend">
            <b>Hiệu suất giá</b>
            <span>−10% trở xuống</span>
            <i />
            <span>+10% trở lên</span>
            <span className="heatmap-missing-key">Xám: thiếu kỳ so sánh</span>
          </div>
          <div className="heatmap-layout">
            <div
              className="heatmap-plot"
              ref={plot}
              onMouseLeave={() => setTip(null)}
            >
              <svg
                viewBox="0 0 1000 520"
                role="group"
                aria-label={
                  sector
                    ? `Bản đồ cổ phiếu ngành ${sector.name}`
                    : "Bản đồ nhiệt các ngành"
                }
              >
                {rects.map(({ item, x, y, width, height }, i) => {
                  const label = item.ticker ?? item.name ?? "";
                  const visible = width > 48 && height > 28;
                  const textColor =
                    item.performance != null && Math.abs(item.performance) > 6
                      ? "#fff"
                      : "#172b42";
                  return (
                    <g
                      key={label}
                      role="button"
                      tabIndex={0}
                      aria-label={`${label}, ${performance(item.performance)}, ${cap(item.value)}. ${item.ticker ? "Mở hồ sơ" : "Xem mã trong ngành"}`}
                      onClick={() => activate(item)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          activate(item);
                        }
                      }}
                      onMouseMove={(e) => hover(item, e.clientX, e.clientY)}
                      onFocus={(e) => {
                        const bounds = e.currentTarget.getBoundingClientRect();
                        hover(
                          item,
                          bounds.x + bounds.width / 2,
                          bounds.y + bounds.height / 2,
                        );
                      }}
                      onBlur={() => setTip(null)}
                    >
                      <title>
                        {label}: {performance(item.performance)} ·{" "}
                        {cap(item.value)}
                      </title>
                      <rect
                        x={x + 1}
                        y={y + 1}
                        width={Math.max(0, width - 2)}
                        height={Math.max(0, height - 2)}
                        fill={color(item.performance)}
                        stroke="white"
                        strokeWidth="1"
                      />
                      {visible && (
                        <>
                          <clipPath id={`map-label-${i}`}>
                            <rect
                              x={x + 6}
                              y={y + 2}
                              width={Math.max(0, width - 12)}
                              height={Math.max(0, height - 4)}
                            />
                          </clipPath>
                          <text
                            x={x + width / 2}
                            y={y + height / 2 - (height > 55 ? 4 : -4)}
                            fill={textColor}
                            textAnchor="middle"
                            fontSize={item.ticker ? 16 : 14}
                            fontWeight="650"
                            clipPath={`url(#map-label-${i})`}
                          >
                            {label.length > Math.floor(width / 8)
                              ? `${label.slice(0, Math.max(3, Math.floor(width / 8) - 1))}…`
                              : label}
                          </text>
                          {height > 55 && (
                            <text
                              x={x + width / 2}
                              y={y + height / 2 + 17}
                              fill={textColor}
                              textAnchor="middle"
                              fontSize="13"
                              clipPath={`url(#map-label-${i})`}
                            >
                              {item.performance == null
                                ? "—"
                                : performance(item.performance)}
                            </text>
                          )}
                        </>
                      )}
                    </g>
                  );
                })}
              </svg>
              {tip && (
                <div
                  className="heatmap-tooltip"
                  role="status"
                  style={{ left: tip.x, top: tip.y }}
                >
                  <b>{tip.item.ticker ?? tip.item.name}</b>
                  <span>
                    {tip.item.name && tip.item.ticker ? tip.item.name : ""}
                  </span>
                  <span>
                    Hiệu suất:{" "}
                    {tip.item.stale_price
                      ? `chưa so được (phiên cuối ${date(tip.item.as_of)})`
                      : performance(tip.item.performance)}
                  </span>
                  <span>Vốn hóa niêm yết: {cap(tip.item.value)}</span>
                  <span>
                    {tip.item.count != null
                      ? `${tip.item.count} mã · ${tip.item.comparable ?? 0} mã đủ kỳ`
                      : `Giá: ${number(tip.item.price)} VND`}
                  </span>
                </div>
              )}
            </div>
            <aside className="heatmap-ranking">
              <h3>
                {sector ? `Cổ phiếu · ${sector.name}` : "Hiệu suất ngành"}
              </h3>
              <p>
                {sector
                  ? "Chọn mã để xem BCTC, giá và tin tức"
                  : "Trung vị hiệu suất giá các mã cùng kỳ"}
              </p>
              <div>
                {[...items]
                  .sort(
                    (a, b) =>
                      (b.performance ?? -Infinity) -
                        (a.performance ?? -Infinity) || b.value - a.value,
                  )
                  .map((item) => (
                    <button
                      key={item.ticker ?? item.name}
                      type="button"
                      onClick={() => activate(item)}
                    >
                      <span>
                        <b>{item.ticker ?? item.name}</b>
                        <small>
                          {item.ticker ? item.name : `${item.count} mã`} ·{" "}
                          {cap(item.value)}
                        </small>
                      </span>
                      <strong
                        className={
                          item.performance == null
                            ? "muted"
                            : item.performance >= 0
                              ? "positive"
                              : "negative"
                        }
                      >
                        {item.performance == null
                          ? "—"
                          : performance(item.performance)}
                      </strong>
                    </button>
                  ))}
              </div>
            </aside>
          </div>
          {!items.length && (
            <Empty title="Chưa đủ dữ liệu để vẽ bản đồ">
              Nguồn chưa có giá cùng phiên và số cổ phiếu niêm yết phù hợp.
            </Empty>
          )}
          <p className="footnote">
            {r.data.note} {r.data.basis} Cập nhật {date(r.data.fetched_at)}.
            Chưa có đủ dữ liệu cho {number(r.data.total - r.data.represented)}{" "}
            mã trong danh mục.
          </p>
        </>
      )}
    </Panel>
  );
}
