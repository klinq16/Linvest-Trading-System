"use client";
import Link from "next/link";
import { Fragment, useMemo, useState } from "react";
import { Download } from "lucide-react";
import { useApi } from "@/lib/api/client";
import { date, number, percent } from "@/lib/format";
import {
  DISCLAIMER,
  LARGE_GAP_NOTE,
  isLargeGap,
  ratingCounts,
  ratingLabel,
  ratingTone,
} from "@/lib/rating";
import { Change, PagePurpose, Panel, Skeleton, State, Term } from "@/components/ui/common";
import { SlowNotice } from "@/components/ui/state-extras";
import { RatingPill } from "@/components/ui/rating-pill";
import { PriceRuler } from "@/components/ui/price-ruler";

type Row = {
  ticker: string;
  name: string;
  sector: string | null;
  status: string;
  rating: string | null;
  price: number | null;
  session: string | null;
  target_base: number | null;
  target_bear?: number | null;
  target_bull?: number | null;
  upside: number | null;
  confidence: string | null;
  volatility: number | null;
  max_drawdown: number | null;
  return_1m: number | null;
  benchmark_1m: number | null;
  liquidity: number | null;
  prices_as_of: string | null;
};
type Summary = {
  key: string;
  review: string;
  effective_from: string;
  announced?: string | null;
  verified: boolean;
  source: string;
  analysed: number;
  note: string;
  rows: Row[];
};
type Key = keyof Row;

const hasAnalysis = (r: Row) => r.status === "ready" || r.status === "stale";
// Label used for counting and filtering; rows without analysis count as "not enough basis".
const labelOf = (r: Row) => (hasAnalysis(r) && r.rating ? r.rating : "THEO DÕI");

const GapFlag = () => (
  <span className="gap-flag" title={LARGE_GAP_NOTE} aria-label={LARGE_GAP_NOTE}>
    *
  </span>
);

// Gap to fair value: plain sign and number. Colour is reserved for ▲▼ price moves.
const signed = (v: number | null) =>
  v == null ? "—" : `${v >= 0 ? "+" : "−"}${percent(Math.abs(v))}`;

const COLUMNS: { key: Key; label: React.ReactNode; numeric?: boolean; secondary?: boolean }[] = [
  { key: "ticker", label: "Mã" },
  { key: "rating", label: "Đánh giá" },
  { key: "price", label: "Giá", numeric: true },
  { key: "target_base", label: "Giá hợp lý", numeric: true },
  { key: "upside", label: <Term k="upside">Chênh lệch · vị trí giá</Term>, numeric: true },
  { key: "volatility", label: <Term k="volatility">Biến động/năm</Term>, numeric: true, secondary: true },
  { key: "max_drawdown", label: <Term k="drawdown">Giảm sâu nhất</Term>, numeric: true, secondary: true },
  { key: "return_1m", label: "1 tháng", numeric: true, secondary: true },
];

export default function VN30() {
  const r = useApi<Summary>("/api/v1/universes/VN30/summary");
  const [sort, setSort] = useState<{ key: Key; desc: boolean }>({
    key: "upside",
    desc: true,
  });
  const [filter, setFilter] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const rows = useMemo(() => {
    const list = [...(r.data?.rows ?? [])];
    list.sort((a, b) => {
      const x = a[sort.key];
      const y = b[sort.key];
      // Missing values always sink to the bottom.
      if (x == null && y == null) return 0;
      if (x == null) return 1;
      if (y == null) return -1;
      const cmp =
        typeof x === "number" && typeof y === "number"
          ? x - y
          : String(x).localeCompare(String(y), "vi");
      return sort.desc ? -cmp : cmp;
    });
    return list;
  }, [r.data, sort]);
  const counts = useMemo(() => ratingCounts((r.data?.rows ?? []).map(labelOf)), [r.data]);
  const shown = filter ? rows.filter((x) => labelOf(x) === filter) : rows;

  function toggle(ticker: string) {
    setExpanded((e) => {
      const next = new Set(e);
      if (next.has(ticker)) next.delete(ticker);
      else next.add(ticker);
      return next;
    });
  }

  function exportCsv() {
    const cell = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const csv = [
      ["Mã", "Doanh nghiệp", "Ngành", "Đánh giá", "Giá", "Giá hợp lý cơ sở", "Bi quan", "Lạc quan", "Chênh lệch", "Độ tin cậy", "Biến động/năm", "Giảm sâu nhất 1 năm", "1 tháng", "VN-Index 1 tháng"],
      ...rows.map((x) => [
        x.ticker, x.name, x.sector, hasAnalysis(x) ? ratingLabel(x.rating) : "Chưa có đánh giá",
        x.price, x.target_base, x.target_bear, x.target_bull, x.upside, x.confidence, x.volatility, x.max_drawdown, x.return_1m, x.benchmark_1m,
      ]),
    ]
      .map((line) => line.map(cell).join(","))
      .join("\r\n");
    const url = URL.createObjectURL(
      new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8" }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = "linvest-vn30.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  const d = r.data;
  return (
    <div className="page-stack">
      <div className="page-heading">
        <div>
          <div className="breadcrumb">Nghiên cứu / VN30</div>
          <h1>30 cổ phiếu lớn nhất, đọc trong một bảng.</h1>
          <PagePurpose>
            Trang này dùng để so nhanh rổ VN30 theo ba câu hỏi: giá đang ở đâu so
            với giá hợp lý ước tính, rủi ro biến động ra sao, và một tháng qua
            diễn biến thế nào so với VN-Index. Bấm vào mã để xem chi tiết.
          </PagePurpose>
        </div>
        <button className="button" type="button" onClick={exportCsv} disabled={!rows.length}>
          <Download size={15} aria-hidden="true" /> Tải CSV
        </button>
      </div>
      <div className="disclaimer-line" role="note">
        {DISCLAIMER} Nhãn đánh giá là bản tóm tắt có giải thích, không phải lời
        khuyên mua/bán.
      </div>
      <State error={r.error} />
      {r.loading && !d && (
        <Panel>
          <Skeleton rows={8} label="Đang tải rổ VN30…" />
          <SlowNotice />
        </Panel>
      )}
      {d && (
        <Panel>
          <p className="footnote">
            Rổ {d.review}, hiệu lực từ {d.effective_from.split("-").reverse().join("/")}
            {d.announced ? ` · theo thông báo HOSE ngày ${d.announced.split("-").reverse().join("/")}` : ""}
            {d.announced && !d.verified ? " (trích qua báo chí)" : ""} ·{" "}
            {d.analysed}/{d.rows.length} mã đã có bản đánh giá.
          </p>
          <ul className="rating-summary" aria-label="Số mã theo nhãn đánh giá; bấm để lọc bảng">
            {counts.map((c) => (
              <li key={c.code}>
                <button
                  type="button"
                  className={`rating-chip tone-${ratingTone(c.code)}`}
                  aria-pressed={filter === c.code}
                  onClick={() => setFilter((f) => (f === c.code ? null : c.code))}
                >
                  <b>{c.count}</b> {ratingLabel(c.code).toLowerCase()}
                </button>
              </li>
            ))}
          </ul>
          {filter && (
            <p className="footnote" role="status">
              Đang lọc {shown.length} mã “{ratingLabel(filter)}”.{" "}
              <button type="button" className="text-button" onClick={() => setFilter(null)}>
                Bỏ lọc
              </button>
            </p>
          )}
          <div className="vn30-wrap">
            <table className="vn30-table">
              <thead>
                <tr>
                  {COLUMNS.map((c) => (
                    <th
                      key={c.key}
                      className={`${c.numeric ? "numeric" : ""}${c.secondary ? " col-secondary" : ""}`}
                      aria-sort={
                        sort.key === c.key ? (sort.desc ? "descending" : "ascending") : "none"
                      }
                    >
                      <button
                        type="button"
                        className="sort-button"
                        onClick={() =>
                          setSort((s) => ({
                            key: c.key,
                            desc: s.key === c.key ? !s.desc : c.numeric ?? false,
                          }))
                        }
                      >
                        {c.label}
                        {sort.key === c.key ? (sort.desc ? " ↓" : " ↑") : ""}
                      </button>
                    </th>
                  ))}
                  <th className="col-toggle">
                    <span className="sr-only">Chi tiết</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {shown.map((x) => {
                  const open = expanded.has(x.ticker);
                  const low = x.confidence === "THẤP";
                  return (
                    <Fragment key={x.ticker}>
                      <tr className={open ? "is-open" : ""}>
                        <th scope="row">
                          <Link className="ticker-link" href={`/stock/${x.ticker}`}>
                            {x.ticker}
                          </Link>
                          <div className="vn30-name">{x.name}</div>
                          <div className="vn30-sub">{x.sector ?? "—"}</div>
                        </th>
                        <td>
                          {hasAnalysis(x) ? (
                            <RatingPill code={x.rating} small />
                          ) : (
                            <span className="muted">Chưa có đánh giá</span>
                          )}
                          <div className="vn30-sub">
                            tin cậy {x.confidence ? x.confidence.toLowerCase() : "—"}
                            {x.status === "stale" ? " · dữ liệu cũ" : ""}
                          </div>
                        </td>
                        <td className="numeric">{number(x.price, 0)}</td>
                        <td className="numeric">{number(x.target_base, 0)}</td>
                        <td className="numeric">
                          {low ? (
                            <span
                              className="muted"
                              title="Độ tin cậy thấp: quá ít cách tính hợp lệ hoặc kết quả lệch xa giá. Không dùng để kết luận đắt hay rẻ."
                            >
                              Chưa đủ căn cứ
                            </span>
                          ) : (
                            <div className="gap-cell">
                              <span className="gap-value">
                                {signed(x.upside)}
                                {isLargeGap(x.upside) && <GapFlag />}
                              </span>
                              <PriceRuler
                                price={x.price}
                                bear={x.target_bear}
                                base={x.target_base}
                                bull={x.target_bull}
                                width={128}
                              />
                            </div>
                          )}
                        </td>
                        <td className="numeric col-secondary">{percent(x.volatility)}</td>
                        <td className="numeric col-secondary">{percent(x.max_drawdown)}</td>
                        <td className="numeric col-secondary">
                          <Change value={x.return_1m} digits={1} />
                          <div className="vn30-sub">
                            VN-Index <Change value={x.benchmark_1m} digits={1} />
                          </div>
                        </td>
                        <td className="col-toggle">
                          <button
                            type="button"
                            className="row-toggle"
                            aria-expanded={open}
                            aria-label={`${open ? "Ẩn" : "Xem"} chỉ số rủi ro của ${x.ticker}`}
                            onClick={() => toggle(x.ticker)}
                          >
                            {open ? "▴" : "▾"}
                          </button>
                        </td>
                      </tr>
                      {open && (
                        <tr className="vn30-more">
                          <td colSpan={COLUMNS.length + 1}>
                            <dl>
                              <div>
                                <dt>Biến động/năm</dt>
                                <dd>{percent(x.volatility)}</dd>
                              </div>
                              <div>
                                <dt>Giảm sâu nhất 1 năm</dt>
                                <dd>{percent(x.max_drawdown)}</dd>
                              </div>
                              <div>
                                <dt>1 tháng</dt>
                                <dd>
                                  <Change value={x.return_1m} digits={1} /> · VN-Index{" "}
                                  <Change value={x.benchmark_1m} digits={1} />
                                </dd>
                              </div>
                            </dl>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
          {/* Phones: one card per stock instead of a table. */}
          <ul className="vn30-cards">
            {shown.map((x) => {
              const low = x.confidence === "THẤP";
              return (
                <li key={x.ticker}>
                  <Link href={`/stock/${x.ticker}`} className="vn30-card">
                    <div className="vn30-card-head">
                      <strong>{x.ticker}</strong>
                      {hasAnalysis(x) ? (
                        <RatingPill code={x.rating} small />
                      ) : (
                        <span className="muted">Chưa có đánh giá</span>
                      )}
                    </div>
                    <div className="vn30-name">
                      {x.name} · {x.sector ?? "—"}
                    </div>
                    <div className="vn30-card-price">
                      <span>
                        {number(x.price, 0)}{" "}
                        <span className="muted">/ hợp lý {number(x.target_base, 0)}</span>
                      </span>
                      <strong className="gap-value">
                        {low ? (
                          <span className="muted">Chưa đủ căn cứ</span>
                        ) : (
                          <>
                            {signed(x.upside)}
                            {isLargeGap(x.upside) && <GapFlag />}
                          </>
                        )}
                      </strong>
                    </div>
                    {!low && (
                      <PriceRuler
                        price={x.price}
                        bear={x.target_bear}
                        base={x.target_base}
                        bull={x.target_bull}
                        width={260}
                      />
                    )}
                    <dl>
                      <div>
                        <dt>Tin cậy</dt>
                        <dd>{x.confidence ? x.confidence.toLowerCase() : "—"}</dd>
                      </div>
                      <div>
                        <dt>Biến động/năm</dt>
                        <dd>{percent(x.volatility)}</dd>
                      </div>
                      <div>
                        <dt>Giảm sâu nhất</dt>
                        <dd>{percent(x.max_drawdown)}</dd>
                      </div>
                      <div>
                        <dt>1 tháng</dt>
                        <dd>
                          <Change value={x.return_1m} digits={1} />
                        </dd>
                      </div>
                    </dl>
                  </Link>
                </li>
              );
            })}
          </ul>
          <div className="vn30-legend">
            <PriceRuler price={100} bear={92} base={120} bull={140} width={120} />
            <span>
              Thước giá: dải nhạt là khoảng bi quan–lạc quan, vạch xanh là giá hợp lý
              cơ sở, chấm đen là giá hiện tại. Màu nhãn chỉ nói vị trí giá so với giá
              hợp lý; tăng/giảm giá dùng mũi tên ▲▼.
            </span>
          </div>
          {shown.some((x) => x.confidence !== "THẤP" && isLargeGap(x.upside)) && (
            <p className="footnote">* {LARGE_GAP_NOTE}</p>
          )}
          <p className="footnote">
            {d.note} Giá đến {date(d.rows.find((x) => x.prices_as_of)?.prices_as_of)}. Xem{" "}
            <Link href="/cach-tinh">cách tính</Link>.
          </p>
        </Panel>
      )}
    </div>
  );
}
