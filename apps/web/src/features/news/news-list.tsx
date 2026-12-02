"use client";
import { useState } from "react";
import { ExternalLink } from "lucide-react";
import { useApi } from "@/lib/api/client";
import type { NewsResponse } from "@/lib/api/types";
import { date } from "@/lib/format";
import { Empty, Panel, SectionTitle, State } from "@/components/ui/common";

export const NEWS_LABELS: Record<string, string> = {
  legal: "Pháp lý / cảnh báo",
  dividend: "Cổ tức",
  capital: "Tăng vốn / phát hành",
  insider: "Giao dịch cổ đông / nội bộ",
  management: "Nhân sự",
  earnings: "Kết quả kinh doanh",
  business: "Hợp đồng / dự án",
  other: "Thông tin khác",
};
const safeLink = (url: string) => (/^https?:\/\//i.test(url) ? url : undefined);
const time = (value?: string | null) =>
  value
    ? new Date(value).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })
    : "chưa có";

export default function News({ ticker }: { ticker: string }) {
  const [page, setPage] = useState(1),
    [kind, setKind] = useState("");
  const [query, setQuery] = useState(""),
    [input, setInput] = useState("");
  const [retry, setRetry] = useState(0);
  const r = useApi<NewsResponse>(
    `/api/v1/stocks/${ticker}/news?days=30&page=${page}&category=${kind}&q=${encodeURIComponent(query)}&retry=${retry}`,
  );
  return (
    <Panel>
      <SectionTitle
        title={`Tin tức 30 ngày · ${ticker}`}
        sub="Ngày công bố theo giờ Việt Nam; không thay bằng ngày thu thập"
      />
      <State error={r.error} loading={r.loading} />
      {r.error && (
        <button className="button" onClick={() => setRetry((v) => v + 1)}>
          Thử lại
        </button>
      )}
      <div className="news-chips" role="group" aria-label="Lọc theo nhóm tin">
        {[["", "Tất cả"], ...Object.entries(NEWS_LABELS)].map(([key, label]) => {
          const counts = r.data?.category_counts;
          const n = key ? counts?.[key] ?? 0 : counts ? Object.values(counts).reduce((a, c) => a + c, 0) : null;
          if (key && counts && !n && kind !== key) return null;
          return (
            <button
              key={key || "all"}
              type="button"
              aria-pressed={kind === key}
              onClick={() => {
                setKind(key);
                setPage(1);
              }}
            >
              {label}
              {n != null && <span> {n}</span>}
            </button>
          );
        })}
      </div>
      <form
        className="news-filters"
        onSubmit={(e) => {
          e.preventDefault();
          setPage(1);
          setQuery(input.trim());
        }}
      >
        <label>
          Tìm tin{" "}
          <input
            type="search"
            maxLength={200}
            value={input}
            placeholder="Cổ tức, lợi nhuận…"
            onChange={(e) => setInput(e.target.value)}
          />
        </label>
        <button className="button" type="submit">
          Tìm
        </button>
      </form>
      {r.data && (
        <>
          <div className="notice">
            <span>{r.data.note}</span>
          </div>
          <p className="news-meta">
            {time(r.data.from)} – {time(r.data.as_of)} · Lần thu thành công:{" "}
            {time(r.data.last_success_at)}
          </p>
          <p className="news-meta">
            {r.data.sync_status === "running"
              ? "Đang thu tin. "
              : r.data.sync_status === "error"
                ? "Lần thu gần nhất bị lỗi; hiển thị tin đã lưu. "
                : r.data.sync_status === "partial"
                  ? "Một số nguồn chưa đọc được. "
                  : ""}
            Tin cung cấp bối cảnh, không tự tạo tín hiệu mua/bán.
          </p>
          {!r.data.items.length ? (
            <Empty
              title={
                r.data.coverage === "pending"
                  ? "Chưa thu thập tin cho mã này"
                  : "Không có sự kiện phù hợp"
              }
            >
              Kiểm tra bộ lọc và phạm vi nguồn; kết quả trống không khẳng định
              doanh nghiệp không có tin.
            </Empty>
          ) : (
            <ul className="news-list">
              {r.data.items.map((item) => (
                <li key={item.url}>
                  <div className="news-meta">
                    {item.source} · {date(item.published_at)} ·{" "}
                    {NEWS_LABELS[item.category || "other"] ?? NEWS_LABELS.other}
                  </div>
                  <a
                    href={safeLink(item.url)}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {item.title}
                    <ExternalLink size={15} />
                  </a>
                  {item.summary && item.summary !== item.title && (
                    <p>{item.summary}</p>
                  )}
                  {(item.articles?.length || 0) > 1 && (
                    <details>
                      <summary>
                        {item.articles!.length} bài cùng sự kiện
                      </summary>
                      <ul>
                        {item.articles!.map((a) => (
                          <li key={a.url}>
                            <a
                              href={safeLink(a.url)}
                              target="_blank"
                              rel="noopener noreferrer"
                            >
                              {a.title}
                            </a>
                            <span className="news-meta">
                              {a.source} · {date(a.published_at)}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </details>
                  )}
                </li>
              ))}
            </ul>
          )}
          <div className="pagination">
            <span>
              {r.data.total} sự kiện phù hợp ·{" "}
              {r.data.article_count ?? r.data.total} bài trong cửa sổ
            </span>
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
