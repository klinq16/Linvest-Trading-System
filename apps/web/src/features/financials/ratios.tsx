"use client";
import { useState } from "react";
import { Search, X } from "lucide-react";
import { useApi } from "@/lib/api/client";
import type { RatioTable } from "@/lib/api/types";
import { number, percent } from "@/lib/format";
import { Empty, Panel, SectionTitle, State } from "@/components/ui/common";

function normalize(value: string) {
  return value
    .toLocaleLowerCase("vi-VN")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/[_/()%\-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export default function Ratios({ ticker }: { ticker: string }) {
  const r = useApi<RatioTable>(`/api/v1/stocks/${ticker}/ratios`);
  const [query, setQuery] = useState("");
  const terms = normalize(query).split(" ").filter(Boolean);
  const items =
    r.data?.items.filter((item) => {
      const text = normalize(
        `${item.name} ${item.code} ${item.formula} ${item.group}`,
      );
      return terms.every((term) => text.includes(term));
    }) ?? [];
  return (
    <Panel>
      <SectionTitle
        title="Chỉ số tài chính"
        sub="Công thức và kết quả từ arminer; không mặc định áp dụng mọi tỷ số cho mọi loại doanh nghiệp"
      />
      <State error={r.error} loading={r.loading} />
      {r.data && (
        <>
          <p className="footnote">{r.data.note}</p>
          <div className="ratio-search-toolbar">
            <div className="ratio-search-field">
              <label htmlFor={`ratio-search-${ticker}`}>
                Tìm chỉ số tài chính
              </label>
              <div className="ratio-search-input">
                <Search size={18} aria-hidden="true" />
                <input
                  id={`ratio-search-${ticker}`}
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Ví dụ: ROE, ROA, lợi nhuận, thanh khoản…"
                  autoComplete="off"
                  aria-controls={`ratio-results-${ticker}`}
                  aria-describedby={`ratio-search-help-${ticker}`}
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => setQuery("")}
                    aria-label="Xóa tìm kiếm"
                  >
                    <X size={16} aria-hidden="true" />
                  </button>
                )}
              </div>
              <small id={`ratio-search-help-${ticker}`}>
                Tìm theo tên, mã, nhóm hoặc công thức · có thể gõ không dấu
              </small>
            </div>
            <span
              className="ratio-result-count"
              role="status"
              aria-live="polite"
            >
              {items.length} / {r.data.items.length} chỉ số
            </span>
          </div>
          {!items.length ? (
            <Empty
              title={
                r.data.items.length
                  ? "Không tìm thấy chỉ số phù hợp"
                  : "Chưa có chỉ số tài chính"
              }
            >
              {r.data.items.length
                ? "Thử từ khóa khác hoặc xóa tìm kiếm để xem tất cả chỉ số."
                : "Doanh nghiệp này chưa có dữ liệu chỉ số trong bộ dữ liệu hiện tại."}
            </Empty>
          ) : (
            <div className="table-scroll financial-table">
              <table id={`ratio-results-${ticker}`}>
                <thead>
                  <tr>
                    <th>Chỉ số / công thức</th>
                    {r.data.years.map((y) => (
                      <th key={y} className="numeric">
                        FY{y}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {items.map((item) => (
                    <tr key={item.code}>
                      <th scope="row">
                        {item.name}
                        <small>{item.formula}</small>
                      </th>
                      {r.data!.years.map((y) => (
                        <td key={y} className="numeric">
                          {item.fmt.includes("%")
                            ? percent(item.values[y])
                            : number(item.values[y], 2)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </Panel>
  );
}
