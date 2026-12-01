"use client";
import Link from "next/link";
import StockSearch from "./search";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Download,
  X,
} from "lucide-react";
import { useEffect, useState } from "react";
import { API, useApi } from "@/lib/api/client";
import type { MarketOverview, SymbolsResponse } from "@/lib/api/types";
import { number } from "@/lib/format";
import { Badge, Empty, Panel, State } from "@/components/ui/common";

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
  const filtered = Boolean(query || exchange || sector || universe);
  useEffect(() => setDraft(query), [query]);
  const data = useApi<SymbolsResponse>(
    `/api/v1/symbols?${new URLSearchParams({ q: query, page: String(page), page_size: "30", exchange, sector, universe })}`,
  );
  const vn30 = useApi<{
    items: { key: string; count: number; review: string; effective_from: string; verified: boolean }[];
  }>("/api/v1/universes");
  const vn30Info = vn30.data?.items.find((u) => u.key === "VN30");
  const market = useApi<MarketOverview>("/api/v1/market/overview");
  function update(key: string, value: string) {
    const p = new URLSearchParams(params);
    value ? p.set(key, value) : p.delete(key);
    if (key !== "page") p.delete("page");
    router.push(`${pathname}?${p}`);
  }
  function clearFilters() {
    setDraft("");
    router.push(pathname);
  }
  // Export every row matching the current filters (pages of 100), not just this page.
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
        ["Mã", "Doanh nghiệp", "Sàn", "VN30", "Ngành cấp 1", "Ngành cấp 2", "Phân ngành"],
        ...rows.map((s) => [s.ticker, s.name, s.exchange, s.vn30 ? "Có" : "", s.sector, s.industry, s.icb4]),
      ]
        .map((r) => r.map(cell).join(","))
        .join("\r\n");
      const url = URL.createObjectURL(
        new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8" }),
      );
      const a = document.createElement("a");
      a.href = url;
      a.download = `linvest-co-phieu${universe ? "-" + universe.toLowerCase() : ""}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    } finally {
      setExporting(false);
    }
  }
  return (
    <div className="page-stack">
      <div className="page-heading">
        <div>
          <div className="breadcrumb">Khám phá / Danh mục cổ phiếu</div>
          <h1>Tìm doanh nghiệp bạn muốn hiểu.</h1>
          <p>Tra cứu theo mã, tên, sàn và nhóm ngành trong bộ dữ liệu.</p>
        </div>
      </div>
      <Panel>
        <div className="universe-chips" role="group" aria-label="Phạm vi">
          {[
            { key: "", label: "Toàn thị trường" },
            {
              key: "VN30",
              label: `VN30${vn30Info ? ` (${vn30Info.count})` : ""}`,
            },
          ].map((u) => (
            <button
              key={u.key || "all"}
              type="button"
              className={universe === u.key ? "selected" : ""}
              aria-pressed={universe === u.key}
              onClick={() => update("universe", u.key)}
            >
              {u.label}
            </button>
          ))}
          {universe === "VN30" && vn30Info && (
            <span className="universe-note">
              Rổ {vn30Info.review}, hiệu lực từ{" "}
              {vn30Info.effective_from.split("-").reverse().join("/")}
              {vn30Info.verified ? "" : " · danh sách suy ra, cần đối chiếu HOSE"}
            </span>
          )}
        </div>
        <div className="filter-row">
          <StockSearch
            id="stock-search"
            value={draft}
            onQueryChange={setDraft}
            onSearch={(value) => update("q", value)}
            variant="filter"
          />

          <label className="select-label">
            Sàn
            <select
              value={exchange}
              onChange={(e) => update("exchange", e.target.value)}
            >
              <option value="">Tất cả sàn</option>
              {["HOSE", "HNX", "UPCOM"].map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
          <label className="select-label">
            Ngành
            <select
              value={sector}
              onChange={(e) => update("sector", e.target.value)}
            >
              <option value="">Tất cả ngành</option>
              {market.data?.sectors.map((s) => (
                <option key={s.name}>{s.name}</option>
              ))}
            </select>
          </label>
        </div>
        <State error={data.error} loading={data.loading} />
        {data.data && (
          <>
            <div className="table-meta table-actions">
              <span>
                {number(data.data.total)} doanh nghiệp · Trang {page}
              </span>
              <span>
                {filtered && (
                  <button className="button" type="button" onClick={clearFilters}>
                    <X size={15} aria-hidden="true" /> Xóa bộ lọc
                  </button>
                )}
                <button
                  className="button"
                  type="button"
                  onClick={exportCsv}
                  disabled={exporting || !data.data.total}
                >
                  <Download size={15} aria-hidden="true" />
                  {exporting ? "Đang xuất…" : "Tải CSV"}
                </button>
              </span>
            </div>
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Mã</th>
                    <th>Doanh nghiệp</th>
                    <th>Sàn</th>
                    <th>Ngành cấp 2</th>
                    <th>Phân ngành</th>
                    <th>
                      <span className="sr-only">Hồ sơ</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {data.data.items.map((s) => (
                    <tr key={s.ticker}>
                      <td>
                        <Link
                          className="ticker-link"
                          href={`/stock/${s.ticker}`}
                        >
                          {s.ticker}
                        </Link>
                        {s.vn30 && (
                          <span className="vn30-tag" title="Thuộc rổ VN30">
                            VN30
                          </span>
                        )}
                      </td>
                      <td className="company-cell">{s.name}</td>
                      <td>
                        <Badge>{s.exchange}</Badge>
                      </td>
                      <td className="muted">{s.industry}</td>
                      <td className="muted">{s.icb4}</td>
                      <td>
                        <Link
                          className="icon-link"
                          href={`/stock/${s.ticker}`}
                          aria-label={`Mở hồ sơ ${s.ticker}`}
                        >
                          <ArrowUpRight size={18} />
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {!data.data.total && (
              <Empty title="Chưa tìm thấy doanh nghiệp">
                Thử mã khác, tên không dấu hoặc bỏ bộ lọc ngành/sàn.
              </Empty>
            )}
            <div className="pagination">
              <span>{number(data.data.total)} kết quả</span>
              <button
                className="button"
                disabled={page <= 1}
                onClick={() => update("page", String(page - 1))}
              >
                <ChevronLeft size={16} />
                Trước
              </button>
              <button
                className="button"
                disabled={page * 30 >= data.data.total}
                onClick={() => update("page", String(page + 1))}
              >
                Tiếp
                <ChevronRight size={16} />
              </button>
            </div>
          </>
        )}
      </Panel>
    </div>
  );
}
