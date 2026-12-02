"use client";
import Link from "next/link";
import { useApi } from "@/lib/api/client";
import { date, number, percent } from "@/lib/format";
import { LARGE_GAP_NOTE, isLargeGap } from "@/lib/rating";
import { RatingPill } from "@/components/ui/rating-pill";
import ValuationRange from "./valuation-range";
import { Panel, State, Term } from "@/components/ui/common";
import type { Analysis } from "./fundamental";

const money = (v: number | null | undefined) =>
  v == null ? "—" : `${number(v, 0)} đ/cp`;

// One-glance answer to "is the price expensive or cheap?" from the saved
// fundamental analysis; details stay in the Đánh giá tab.
export default function ValuationSnapshot({ ticker }: { ticker: string }) {
  const r = useApi<Analysis>(`/api/v1/stocks/${ticker}/fundamental-recommendation`);
  const d = r.data;
  const ready = d && (d.status === "ready" || d.status === "stale") && d.valuation;
  const lowConfidence = ready && d.valuation.confidence === "THẤP";
  return (
    <Panel>
      <State error={r.error} loading={r.loading} />
      {d && !ready && (
        <p className="page-purpose">
          Chưa có bản đánh giá cơ bản cho mã này. {d.message ?? ""}
        </p>
      )}
      {ready && (
        <>
          <div className="research-summary">
            <div>
              <span>Tóm tắt</span>
              <strong>
                <RatingPill code={d.rating} />
              </strong>
            </div>
            <div>
              <span>Giá tham chiếu</span>
              <strong>{money(d.price)}</strong>
            </div>
            <div>
              <span>Giá hợp lý · cơ sở</span>
              <strong>{money(d.valuation.target.base)}</strong>
            </div>
            <div>
              <span>
                <Term k="upside">Chênh lệch</Term>
              </span>
              <strong>
                {lowConfidence ? (
                  <span className="muted">Chưa đủ căn cứ</span>
                ) : (
                  <span className="gap-value">
                    {d.valuation.upside == null
                      ? "—"
                      : `${d.valuation.upside >= 0 ? "+" : "−"}${percent(Math.abs(d.valuation.upside))}`}
                  </span>
                )}
              </strong>
            </div>
          </div>
          {lowConfidence && (
            <p className="footnote" role="note">
              Độ tin cậy định giá thấp
              {d.valuation.confidence_reason
                ? ` (${d.valuation.confidence_reason})`
                : ""}
              . Mức chênh lệch {percent(d.valuation.upside)} chỉ để tham khảo,
              không đủ để kết luận giá đắt hay rẻ.
            </p>
          )}
          {!lowConfidence && (
            <ValuationRange
              price={d.price}
              bear={d.valuation.target.bear}
              base={d.valuation.target.base}
              bull={d.valuation.target.bull}
            />
          )}
          {!lowConfidence && isLargeGap(d.valuation.upside) && (
            <p className="footnote" role="note">
              {LARGE_GAP_NOTE}
            </p>
          )}
          <p className="footnote">
            Độ tin cậy{" "}
            {d.valuation.confidence?.toLowerCase() || "—"} ·{" "}
            {d.financial_period} · giá ngày {date(d.session)}
            {d.status === "stale" ? " · dữ liệu cũ" : ""}.{" "}
            <Link className="text-link" href={`/stock/${ticker}?tab=recommendation`}>
              Xem phương pháp và lý do
            </Link>
          </p>
        </>
      )}
    </Panel>
  );
}
