"use client";
import { useApi } from "@/lib/api/client";
import type { PeerStats, StockOverview } from "@/lib/api/types";
import { number, percent } from "@/lib/format";
import { isLargeGap, ratingLabel } from "@/lib/rating";
import type { Analysis } from "@/features/recommendations/fundamental";
import type { Risk } from "@/features/risk/risk-card";

const LEVEL: Record<string, string> = { low: "thấp", medium: "trung bình", high: "cao" };

// One shimmering line in place of text that is still loading.
const InlineSkeleton = () => (
  <span className="skeleton-line inline" role="status" aria-label="Đang tải" />
);

// Three short sentences answering the beginner questions, from data already
// shown further down the page. Each states its period; nothing is advised.
export default function QuickRead({
  ticker,
  overview,
}: {
  ticker: string;
  overview: StockOverview;
}) {
  const peers = useApi<PeerStats>(`/api/v1/stocks/${ticker}/peers`);
  const rec = useApi<Analysis>(`/api/v1/stocks/${ticker}/fundamental-recommendation`);
  const risk = useApi<Risk>(`/api/v1/stocks/${ticker}/risk`);

  const first = overview.series[0];
  const last = overview.series.at(-1);
  const roeStat = peers.data?.metrics.find((m) => m.key === "roe");
  const roeMedian = roeStat?.median;
  // Name the group and its size: "median of 6 software firms (1%)" is honest
  // context for FPT, a bare "sector median 1%" reads like a data error.
  const group = peers.data?.name
    ? `${roeStat?.count ?? peers.data.count} DN nhóm ${peers.data.name}`
    : "ngành";
  let business = "Chưa đủ BCTC để tóm tắt.";
  if (last && first && first !== last && first.profit && last.profit) {
    const growth = last.profit / first.profit - 1;
    business = `Lợi nhuận FY${last.year} ${growth >= 0 ? "cao hơn" : "thấp hơn"} FY${first.year} khoảng ${percent(Math.abs(growth))}`;
    if (last.roe != null)
      business +=
        roeMedian != null
          ? `; ROE ${percent(last.roe)} ${last.roe >= roeMedian ? "cao hơn" : "thấp hơn"} trung vị ${group} (${percent(roeMedian)}).`
          : `; ROE ${percent(last.roe)}.`;
    else business += ".";
  }

  const r = rec.data;
  const analysed = r && (r.status === "ready" || r.status === "stale") && r.valuation;
  const price = analysed
    ? `${ratingLabel(r.rating)}: giá ${number(r.price, 0)} so với giá hợp lý cơ sở ${number(r.valuation.target.base, 0)} đ/cp (${r.valuation.upside == null ? "—" : `${r.valuation.upside >= 0 ? "+" : ""}${percent(r.valuation.upside)}`}), độ tin cậy ${r.valuation.confidence?.toLowerCase() ?? "—"}.${isLargeGap(r.valuation.upside) ? " Chênh lệch lớn thường đến từ giả định, cần đọc kỹ phần định giá." : ""}${r.status === "stale" ? " Dữ liệu cũ." : ""}`
    : rec.loading
      ? null
      : "Chưa có bản đánh giá cơ bản cho mã này.";

  const one = risk.data?.windows?.["1y"];
  const riskText = one
    ? `Một năm qua giá dao động ${percent(one.volatility)}/năm (rủi ro ${LEVEL[one.volatility_level ?? ""] ?? "—"}), từng giảm ${percent(one.max_drawdown ? Math.abs(one.max_drawdown.value) : null)} từ đỉnh; rủi ro thanh khoản ${LEVEL[risk.data?.liquidity?.level ?? ""] ?? "—"}.`
    : risk.loading
      ? null
      : "Chưa đủ dữ liệu giá để đánh giá rủi ro.";

  return (
    <section className="quick-read" aria-label="Đọc nhanh">
      <h2>Đọc nhanh {ticker}</h2>
      <dl>
        <div>
          <dt>Làm ăn thế nào?</dt>
          <dd>{business}</dd>
        </div>
        <div>
          <dt>Giá đắt hay rẻ?</dt>
          <dd>{price ?? <InlineSkeleton />}</dd>
        </div>
        <div>
          <dt>Rủi ro gì?</dt>
          <dd>{riskText ?? <InlineSkeleton />}</dd>
        </div>
      </dl>
    </section>
  );
}
