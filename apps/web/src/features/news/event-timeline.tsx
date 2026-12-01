"use client";
import { ExternalLink } from "lucide-react";
import { useApi } from "@/lib/api/client";
import type { NewsResponse } from "@/lib/api/types";
import { date } from "@/lib/format";
import { Panel, SectionTitle, State } from "@/components/ui/common";
import { NEWS_LABELS } from "./news-list";

// Corporate events a beginner should notice: dividends, capital raises,
// insider trades, management changes, legal/regulatory warnings.
const EVENT_KINDS = ["legal", "dividend", "capital", "insider", "management"];

export default function EventTimeline({ ticker }: { ticker: string }) {
  const r = useApi<NewsResponse>(
    `/api/v1/stocks/${ticker}/news?days=90&category=${EVENT_KINDS.join(",")}`,
  );
  const items = r.data?.items ?? [];
  return (
    <Panel>
      <SectionTitle
        title="Sự kiện doanh nghiệp gần đây"
        sub="Cổ tức, tăng vốn, giao dịch nội bộ, nhân sự, pháp lý · 90 ngày · mới nhất trước"
      />
      <State error={r.error} loading={r.loading} />
      {r.data && !items.length && (
        <p className="footnote">
          Chưa thấy sự kiện thuộc các nhóm này trong tin đã thu. Độ phủ một phần:
          không thấy tin không có nghĩa là không có sự kiện.
        </p>
      )}
      {!!items.length && (
        <ol className="event-timeline">
          {items.map((item) => (
            <li key={item.url} className={`event-${item.category}`}>
              <time dateTime={item.published_at}>{date(item.published_at)}</time>
              <span className="event-kind">
                {NEWS_LABELS[item.category || "other"]}
              </span>
              <a
                href={/^https?:\/\//i.test(item.url) ? item.url : undefined}
                target="_blank"
                rel="noopener noreferrer"
              >
                {item.title} <ExternalLink size={13} aria-hidden="true" />
              </a>
              <small>{item.source}</small>
            </li>
          ))}
        </ol>
      )}
    </Panel>
  );
}
