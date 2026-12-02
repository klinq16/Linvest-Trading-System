"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { Download } from "lucide-react";
import { useApi } from "@/lib/api/client";
import { date, number, percent } from "@/lib/format";
import { DISCLAIMER, LARGE_GAP_NOTE, RATING_HINT, isLargeGap, ratingLabel } from "@/lib/rating";
import { Change, PagePurpose, Panel, Skeleton, State, Term } from "@/components/ui/common";
import { SlowNotice } from "@/components/ui/state-extras";

type Row = {
  ticker: string;
  name: string;
  sector: string | null;
  status: string;
  rating: string | null;
  price: number | null;
  session: string | null;
  target_base: number | null;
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

const GapFlag = () => (
  <span className="gap-flag" title={LARGE_GAP_NOTE} aria-label={LARGE_GAP_NOTE}>
    *
  </span>
);

const COLUMNS: { key: Key; label: React.ReactNode; numeric?: boolean }[] = [
  { key: "ticker", label: "Mã" },
  { key: "sector", label: "Ngành" },
  { key: "rating", label: "Đánh giá" },
  { key: "price", label: "Giá", numeric: true },
  { key: "target_base", label: "Giá hợp lý · cơ sở", numeric: true },
  { key: "upside", label: <Term k="upside">Chênh lệch</Term>, numeric: true },
  { key: "confidence", label: "Độ tin cậy" },
  { key: "volatility", label: <Term k="volatility">Biến động/năm</Term>, numeric: true },
  { key: "max_drawdown", label: <Term k="drawdown">Giảm sâu nhất</Term>, numeric: true },
  { key: "return_1m", label: "1 tháng", numeric: true },
];

export default function VN30() {
  const r = useApi<Summary>("/api/v1/universes/VN30/summary");
  const [sort, setSort] = useState<{ key: Key; desc: boolean }>({
    key: "upside",
    desc: true,
  });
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

  function exportCsv() {
    const cell = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const csv = [
      ["Mã", "Doanh nghiệp", "Ngành", "Đánh giá", "Giá", "Giá hợp lý cơ sở", "Chênh lệch", "Độ tin cậy", "Biến động/năm", "Giảm sâu nhất 1 năm", "1 tháng", "VN-Index 1 tháng"],
      ...rows.map((x) => [
        x.ticker, x.name, x.sector, hasAnalysis(x) ? ratingLabel(x.rating) : "Chưa có đánh giá",
        x.price, x.target_base, x.upside, x.confidence, x.volatility, x.max_drawdown, x.return_1m, x.benchmark_1m,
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
          <div className="table-scroll">
            <table className="vn30-table">
              <thead>
                <tr>
                  {COLUMNS.map((c) => (
                    <th
                      key={c.key}
                      className={c.numeric ? "numeric" : ""}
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
                </tr>
              </thead>
              <tbody>
                {rows.map((x) => (
                  <tr key={x.ticker}>
                    <th scope="row">
                      <Link className="ticker-link" href={`/stock/${x.ticker}`}>
                        {x.ticker}
                      </Link>
                      <div className="vn30-name">{x.name}</div>
                    </th>
                    <td className="muted">{x.sector ?? "—"}</td>
                    <td title={RATING_HINT}>
                      {hasAnalysis(x) ? ratingLabel(x.rating) : <span className="muted">Chưa có đánh giá</span>}
                      {x.status === "stale" && <div className="vn30-name">dữ liệu cũ</div>}
                    </td>
                    <td className="numeric">{number(x.price, 0)}</td>
                    <td className="numeric">{number(x.target_base, 0)}</td>
                    <td className="numeric">
                      {x.confidence === "THẤP" ? (
                        <span
                          className="muted"
                          title="Độ tin cậy thấp: quá ít cách tính hợp lệ hoặc kết quả lệch xa giá. Không dùng để kết luận đắt hay rẻ."
                        >
                          Chưa đủ căn cứ
                          <div className="vn30-name">({percent(x.upside)})</div>
                        </span>
                      ) : (
                        <>
                          <Change value={x.upside} digits={1} pill />
                          {isLargeGap(x.upside) && <GapFlag />}
                        </>
                      )}
                    </td>
                    <td>{x.confidence ? x.confidence.toLowerCase() : "—"}</td>
                    <td className="numeric">{percent(x.volatility)}</td>
                    <td className="numeric negative">{percent(x.max_drawdown)}</td>
                    <td className="numeric">
                      <Change value={x.return_1m} digits={1} />
                      <div className="vn30-name">
                        VN-Index <Change value={x.benchmark_1m} digits={1} />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {/* Phones: one card per stock instead of a 10-column table. */}
          <ul className="vn30-cards">
            {rows.map((x) => (
              <li key={x.ticker}>
                <Link href={`/stock/${x.ticker}`} className="vn30-card">
                  <div className="vn30-card-head">
                    <strong>{x.ticker}</strong>
                    <span className="muted">{x.sector ?? "—"}</span>
                  </div>
                  <div className="vn30-name">{x.name}</div>
                  <div className="vn30-card-rating">
                    {hasAnalysis(x) ? ratingLabel(x.rating) : <span className="muted">Chưa có đánh giá</span>}
                    {x.status === "stale" && <span className="muted"> · dữ liệu cũ</span>}
                  </div>
                  <dl>
                    <div>
                      <dt>Giá / hợp lý</dt>
                      <dd>
                        {number(x.price, 0)} / {number(x.target_base, 0)}
                      </dd>
                    </div>
                    <div>
                      <dt>Chênh lệch</dt>
                      <dd>
                        {x.confidence === "THẤP" ? (
                          <span className="muted">Chưa đủ căn cứ</span>
                        ) : (
                          <>
                            <Change value={x.upside} digits={1} />
                            {isLargeGap(x.upside) && <GapFlag />}
                          </>
                        )}
                      </dd>
                    </div>
                    <div>
                      <dt>Độ tin cậy</dt>
                      <dd>{x.confidence ? x.confidence.toLowerCase() : "—"}</dd>
                    </div>
                    <div>
                      <dt>Biến động/năm</dt>
                      <dd>{percent(x.volatility)}</dd>
                    </div>
                    <div>
                      <dt>Giảm sâu nhất</dt>
                      <dd className="negative">{percent(x.max_drawdown)}</dd>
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
            ))}
          </ul>
          {rows.some((x) => x.confidence !== "THẤP" && isLargeGap(x.upside)) && (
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
