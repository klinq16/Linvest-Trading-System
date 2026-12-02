import { date, number, percent } from "@/lib/format";
import type { Report } from "./types";
import { RATING_HINT, ratingLabel } from "@/lib/rating";

const labels: Record<string, string> = {
  macro: "Vĩ mô",
  sector: "Ngành",
  quality: "Chất lượng",
  growth: "Tăng trưởng",
  valuation: "Định giá",
  technical: "Kỹ thuật",
  sentiment: "Tin tức",
};
const ratings: Record<string, string> = {
  MUA: "buy",
  "KHẢ QUAN": "favorable",
  "NẮM GIỮ": "hold",
  "KÉM KHẢ QUAN": "unfavorable",
  BÁN: "sell",
  "THEO DÕI": "watch",
};
const money = (v: number | null | undefined) =>
  v == null ? "—" : `${number(v, 0)} đ/cp`;

export default function ReportRecommendation({
  data: d,
  showNarrative = true,
}: {
  data: Report["recommendation"];
  showNarrative?: boolean;
}) {
  if (!d?.id)
    return (
      <div className="report-empty">
        <strong>Chưa có bản đánh giá đã lưu cho mã này</strong>
        <p>
          {d?.message ||
            "Bản chụp này chưa có dữ liệu đánh giá cơ bản. Tạo báo cáo mới sau khi tác vụ phân tích hoàn tất."}
        </p>
        <p>Không tự tính điểm, giá hợp lý hoặc nhãn khi xuất PDF.</p>
      </div>
    );
  const v = d.valuation;
  return (
    <>
      <div className="report-recommendation-summary">
        <span
          className={`report-rating ${ratings[d.rating] || "watch"}`}
          title={RATING_HINT}
        >
          {ratingLabel(d.rating)}
        </span>
        <div>
          <span>Điểm tổng hợp</span>
          <strong>{number(d.total_score)}/100</strong>
        </div>
        <div>
          <span>Mục tiêu cơ sở</span>
          <strong>{money(v?.target.base)}</strong>
        </div>
        <div>
          <span>Chênh lệch cơ sở</span>
          <strong>{percent(v?.upside)}</strong>
        </div>
      </div>
      <p className="report-caption">
        Phân tích {date(d.created_at)} · {d.financial_period} · Giá tham chiếu{" "}
        {money(d.price)} ngày {date(d.session)}. Giá mục tiêu và upside thuộc
        bản phân tích này; giá ở đầu báo cáo có thể khác phiên.
      </p>
      {(d.status !== "ready" || d.message) && (
        <p className="report-recommendation-notice">
          {d.message ||
            `Trạng thái dữ liệu: ${d.status}. Đọc cùng các giới hạn của bản phân tích.`}
        </p>
      )}
      <p>{d.reason}</p>
      {v && (
        <>
          <div className="report-scenarios">
            {(["bear", "base", "bull"] as const).map((k, i) => (
              <div key={k}>
                <span>{["Bi quan", "Cơ sở", "Lạc quan"][i]}</span>
                <strong>{money(v.target[k])}</strong>
              </div>
            ))}
          </div>
          <p className="report-caption">
            Độ tin cậy định giá: {v.confidence} · {v.confidence_reason}
          </p>
        </>
      )}
      {d.scores && (
        <div className="report-score-list">
          {Object.entries(d.scores).map(([key, s]) => (
            <div key={key}>
              <span>{labels[key] || key}</span>
              <strong>{s.value == null ? "N/A" : number(s.value)}</strong>
              <div className="report-score-track">
                <span
                  style={{
                    width: `${Math.max(0, Math.min(100, s.value ?? 0))}%`,
                  }}
                />
              </div>
              <small>Trọng số {percent(s.weight)}</small>
            </div>
          ))}
        </div>
      )}
      <div className="report-thesis-grid">
        <div>
          <h3>Luận điểm đầu tư</h3>
          <ul>
            {d.thesis?.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
        </div>
        <div>
          <h3>Rủi ro cần theo dõi</h3>
          <ul>
            {d.risks?.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
        </div>
      </div>
      {showNarrative && d.narrative?.text && (
        <div className="report-narrative">
          <h3>
            Nhận định tiếng Việt ·{" "}
            {d.narrative.source === "ai"
              ? "AI diễn giải"
              : "Nhận xét bằng quy tắc"}
          </h3>
          {d.narrative.text.split(/\n\s*\n/).map((p, i) => (
            <p key={i}>{p}</p>
          ))}
        </div>
      )}
      {!!v?.methods.length && (
        <>
          <h3>Cơ sở giá mục tiêu của hệ thống</h3>
          <div className="report-table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Phương pháp</th>
                  <th>Bi quan</th>
                  <th>Cơ sở</th>
                  <th>Lạc quan</th>
                  <th>Trọng số</th>
                </tr>
              </thead>
              <tbody>
                {v.methods.map((m) => (
                  <tr key={m.key}>
                    <th scope="row">{m.label}</th>
                    {["bear", "base", "bull"].map((k) => (
                      <td key={k}>{money(m.values[k])}</td>
                    ))}
                    <td>{percent(m.weight)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
      {!!v?.skipped.length && (
        <p className="report-caption">
          Phương pháp chưa dùng: {v.skipped.join(" · ")}
        </p>
      )}
      <p className="report-caption">
        Nhóm thiếu dữ liệu được loại và chuẩn hóa lại trọng số. Điểm không phải
        xác suất thắng. AI chỉ diễn giải; điểm, giá mục tiêu và nhãn do bộ quy
        tắc quyết định. Bản phân tích {d.id} · {d.version}.
      </p>
      <p className="report-caption">{d.disclaimer}</p>
    </>
  );
}
