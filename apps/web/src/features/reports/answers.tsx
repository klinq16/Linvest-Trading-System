import { AlertTriangle } from "lucide-react";
import { date, number, percent } from "@/lib/format";
import { NEWS_LABELS } from "@/features/news/news-list";
import { DISCLAIMER, ratingLabel } from "@/lib/rating";
import type { Report } from "./types";

const money = (v: number | null | undefined) =>
  v == null ? "—" : `${number(v, 0)} đ/cp`;

const LEVEL: Record<string, string> = {
  low: "thấp",
  medium: "trung bình",
  high: "cao",
};

// The three beginner questions, answered from data already in the snapshot.
// Every sentence states its period; nothing here is recomputed or advised.
export default function ReportAnswers({ data: d }: { data: Report }) {
  const first = d.summary[0];
  const last = d.summary.at(-1);
  const roe = d.peers.metrics.find((m) => m.key === "roe");
  const business: string[] = [];
  if (first && last && first.profit && last.profit && first !== last) {
    const change = last.profit / first.profit - 1;
    business.push(
      `Lợi nhuận FY${last.year} ${change >= 0 ? "cao hơn" : "thấp hơn"} FY${first.year} khoảng ${percent(Math.abs(change))}.`,
    );
  }
  if (last?.roe != null) {
    business.push(
      roe?.median != null
        ? `ROE FY${last.year} ${percent(last.roe)}, ${last.roe >= roe.median ? "cao hơn" : "thấp hơn"} trung vị ${roe.count} doanh nghiệp cùng ngành (${percent(roe.median)}).`
        : `ROE FY${last.year} ${percent(last.roe)}; chưa đủ 5 doanh nghiệp cùng ngành để so trung vị.`,
    );
  }

  const rec = d.recommendation;
  const price: string[] = [];
  if (d.quote.pe != null || d.quote.pb != null)
    price.push(
      `Theo giá SSI và BCTC năm: P/E ${number(d.quote.pe, 1)}×, P/B ${number(d.quote.pb, 2)}×.`,
    );
  if (rec?.id && rec.valuation) {
    const t = rec.valuation.target;
    price.push(
      `Giá hợp lý ước tính: bi quan ${money(t.bear)}, cơ sở ${money(t.base)}, lạc quan ${money(t.bull)} (chênh lệch cơ sở ${percent(rec.valuation.upside)}).`,
    );
    price.push(`Tóm tắt: ${ratingLabel(rec.rating)}.`);
  } else {
    price.push(
      "Chưa có bản đánh giá cơ bản đã lưu cho mã này nên chưa có giá hợp lý ước tính.",
    );
  }

  const risk = d.risk;
  const one = risk?.windows?.["1y"];
  const riskLines: string[] = [];
  if (risk?.state === "ready" && one) {
    riskLines.push(
      `Trong ${one.sessions} phiên gần nhất: dao động ${percent(one.volatility)}/năm (VN-Index ${percent(one.benchmark_volatility)}), giảm sâu nhất ${percent(one.max_drawdown?.value)} từ đỉnh.`,
    );
    if (risk.liquidity?.value != null)
      riskLines.push(
        `Giá trị khớp trung bình ${number(risk.liquidity.value / 1e9, 1)} tỷ đồng/phiên, rủi ro thanh khoản ${LEVEL[risk.liquidity.level ?? ""] ?? "—"}.`,
      );
    if (risk.adjustment_flags?.length)
      riskLines.push(
        "Có phiên vượt biên độ sàn, nghi giá chưa điều chỉnh quyền: các số trên có thể bị phóng đại.",
      );
  } else {
    riskLines.push(
      risk?.note ||
        "Bản chụp này chưa có chỉ số rủi ro (tạo trước khi có tính năng, hoặc thiếu giá SSI).",
    );
  }

  // Up to 2 stored headlines per question, newest first, with date and source.
  const headline = (kinds: string[]) =>
    d.news
      .filter((n) => kinds.includes(n.category || "other"))
      .slice(0, 2)
      .map(
        (n) =>
          `Tin ${NEWS_LABELS[n.category || "other"]?.toLowerCase()} (${n.source}, ${date(n.published_at)}): ${n.title}`,
      );
  const blocks = [
    {
      q: "Doanh nghiệp làm ăn thế nào?",
      lines: [...business, ...headline(["earnings", "business"])],
    },
    { q: "Giá hiện tại đắt hay rẻ?", lines: price },
    {
      q: "Mua vào có rủi ro gì?",
      lines: [...riskLines, ...headline(["legal", "insider"])],
    },
  ];
  return (
    <section className="report-answers" aria-label="Tóm tắt ba câu hỏi">
      <p className="report-disclaimer">
        <AlertTriangle size={14} aria-hidden="true" /> {DISCLAIMER} Nhãn tóm
        tắt là bản mô tả có giải thích, không phải lời khuyên mua/bán.
      </p>
      <div className="report-answer-grid">
        {blocks.map((b) => (
          <div key={b.q}>
            <h3>{b.q}</h3>
            {b.lines.length ? (
              <ul>
                {b.lines.map((l) => (
                  <li key={l}>{l}</li>
                ))}
              </ul>
            ) : (
              <p>Chưa đủ dữ liệu trong bộ đã nhập.</p>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}
