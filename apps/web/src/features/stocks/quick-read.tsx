"use client";
import { useApi } from "@/lib/api/client";
import type { PeerStats, StockOverview } from "@/lib/api/types";
import { number, percent } from "@/lib/format";
import { ratingLabel } from "@/lib/rating";
import type { Analysis } from "@/features/recommendations/fundamental";
import type { Risk } from "@/features/risk/risk-card";

const LEVEL: Record<string, string> = { low: "thấp", medium: "trung bình", high: "cao" };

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
  const roeMedian = peers.data?.metrics.find((m) => m.key === "roe")?.median;
  let business = "Chưa đủ BCTC để tóm tắt.";
  if (last && first && first !== last && first.profit && last.profit) {
    const growth = last.profit / first.profit - 1;
    business = `Lợi nhuận FY${last.year} ${growth >= 0 ? "cao hơn" : "thấp hơn"} FY${first.year} khoảng ${percent(Math.abs(growth))}`;
    if (last.roe != null)
      business +=
        roeMedian != null
          ? `; ROE ${percent(last.roe)} ${last.roe >= roeMedian ? "cao hơn" : "thấp hơn"} trung vị ngành (${percent(roeMedian)}).`
          : `; ROE ${percent(last.roe)}.`;
    else business += ".";
  }

  const r = rec.data;
  const analysed = r && (r.status === "ready" || r.status === "stale") && r.valuation;
  const price = analysed
    ? `${ratingLabel(r.rating)}: giá ${number(r.price, 0)} so với giá hợp lý cơ sở ${number(r.valuation.target.base, 0)} đ/cp (${r.valuation.upside == null ? "—" : `${r.valuation.upside >= 0 ? "+" : ""}${percent(r.valuation.upside)}`}), độ tin cậy ${r.valuation.confidence?.toLowerCase() ?? "—"}.`
    : rec.loading
      ? "Đang tải…"
      : "Chưa có bản đánh giá cơ bản cho mã này.";

  const one = risk.data?.windows?.["1y"];
  const riskText = one
    ? `Một năm qua giá dao động ${percent(one.volatility)}/năm (rủi ro ${LEVEL[one.volatility_level ?? ""] ?? "—"}), từng giảm ${percent(one.max_drawdown ? Math.abs(one.max_drawdown.value) : null)} từ đỉnh; thanh khoản ${LEVEL[risk.data?.liquidity?.level ?? ""] ?? "—"} về rủi ro.`
    : risk.loading
      ? "Đang tải…"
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
          <dd>{price}</dd>
        </div>
        <div>
          <dt>Rủi ro gì?</dt>
          <dd>{riskText}</dd>
        </div>
      </dl>
    </section>
  );
}
