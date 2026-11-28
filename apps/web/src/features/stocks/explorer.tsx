"use client";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ArrowUpRight, ChevronLeft, ChevronRight, Search } from "lucide-react";
import { useEffect, useState } from "react";
import { useApi } from "@/lib/api/client";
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
  const [draft, setDraft] = useState(query);
  useEffect(() => setDraft(query), [query]);
  const data = useApi<SymbolsResponse>(
    `/api/v1/symbols?${new URLSearchParams({ q: query, page: String(page), page_size: "30", exchange, sector })}`,
  );
  const market = useApi<MarketOverview>("/api/v1/market/overview");
  function update(key: string, value: string) {
    const p = new URLSearchParams(params);
    value ? p.set(key, value) : p.delete(key);
    if (key !== "page") p.delete("page");
    router.push(`${pathname}?${p}`);
  }
  return (
    <div className="page-stack">
      <div className="page-heading">
        <div>
          <div className="breadcrumb">Khám phá / Danh mục cổ phiếu</div>
          <h1>Tìm doanh nghiệp bạn muốn hiểu.</h1>
          <p>Tra cứu theo mã, tên, sàn và nhóm ngành trong bộ dữ liệu.</p>
        </div>
        <Badge tone="blue">Không cần LLM</Badge>
      </div>
      <Panel>
        <div className="filter-row">
          <form
            className="filter-search"
            onSubmit={(e) => {
              e.preventDefault();
              update("q", draft);
            }}
          >
            <label htmlFor="stock-search" className="sr-only">
              Mã hoặc tên doanh nghiệp
            </label>
            <Search size={18} />
            <input
              id="stock-search"
              name="q"
              type="search"
              autoComplete="off"
              placeholder="Ví dụ: FPT, thép…"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
            />
            <button className="button" type="submit">
              Tìm kiếm
            </button>
          </form>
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
            <div className="table-meta">
              {number(data.data.total)} doanh nghiệp · Trang {page}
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
