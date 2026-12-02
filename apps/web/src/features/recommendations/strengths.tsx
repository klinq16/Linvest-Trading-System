"use client";
import Link from "next/link";
import { CircleAlert, CircleCheck } from "lucide-react";
import { Panel, SectionTitle } from "@/components/ui/common";
import { useApi } from "@/lib/api/client";
import { date } from "@/lib/format";
import { relabelText } from "@/lib/rating";

type Analysis = {
  status: string;
  session?: string;
  financial_period?: string;
  thesis?: string[];
  risks?: string[];
};

/** Strengths and points to watch: the rule-generated thesis and risks of the
 *  saved analysis, each computed from the numbers shown elsewhere on the page. */
export default function Strengths({ ticker }: { ticker: string }) {
  const r = useApi<Analysis>(`/api/v1/stocks/${ticker}/fundamental-recommendation`);
  const d = r.data;
  if (!d || (d.status !== "ready" && d.status !== "stale")) return null;
  const thesis = d.thesis ?? [];
  const risks = d.risks ?? [];
  if (!thesis.length && !risks.length) return null;
  return (
    <Panel className="strengths">
      <SectionTitle
        title="Điểm mạnh và yếu tố cần lưu ý"
        sub={`Sinh theo quy tắc từ số liệu ${d.financial_period ?? ""} và giá ngày ${date(d.session)}, không do AI viết`}
      />
      <div className="strengths-grid">
        <section aria-label="Điểm mạnh">
          <h3>Điểm mạnh</h3>
          {thesis.length ? (
            <ul>
              {thesis.map((t) => (
                <li key={t}>
                  <CircleCheck size={17} aria-hidden="true" className="ok" />
                  <span>{relabelText(t)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="footnote">Chưa có điểm mạnh nổi bật theo các ngưỡng của hệ thống.</p>
          )}
        </section>
        <section aria-label="Yếu tố cần lưu ý">
          <h3>Yếu tố cần lưu ý</h3>
          {risks.length ? (
            <ul>
              {risks.map((t) => (
                <li key={t}>
                  <CircleAlert size={17} aria-hidden="true" className="warn" />
                  <span>{relabelText(t)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="footnote">Không có yếu tố nổi bật cần lưu ý theo các ngưỡng của hệ thống.</p>
          )}
        </section>
      </div>
      <p className="footnote">
        Xem ngưỡng và cách tính ở tab{" "}
        <Link href={`/stock/${ticker}?tab=recommendation`}>Đánh giá</Link>. Công cụ phân tích học thuật, không phải khuyến nghị đầu tư.
      </p>
    </Panel>
  );
}
