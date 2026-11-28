"use client";
import { useState } from "react";
import { ExternalLink } from "lucide-react";
import { useApi } from "@/lib/api/client";
import type {
  FinancialTable,
  RatioTable,
  PeerStats,
  NewsResponse,
  StockOverview,
} from "@/lib/api/types";
import { date, number, percent } from "@/lib/format";
import { Empty, Panel, SectionTitle, State } from "@/components/ui/common";
export default function News({ ticker }: { ticker: string }) {
  const [page, setPage] = useState(1);
  const r = useApi<NewsResponse>(
    `/api/v1/stocks/${ticker}/news?days=30&page=${page}`,
  );
  return (
    <Panel>
      <SectionTitle
        title={`Tin tức 30 ngày · ${ticker}`}
        sub="Ngày công bố trong 30 ngày gần nhất; không thay bằng ngày thu thập"
      />
      <State error={r.error} loading={r.loading} />
      {r.data && (
        <>
          <div className="notice">
            <span>{r.data.note}</span>
          </div>
          {!r.data.items.length ? (
            <Empty
              title={
                r.data.coverage === "pending"
                  ? "Chưa thu thập tin cho mã này"
                  : "Chưa tìm thấy tin phù hợp"
              }
            >
              Phạm vi tin phụ thuộc nguồn đã kiểm tra; không phải kết luận rằng
              doanh nghiệp không có tin.
            </Empty>
          ) : (
            <ul className="news-list">
              {r.data.items.map((item) => (
                <li key={item.url}>
                  <div className="news-meta">
                    {item.source} · {date(item.published_at)}
                  </div>
                  <a href={item.url} target="_blank" rel="noopener noreferrer">
                    {item.title}
                    <ExternalLink size={15} />
                  </a>
                </li>
              ))}
            </ul>
          )}
          <div className="pagination">
            <span>{r.data.total} bài đã xác nhận trong cửa sổ</span>
            <button
              className="button"
              disabled={page === 1}
              onClick={() => setPage((p) => p - 1)}
            >
              Trước
            </button>
            <button
              className="button"
              disabled={page * 10 >= r.data.total}
              onClick={() => setPage((p) => p + 1)}
            >
              Tiếp
            </button>
          </div>
        </>
      )}
    </Panel>
  );
}
