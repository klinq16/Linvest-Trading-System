"use client";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ChevronLeft, ChevronRight, Download, Search } from "lucide-react";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { API, useApi } from "@/lib/api/client";
import type { MarketOverview, SymbolsResponse } from "@/lib/api/types";
import { date, number } from "@/lib/format";
import { readRecent, type Recent } from "@/lib/recent";
import { Change, Empty, Panel, Skeleton, State } from "@/components/ui/common";
import { useHeatmap } from "@/features/market/market-pulse";

const PAGE_SIZE = 20;
const EXCHANGES = [
  { id: "", label: "Tất cả" },
  { id: "HOSE", label: "HOSE" },
  { id: "HNX", label: "HNX" },
  { id: "UPCOM", label: "UPCoM" },
];

export default function Explorer() {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const query = params.get("q") || "";
  const page = Math.max(1, Number(params.get("page")) || 1);
  const exchange = params.get("exchange") || "";
  const sector = params.get("sector") || "";
  const universe = params.get("universe") || "";
  const [draft, setDraft] = useState(query);
  const [exporting, setExporting] = useState(false);
  const [recent, setRecent] = useState<Recent[]>([]);
  const filtered = Boolean(query || exchange || sector || universe);
  useEffect(() => setDraft(query), [query]);
  useEffect(() => setRecent(readRecent()), []);
  const data = useApi<SymbolsResponse>(
    `/api/v1/symbols?${new URLSearchParams({ q: query, page: String(page), page_size: String(PAGE_SIZE), exchange, sector, universe })}`,
    0,
    true,
  );
  const market = useApi<MarketOverview>("/api/v1/market/overview");
  // Latest close and 1-session change per ticker from the market snapshot.
  const heat = useHeatmap("1d");
  const quotes = useMemo(() => {
    const m = new Map<string, { price?: number | null; r1d?: number | null; stale?: boolean }>();
    for (const s of heat.data?.sectors ?? [])
      for (const c of s.children ?? []) m.set(c.ticker, { price: c.price, r1d: c.returns?.["1d"], stale: c.stale_price });
    return m;
  }, [heat.data]);

  function update(patch: Record<string, string>) {
    const p = new URLSearchParams(params);
    for (const [k, v] of Object.entries(patch)) v ? p.set(k, v) : p.delete(k);
    if (!("page" in patch)) p.delete("page");
    router.push(`${pathname}?${p}`, { scroll: false });
  }
  function submit(e: FormEvent) {
    e.preventDefault();
    update({ q: draft.trim() });
  }
  function clearFilters() {
    setDraft("");
    router.push(pathname, { scroll: false });
  }
  async function exportCsv() {
    setExporting(true);
    try {
      const rows: SymbolsResponse["items"] = [];
      for (let p = 1; p < 50; p++) {
        const r = await fetch(
          `${API}/api/v1/symbols?${new URLSearchParams({ q: query, page: String(p), page_size: "100", exchange, sector, universe })}`,
        );
        if (!r.ok) throw new Error(String(r.status));
        const body = (await r.json()) as SymbolsResponse;
        rows.push(...body.items);
        if (rows.length >= body.total || !body.items.length) break;
      }
      const cell = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
      const csv = [
        ["Mã", "Doanh nghiệp", "Sàn", "VN30", "Ngành cấp 1", "Ngành cấp 2", "Phân ngành", "Giá", "1 phiên (%)"],
        ...rows.map((s) => {
          const q = quotes.get(s.ticker);
          return [s.ticker, s.name, s.exchange, s.vn30 ? "Có" : "", s.sector, s.industry, s.icb4, q?.price, q?.r1d];
        }),
      ]
        .map((r) => r.map(cell).join(","))
        .join("\r\n");
      const url = URL.createObjectURL(new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = `linvest-co-phieu${universe ? "-" + universe.toLowerCase() : ""}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    } finally {
      setExporting(false);
    }
  }

  const total = data.data?.total ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const from = total ? (page - 1) * PAGE_SIZE + 1 : 0;
  const to = Math.min(total, page * PAGE_SIZE);
  const counts = market.data?.exchanges ?? {};
  const all = market.data?.symbols;
  const pageList = Array.from(new Set([1, page - 1, page, page + 1, pages]))
    .filter((n) => n >= 1 && n <= pages)
    .sort((a, b) => a - b);

  return (
    <div className="page-stack explore-page">
      <div className="page-heading">
        <div>
          <div className="breadcrumb">Khám phá / Danh mục cổ phiếu</div>
          <h1>Khám phá cổ phiếu</h1>
          <p>Tìm doanh nghiệp theo mã, tên, sàn và ngành, rồi mở hồ sơ để bắt đầu nghiên cứu.</p>
        </div>
        <button className="button" type="button" onClick={exportCsv} disabled={exporting || !total}>
          <Download size={15} aria-hidden="true" /> {exporting ? "Đang xuất…" : "Tải CSV"}
        </button>
      </div>

      <Panel className="explore-filters">
        <form className="explore-search" onSubmit={submit} role="search">
          <Search size={18} aria-hidden="true" />
          <label className="sr-only" htmlFor="explore-q">
            Mã hoặc tên doanh nghiệp
          </label>
          <input
            id="explore-q"
            type="search"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Nhập mã hoặc tên doanh nghiệp, ví dụ VCB, Hòa Phát…"
          />
          <button type="submit" className="start-cta">
            Tìm
          </button>
        </form>
        <div className="explore-row">
          <div className="seg" role="group" aria-label="Sàn">
            {EXCHANGES.map((e) => {
              const n = e.id ? counts[e.id] : all;
              return (
                <button key={e.id || "all"} type="button" aria-pressed={exchange === e.id} onClick={() => update({ exchange: e.id })}>
                  {e.label}
                  {n != null && <span className="seg-count"> ({number(n)})</span>}
                </button>
              );
            })}
          </div>
          <label className="explore-select">
            <span className="sr-only">Ngành</span>
            <select value={sector} onChange={(e) => update({ sector: e.target.value })}>
              <option value="">Tất cả ngành</option>
              {(market.data?.sectors ?? []).map((s) => (
                <option key={s.name} value={s.name}>
                  {s.name} ({s.count})
                </option>
              ))}
            </select>
          </label>
          <button type="button" className="explore-toggle" aria-pressed={universe === "VN30"} onClick={() => update({ universe: universe ? "" : "VN30" })}>
            Chỉ VN30
          </button>
        </div>
        <div className="explore-status">
          <span role="status">
            {data.loading && !data.data ? "Đang tìm…" : `${number(total)} doanh nghiệp phù hợp`}
            {data.refreshing ? " · đang tải…" : ""}
          </span>
          {filtered && (
            <button type="button" className="text-button" onClick={clearFilters}>
              Xóa bộ lọc
            </button>
          )}
        </div>
      </Panel>

      {recent.length > 0 && (
        <Panel className="explore-recent">
          <h2>Doanh nghiệp xem gần đây</h2>
          <ul>
            {recent.map((r) => (
              <li key={r.ticker}>
                <Link href={`/stock/${r.ticker}`}>
                  <b>{r.ticker}</b>
                  <span>{r.name}</span>
                  <ChevronRight size={16} aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
        </Panel>
      )}

      <Panel className="explore-list">
        <h2>Danh mục doanh nghiệp</h2>
        <State error={data.error} />
        {data.loading && !data.data ? (
          <Skeleton rows={8} label="Đang tải danh mục" />
        ) : data.data?.items.length ? (
          <div className={`table-scroll explore-table${data.refreshing ? " is-refreshing" : ""}`}>
            <table>
              <thead>
                <tr>
                  <th scope="col">Doanh nghiệp</th>
                  <th scope="col">Ngành</th>
                  <th scope="col">Sàn</th>
                  <th scope="col" className="numeric">Giá</th>
                  <th scope="col" className="numeric">1 phiên</th>
                  <th scope="col">Dữ liệu giá</th>
                  <th scope="col">
                    <span className="sr-only">Mở hồ sơ</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {data.data.items.map((s) => {
                  const q = quotes.get(s.ticker);
                  return (
                    <tr key={s.ticker}>
                      <th scope="row">
                        <Link href={`/stock/${s.ticker}`} className="explore-company">
                          <span className="ticker-badge" aria-hidden="true">
                            {s.ticker}
                          </span>
                          <span>
                            <b>{s.ticker}</b>
                            {s.vn30 && <span className="vn30-tag">VN30</span>}
                            <small>{s.name}</small>
                          </span>
                        </Link>
                      </th>
                      <td>
                        {s.industry}
                        <small className="explore-sub">{s.icb4}</small>
                      </td>
                      <td>{s.exchange === "UPCOM" ? "UPCoM" : s.exchange}</td>
                      <td className="numeric">{q?.price == null ? "—" : number(q.price, 0)}</td>
                      <td className="numeric">{q?.stale || q?.r1d == null ? "—" : <Change value={q.r1d} points />}</td>
                      <td>
                        <span className={`data-dot ${q?.price == null ? "none" : q.stale ? "stale" : "ok"}`} aria-hidden="true" />
                        {q?.price == null ? "Chưa có giá" : q.stale ? "Phiên cũ" : `Phiên ${date(heat.data?.as_of).slice(0, 5)}`}
                      </td>
                      <td>
                        <Link className="explore-open" href={`/stock/${s.ticker}`} aria-label={`Phân tích ${s.ticker}`}>
                          Phân tích <ChevronRight size={15} aria-hidden="true" />
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty title="Chưa tìm thấy doanh nghiệp">
            Thử viết không dấu, dùng mã (ví dụ VCB) hoặc bỏ bớt bộ lọc sàn, ngành.
          </Empty>
        )}
        {total > 0 && (
          <nav className="explore-pager pager" aria-label="Phân trang">
            <span>
              Hiển thị {number(from)}–{number(to)} / {number(total)}
            </span>
            <span className="explore-pages">
              <button type="button" className="button" disabled={page <= 1} onClick={() => update({ page: String(page - 1) })} aria-label="Trang trước">
                <ChevronLeft size={16} aria-hidden="true" />
              </button>
              {pageList.map((n, i) => (
                <span key={n}>
                  {i > 0 && n - pageList[i - 1] > 1 && <span className="muted">…</span>}
                  <button type="button" className="button" aria-current={n === page ? "page" : undefined} onClick={() => update({ page: String(n) })}>
                    {n}
                  </button>
                </span>
              ))}
              <button type="button" className="button" disabled={page >= pages} onClick={() => update({ page: String(page + 1) })} aria-label="Trang sau">
                <ChevronRight size={16} aria-hidden="true" />
              </button>
            </span>
          </nav>
        )}
        <p className="footnote">
          Giá và biến động 1 phiên từ SSI FastConnect (phiên {date(heat.data?.as_of)}). “Phiên cũ”: mã không giao dịch ở phiên gần nhất.
        </p>
      </Panel>
    </div>
  );
}
