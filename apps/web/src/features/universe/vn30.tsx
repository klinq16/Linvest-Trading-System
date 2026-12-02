"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { ArrowDownRight, ArrowUpRight, Building2, ChevronRight, CircleHelp, Download, Scale } from "lucide-react";
import { useApi } from "@/lib/api/client";
import { date, number, percent } from "@/lib/format";
import { DISCLAIMER, LARGE_GAP_NOTE, isLargeGap, ratingLabel } from "@/lib/rating";
import {
  BUCKETS,
  SORTS,
  analysed,
  bucketOf,
  countBy,
  filterRows,
  sortRows,
  type Bucket,
  type Filters,
  type SortKey,
  type Vn30Row,
} from "@/lib/vn30";
import { Change, PagePurpose, Panel, Skeleton, State, Term } from "@/components/ui/common";
import { SlowNotice } from "@/components/ui/state-extras";
import { RatingPill } from "@/components/ui/rating-pill";
import { PriceRuler } from "@/components/ui/price-ruler";
import { Modal } from "@/components/ui/modal";
import { BUCKET_FILL, CountBars, Donut, RiskMap, ValuationMatrix } from "./vn30-charts";
import { CompareView, ConfidenceNote, StockDetail } from "./vn30-detail";

type Summary = {
  key: string;
  review: string;
  effective_from: string;
  announced?: string | null;
  verified: boolean;
  source: string;
  analysed: number;
  note: string;
  rows: Vn30Row[];
};

const MAX_COMPARE = 4;
const NO_FILTERS: Filters = { q: "", sector: "", bucket: "", confidence: "" };
const signed = (v: number | null) => (v == null ? "—" : `${v >= 0 ? "+" : "−"}${percent(Math.abs(v))}`);
const CONF = [
  { key: "CAO", label: "Cao", color: "#1f47c4" },
  { key: "TRUNG BÌNH", label: "Trung bình", color: "#8a5a00" },
  { key: "THẤP", label: "Thấp", color: "#8f3f00" },
];
const SECTOR_COLORS = ["#2f5fd0", "#4f7be0", "#10859b", "#8b46de", "#7b8797", "#c46a12", "#5b6b80", "#a3b1c2"];

const KPI_ICON: Record<Bucket, React.ReactNode> = {
  low: <ArrowDownRight size={18} aria-hidden="true" />,
  fair: <Scale size={18} aria-hidden="true" />,
  high: <ArrowUpRight size={18} aria-hidden="true" style={{ transform: "rotate(-45deg)" }} />,
  none: <CircleHelp size={18} aria-hidden="true" />,
};

const GapFlag = () => (
  <span className="gap-flag" title={LARGE_GAP_NOTE} aria-label={LARGE_GAP_NOTE}>
    *
  </span>
);

export default function VN30() {
  const r = useApi<Summary>("/api/v1/universes/VN30/summary");
  const all = useMemo(() => r.data?.rows ?? [], [r.data]);
  const [filters, setFilters] = useState<Filters>(NO_FILTERS);
  const [sort, setSort] = useState<SortKey>("gap");
  const [picked, setPicked] = useState<string[]>([]);
  const [detail, setDetail] = useState<string | null>(null);
  const [comparing, setComparing] = useState(false);
  const [matrixSel, setMatrixSel] = useState<string | null>(null);
  const [donutSel, setDonutSel] = useState<Bucket | null>(null);
  const [sectorSel, setSectorSel] = useState<string | null>(null);
  const [confSel, setConfSel] = useState<string | null>(null);

  const rows = useMemo(() => sortRows(filterRows(all, filters), sort), [all, filters, sort]);
  const buckets = useMemo(() => countBy(all, bucketOf), [all]);
  const sectors = useMemo(
    () => [...countBy(all, (x) => x.sector)].sort((a, b) => b[1] - a[1]),
    [all],
  );
  // Six largest sectors by member count; the rest fold into "Ngành khác".
  const OTHER = "__other__";
  const topSectors = sectors.slice(0, 6).map(([s]) => s);
  const otherCount = sectors.slice(6).reduce((n, [, c]) => n + c, 0);
  const inSector = (x: Vn30Row, key: string) =>
    key === OTHER ? !!x.sector && !topSectors.includes(x.sector) : x.sector === key;
  const confs = useMemo(() => countBy(all, (x) => (analysed(x) ? x.confidence : null)), [all]);
  const byTicker = (t: string | null) => all.find((x) => x.ticker === t) ?? null;
  const set = (patch: Partial<Filters>) => setFilters((f) => ({ ...f, ...patch }));
  const filtered = JSON.stringify(filters) !== JSON.stringify(NO_FILTERS);

  function togglePick(t: string) {
    setPicked((p) => (p.includes(t) ? p.filter((x) => x !== t) : p.length >= MAX_COMPARE ? p : [...p, t]));
  }

  function exportCsv() {
    const cell = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const csv = [
      ["Mã", "Doanh nghiệp", "Ngành", "Đánh giá", "Giá", "Giá hợp lý cơ sở", "Bi quan", "Lạc quan", "Chênh lệch", "Điểm cơ bản", "Độ tin cậy", "Biến động/năm", "Giảm sâu nhất 1 năm", "1 tháng", "VN-Index 1 tháng", "Thanh khoản 20 phiên"],
      ...rows.map((x) => [
        x.ticker, x.name, x.sector, analysed(x) ? ratingLabel(x.rating) : "Chưa có đánh giá",
        x.price, x.target_base, x.target_bear, x.target_bull, x.upside, x.total_score, x.confidence,
        x.volatility, x.max_drawdown, x.return_1m, x.benchmark_1m, x.liquidity,
      ]),
    ]
      .map((line) => line.map(cell).join(","))
      .join("\r\n");
    const url = URL.createObjectURL(new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "linvest-vn30.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  const d = r.data;
  const total = all.length;
  const done = all.filter(analysed).length;
  const matrixRow = byTicker(matrixSel);
  const detailRow = byTicker(detail);
  const listOf = (pred: (x: Vn30Row) => boolean) => sortRows(all.filter(pred), "gap");

  return (
    <div className="page-stack vn30-page">
      <div className="page-heading">
        <div>
          <div className="breadcrumb">Nghiên cứu / VN30</div>
          <h1>Phân tích rổ VN30</h1>
          <PagePurpose>
            Đánh giá cơ bản, định giá và rủi ro của 30 cổ phiếu lớn nhất HOSE trong một trang. Bấm thẻ, biểu đồ hoặc
            một mã để xem chi tiết; chọn tối đa 4 mã để so sánh.
          </PagePurpose>
        </div>
        <button className="button" type="button" onClick={exportCsv} disabled={!rows.length}>
          <Download size={15} aria-hidden="true" /> Tải CSV
        </button>
      </div>
      <div className="disclaimer-line" role="note">
        {DISCLAIMER} Nhãn đánh giá là bản tóm tắt có giải thích, không phải lời khuyên mua/bán.
      </div>
      <State error={r.error} />
      {r.loading && !d && (
        <Panel>
          <Skeleton rows={8} label="Đang tải rổ VN30…" />
          <SlowNotice />
        </Panel>
      )}
      {d && (
        <>
          <p className="footnote vn30-source">
            Rổ {d.review}, hiệu lực từ {d.effective_from.split("-").reverse().join("/")}
            {d.announced ? ` · theo thông báo HOSE ngày ${d.announced.split("-").reverse().join("/")}` : ""}
            {d.announced && !d.verified ? " (trích qua báo chí)" : ""} · giá đến{" "}
            {date(all.find((x) => x.prices_as_of)?.prices_as_of)}.
          </p>

          <ul className="vn30-kpis">
            <li>
              <button type="button" aria-pressed={!filters.bucket} onClick={() => set({ bucket: "" })}>
                <span className="kpi-top">
                  <Building2 size={18} aria-hidden="true" />
                  <ArrowUpRight size={15} aria-hidden="true" />
                </span>
                <span>Doanh nghiệp</span>
                <b>
                  {done}/{total}
                </b>
                <small>đã có kết quả đánh giá</small>
              </button>
            </li>
            {BUCKETS.map((b) => {
              const n = buckets.get(b.id) ?? 0;
              return (
                <li key={b.id}>
                  <button
                    type="button"
                    className={`kpi-${b.tone}`}
                    aria-pressed={filters.bucket === b.id}
                    onClick={() => set({ bucket: filters.bucket === b.id ? "" : b.id })}
                  >
                    <span className="kpi-top">
                      {KPI_ICON[b.id]}
                      <ArrowUpRight size={15} aria-hidden="true" />
                    </span>
                    <span>{b.short}</span>
                    <b>{n}</b>
                    <small>{percent(total ? n / total : 0)} số doanh nghiệp</small>
                  </button>
                </li>
              );
            })}
          </ul>

          {filters.bucket && (
            <Panel className="vn30-panel kpi-result">
              <div className="vn30-table-head">
                <h2>
                  {BUCKETS.find((b) => b.id === filters.bucket)!.label}
                  <small> · {rows.length} mã</small>
                </h2>
                <button type="button" className="text-button" onClick={() => set({ bucket: "" })}>
                  Bỏ lọc
                </button>
              </div>
              <div className="table-scroll">
                <table className="kpi-table">
                  <thead>
                    <tr>
                      <th scope="col">Mã</th>
                      <th scope="col">Ngành</th>
                      <th scope="col" className="numeric">Giá</th>
                      <th scope="col" className="numeric">Giá hợp lý</th>
                      <th scope="col" className="numeric">Chênh lệch</th>
                      <th scope="col">Độ tin cậy</th>
                      <th scope="col">
                        <span className="sr-only">Chi tiết</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((x) => (
                      <tr key={x.ticker}>
                        <th scope="row">
                          <button type="button" className="ticker-button" onClick={() => setDetail(x.ticker)}>
                            {x.ticker}
                          </button>
                        </th>
                        <td className="muted">{x.sector ?? "—"}</td>
                        <td className="numeric">{number(x.price, 0)}</td>
                        <td className="numeric">{number(x.target_base, 0)}</td>
                        <td className="numeric">
                          <b>{bucketOf(x) === "none" ? "Chưa đủ căn cứ" : signed(x.upside)}</b>
                        </td>
                        <td>{x.confidence ? x.confidence.toLowerCase() : "—"}</td>
                        <td>
                          <button type="button" className="explore-open as-button" onClick={() => setDetail(x.ticker)}>
                            Chi tiết <ChevronRight size={15} aria-hidden="true" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="footnote">Bấm một mã để xem chi tiết định giá, kịch bản và rủi ro. Danh mục đầy đủ có bộ lọc ở phần dưới.</p>
            </Panel>
          )}

          <div className="overview-row">
            <Panel className="vn30-panel">
              <h2>Ma trận cơ bản – định giá</h2>
              <ValuationMatrix rows={all} selected={matrixSel} onSelect={setMatrixSel} />
              <div className="vn30-chips" role="group" aria-label="Chọn mã trên ma trận">
                {all
                  .filter((x) => x.total_score != null && bucketOf(x) !== "none")
                  .map((x) => (
                    <button key={x.ticker} type="button" aria-pressed={matrixSel === x.ticker} onClick={() => setMatrixSel(matrixSel === x.ticker ? null : x.ticker)}>
                      {x.ticker}
                    </button>
                  ))}
              </div>
              {matrixRow ? (
                <div className="vn30-quick">
                  <div>
                    <b>{matrixRow.ticker}</b> <span className="muted">{matrixRow.sector}</span>
                  </div>
                  <RatingPill code={matrixRow.rating} small />
                  <dl>
                    <div>
                      <dt>Điểm cơ bản</dt>
                      <dd>{number(matrixRow.total_score, 0)}/100</dd>
                    </div>
                    <div>
                      <dt>Chênh lệch</dt>
                      <dd>{signed(matrixRow.upside)}</dd>
                    </div>
                    <div>
                      <dt>Độ tin cậy</dt>
                      <dd>{matrixRow.confidence?.toLowerCase()}</dd>
                    </div>
                  </dl>
                  <button type="button" className="button" onClick={() => setDetail(matrixRow.ticker)}>
                    Xem chi tiết {matrixRow.ticker}
                  </button>
                </div>
              ) : (
                <p className="footnote">Bấm một chấm hoặc một mã để xem nhanh.</p>
              )}
              <details className="fold">
                <summary>Cách đọc bốn vùng của biểu đồ</summary>
                <ul className="vn30-quads">
                  <li><b>Điểm cao · giá dưới hợp lý:</b> nền tảng tốt và giá thấp hơn giá hợp lý ước tính; vẫn cần đọc giả định định giá.</li>
                  <li><b>Điểm thấp · giá dưới hợp lý:</b> giá thấp có thể vì doanh nghiệp đang yếu; xem lý do trước khi kết luận.</li>
                  <li><b>Điểm cao · giá trên hợp lý:</b> doanh nghiệp tốt nhưng giá đã phản ánh nhiều kỳ vọng.</li>
                  <li><b>Điểm thấp · giá trên hợp lý:</b> cả nền tảng lẫn định giá đều kém thuận lợi.</li>
                </ul>
              </details>
            </Panel>

            <Panel className="vn30-panel">
              <h2>Phân bố định giá</h2>
              <div className="breadth-body">
                <Donut
                  total={total}
                  caption="doanh nghiệp"
                  segments={BUCKETS.map((b) => ({ key: b.id, label: b.label, value: buckets.get(b.id) ?? 0, color: BUCKET_FILL[b.id] }))}
                />
                <ul className="vn30-legend">
                  {BUCKETS.map((b) => (
                    <li key={b.id}>
                      <button type="button" aria-pressed={donutSel === b.id} onClick={() => setDonutSel(donutSel === b.id ? null : b.id)}>
                        <i style={{ background: BUCKET_FILL[b.id] }} aria-hidden="true" />
                        <span>{b.short}</span>
                        <b>{buckets.get(b.id) ?? 0}</b>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
              {donutSel ? (
                <MemberList title={BUCKETS.find((b) => b.id === donutSel)!.label} rows={listOf((x) => bucketOf(x) === donutSel)} onOpen={setDetail} value={(x) => (donutSel === "none" ? x.confidence?.toLowerCase() ?? "chưa có" : signed(x.upside))} />
              ) : (
                <p className="footnote">Bấm một nhóm để xem các mã thuộc nhóm đó.</p>
              )}
            </Panel>
          </div>

          <Panel className="vn30-panel">
            <div className="vn30-table-head">
              <h2>Danh mục phân tích VN30</h2>
              <span className="muted">{d.analysed}/{all.length} mã có bản đánh giá</span>
            </div>
            <div className="vn30-filters">
              <label className="vn30-search">
                <span className="sr-only">Tìm mã</span>
                <input type="search" placeholder="Tìm mã hoặc tên doanh nghiệp…" value={filters.q} onChange={(e) => set({ q: e.target.value })} />
              </label>
              <label>
                <span>Ngành</span>
                <select value={filters.sector} onChange={(e) => set({ sector: e.target.value })}>
                  <option value="">Tất cả</option>
                  {sectors.map(([s]) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                <span>Định giá</span>
                <select value={filters.bucket} onChange={(e) => set({ bucket: e.target.value as Bucket | "" })}>
                  <option value="">Tất cả</option>
                  {BUCKETS.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.label}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                <span>Độ tin cậy</span>
                <select value={filters.confidence} onChange={(e) => set({ confidence: e.target.value })}>
                  <option value="">Tất cả</option>
                  {CONF.map((c) => (
                    <option key={c.key} value={c.key}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                <span>Sắp xếp</span>
                <select value={sort} onChange={(e) => setSort(e.target.value as SortKey)}>
                  {SORTS.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <p className="footnote" role="status">
              {rows.length} mã phù hợp
              {filtered && (
                <>
                  {" · "}
                  <button type="button" className="text-button" onClick={() => setFilters(NO_FILTERS)}>
                    Bỏ lọc
                  </button>
                </>
              )}
            </p>
            <div className="vn30-wrap">
              <table className="vn30-table">
                <thead>
                  <tr>
                    <th scope="col" className="col-pick">
                      <span className="sr-only">Chọn để so sánh</span>
                    </th>
                    <th scope="col">Mã</th>
                    <th scope="col">Đánh giá</th>
                    <th scope="col" className="numeric">Giá</th>
                    <th scope="col" className="numeric">Giá hợp lý</th>
                    <th scope="col" className="numeric">
                      <Term k="upside">Chênh lệch</Term> · vị trí giá
                    </th>
                    <th scope="col" className="numeric">Điểm</th>
                    <th scope="col" className="numeric col-secondary">
                      <Term k="volatility">Biến động/năm</Term>
                    </th>
                    <th scope="col" className="col-toggle-on">
                      <span className="sr-only">Chi tiết</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((x) => {
                    const low = bucketOf(x) === "none";
                    const on = picked.includes(x.ticker);
                    return (
                      <tr key={x.ticker} className={on ? "is-open" : ""}>
                        <td className="col-pick">
                          <input
                            type="checkbox"
                            checked={on}
                            disabled={!on && picked.length >= MAX_COMPARE}
                            onChange={() => togglePick(x.ticker)}
                            aria-label={`Chọn ${x.ticker} để so sánh`}
                          />
                        </td>
                        <th scope="row">
                          <button type="button" className="ticker-button" onClick={() => setDetail(x.ticker)}>
                            {x.ticker}
                          </button>
                          <div className="vn30-sub">{x.sector ?? "—"}</div>
                        </th>
                        <td>
                          {analysed(x) ? <RatingPill code={x.rating} small /> : <span className="muted">Chưa có đánh giá</span>}
                          <div className="vn30-sub">tin cậy {x.confidence ? x.confidence.toLowerCase() : "—"}</div>
                        </td>
                        <td className="numeric">{number(x.price, 0)}</td>
                        <td className="numeric">{number(x.target_base, 0)}</td>
                        <td className="numeric">
                          {low ? (
                            <span className="muted">Chưa đủ căn cứ</span>
                          ) : (
                            <div className="gap-cell">
                              <span className="gap-value">
                                {signed(x.upside)}
                                {isLargeGap(x.upside) && <GapFlag />}
                              </span>
                              <PriceRuler price={x.price} bear={x.target_bear} base={x.target_base} bull={x.target_bull} width={120} />
                            </div>
                          )}
                        </td>
                        <td className="numeric">
                          <span className="score-cell">
                            <span className="score-bar" aria-hidden="true">
                              <span style={{ width: `${x.total_score ?? 0}%` }} />
                            </span>
                            {x.total_score == null ? "—" : number(x.total_score, 0)}
                          </span>
                        </td>
                        <td className="numeric col-secondary">{percent(x.volatility)}</td>
                        <td className="col-toggle-on">
                          <button type="button" className="row-toggle" onClick={() => setDetail(x.ticker)} aria-label={`Xem chi tiết ${x.ticker}`}>
                            <ChevronRight size={16} aria-hidden="true" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <ul className="vn30-cards">
              {rows.map((x) => {
                const low = bucketOf(x) === "none";
                return (
                  <li key={x.ticker}>
                    <div className="vn30-card-item">
                      <div className="vn30-card-head">
                        <button type="button" className="ticker-button" onClick={() => setDetail(x.ticker)}>
                          {x.ticker}
                        </button>
                        {analysed(x) ? <RatingPill code={x.rating} small /> : <span className="muted">Chưa có đánh giá</span>}
                      </div>
                      <div className="vn30-name">{x.name} · {x.sector ?? "—"}</div>
                      <div className="vn30-card-price">
                        <span>
                          {number(x.price, 0)} <span className="muted">/ hợp lý {number(x.target_base, 0)}</span>
                        </span>
                        <strong className="gap-value">{low ? <span className="muted">Chưa đủ căn cứ</span> : signed(x.upside)}</strong>
                      </div>
                      {!low && <PriceRuler price={x.price} bear={x.target_bear} base={x.target_base} bull={x.target_bull} width={300} />}
                      <label className="vn30-card-pick">
                        <input type="checkbox" checked={picked.includes(x.ticker)} disabled={!picked.includes(x.ticker) && picked.length >= MAX_COMPARE} onChange={() => togglePick(x.ticker)} />
                        So sánh
                      </label>
                    </div>
                  </li>
                );
              })}
            </ul>
            <div className="vn30-compare-bar">
              <span>
                Đã chọn {picked.length}/{MAX_COMPARE} cổ phiếu{picked.length ? `: ${picked.join(", ")}` : ""}
              </span>
              <span>
                {picked.length > 0 && (
                  <button type="button" className="text-button" onClick={() => setPicked([])}>
                    Bỏ chọn
                  </button>
                )}
                <button type="button" className="start-cta" disabled={picked.length < 2} onClick={() => setComparing(true)}>
                  So sánh ({picked.length})
                </button>
              </span>
            </div>
            <div className="vn30-legend-line">
              <PriceRuler price={100} bear={92} base={120} bull={140} width={110} />
              <span>
                Thước giá: dải nhạt = bi quan → lạc quan, vạch xanh = giá hợp lý cơ sở, chấm đen = giá hiện tại. Màu nhãn chỉ
                nói vị trí giá so với giá hợp lý; tăng/giảm giá dùng ▲▼.
              </span>
            </div>
            {rows.some((x) => bucketOf(x) !== "none" && isLargeGap(x.upside)) && <p className="footnote">* {LARGE_GAP_NOTE}</p>}
          </Panel>

          <div className="overview-row even">
            <Panel className="vn30-panel">
              <h2>Cơ cấu ngành VN30</h2>
              <CountBars
                total={total}
                selected={sectorSel}
                onSelect={setSectorSel}
                items={[
                  ...sectors.slice(0, 6).map(([s, n], i) => ({ key: s, label: s, count: n, color: SECTOR_COLORS[i] })),
                  ...(otherCount ? [{ key: OTHER, label: `Ngành khác (${sectors.length - 6} ngành)`, count: otherCount, color: "#a3b1c2" }] : []),
                ]}
              />
              {sectorSel ? (
                <MemberList title={sectorSel === OTHER ? "Ngành khác" : sectorSel} rows={listOf((x) => inSector(x, sectorSel))} onOpen={setDetail} value={(x) => (x.total_score == null ? "—" : `Điểm ${number(x.total_score, 0)}`)} />
              ) : (
                <p className="footnote">Theo số mã trong rổ (ngành cấp 2). Bấm một ngành để xem các mã.</p>
              )}
            </Panel>
            <Panel className="vn30-panel">
              <h2>Độ tin cậy định giá</h2>
              <CountBars
                total={done}
                selected={confSel}
                onSelect={setConfSel}
                items={CONF.map((c) => ({ key: c.key, label: c.label, count: confs.get(c.key) ?? 0, color: c.color }))}
              />
              {confSel ? (
                <ConfidenceList rows={listOf((x) => analysed(x) && x.confidence === confSel)} onOpen={setDetail} />
              ) : (
                <p className="footnote">
                  Cao: từ 3 phương pháp hợp lệ, chênh lệch không quá 40%. Trung bình: 2 phương pháp hoặc chênh lệch trên 40%.
                  Thấp: 1 phương pháp, kết quả lệch xa nhau hoặc chênh lệch bất thường. Bấm một mức để xem lý do từng mã.
                </p>
              )}
            </Panel>
          </div>

          <Panel className="vn30-panel">
            <h2>Bản đồ rủi ro VN30</h2>
            <p className="footnote">So sánh mức dao động giá (biến động năm) với mức giảm sâu nhất trong 1 năm. Bấm một chấm để xem chi tiết.</p>
            <RiskMap rows={all} onSelect={setDetail} />
          </Panel>

          <p className="footnote">
            {d.note} Xem <Link href="/cach-tinh">cách tính</Link>.
          </p>
        </>
      )}
      <Modal open={!!detailRow} onClose={() => setDetail(null)} title={detailRow ? `${detailRow.ticker} · chi tiết` : "Chi tiết"}>
        {detailRow && <StockDetail row={detailRow} />}
      </Modal>
      <Modal open={comparing} onClose={() => setComparing(false)} title="So sánh doanh nghiệp">
        <CompareView rows={picked.map((t) => all.find((x) => x.ticker === t)!).filter(Boolean)} />
      </Modal>
    </div>
  );
}

function MemberList({
  title,
  rows,
  onOpen,
  value,
}: {
  title: string;
  rows: Vn30Row[];
  onOpen: (t: string) => void;
  value: (x: Vn30Row) => React.ReactNode;
}) {
  return (
    <div className="vn30-members">
      <h3>{title}</h3>
      {rows.length ? (
        <ul>
          {rows.map((x) => (
            <li key={x.ticker}>
              <button type="button" onClick={() => onOpen(x.ticker)}>
                <b>{x.ticker}</b>
                <span className="muted">{x.sector}</span>
                <span>{value(x)}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="empty-note">Không có mã nào trong nhóm này.</p>
      )}
    </div>
  );
}

function ConfidenceList({ rows, onOpen }: { rows: Vn30Row[]; onOpen: (t: string) => void }) {
  const [open, setOpen] = useState<string | null>(null);
  return (
    <div className="vn30-members">
      <ul>
        {rows.map((x) => (
          <li key={x.ticker}>
            <button type="button" aria-expanded={open === x.ticker} onClick={() => setOpen(open === x.ticker ? null : x.ticker)}>
              <b>{x.ticker}</b>
              <span className="muted">{x.sector}</span>
              <span>Vì sao? ▾</span>
            </button>
            {open === x.ticker && (
              <div className="vn30-member-note">
                <ConfidenceNote row={x} />
                <button type="button" className="text-button" onClick={() => onOpen(x.ticker)}>
                  Xem chi tiết {x.ticker}
                </button>
              </div>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
