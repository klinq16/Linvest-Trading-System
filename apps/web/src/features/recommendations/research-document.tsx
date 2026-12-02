import { date, number, percent } from "@/lib/format";
import { narrativeEmphasis } from "./narrative-format";
import type { ResearchChart, ResearchReport } from "./research-types";
import "./research-document.css";
import { RATING_HINT, ratingLabel } from "@/lib/rating";

function Figure({ chart, prefix }: { chart: ResearchChart; prefix: string }) {
  const colors = ["#315be8", "#087c68", "#bd7813"];
  return (
    <figure className="deep-figure">
      <figcaption>
        <strong>{chart.title}</strong>
        <span>{chart.unit}</span>
      </figcaption>
      {chart.series.map((series, si) => {
        const values = series.points.map((p) => p.value);
        if (chart.reference != null) values.push(chart.reference);
        const low = Math.min(0, ...values),
          high = Math.max(0, ...values);
        const span = high - low || 1;
        const y = (v: number) => 140 - ((v - low) / span) * 104;
        const band = 540 / Math.max(series.points.length, 1);
        const titleId = `${prefix}-${chart.key}-${si}`;
        return (
          <div className="deep-chart-series" key={series.name}>
            <p>{series.name}</p>
            <svg viewBox="0 0 640 180" role="img" aria-labelledby={titleId}>
              <title id={titleId}>
                {chart.title}: {series.name}.{" "}
                {series.points
                  .map((p) => `${p.label}: ${number(p.value)} ${chart.unit}`)
                  .join("; ")}
              </title>
              <line x1="72" x2="618" y1={y(0)} y2={y(0)} stroke="#b9c5d3" />
              <text x="64" y="40" textAnchor="end" className="deep-axis">
                {number(high, high > 1000 ? 0 : 1)}
              </text>
              <text x="64" y="144" textAnchor="end" className="deep-axis">
                {number(low, low < -1000 ? 0 : 1)}
              </text>
              {series.points.map((p, i) => {
                const x = 78 + band * i,
                  top = Math.min(y(0), y(p.value));
                return (
                  <g key={p.label}>
                    <rect
                      x={x + band * 0.19}
                      width={band * 0.52}
                      y={top}
                      height={Math.max(1, Math.abs(y(0) - y(p.value)))}
                      rx="3"
                      fill={
                        p.value < 0 ? "#bd4054" : colors[si % colors.length]
                      }
                    />
                    <text
                      x={x + band * 0.45}
                      y={p.value >= 0 ? top - 7 : y(p.value) + 13}
                      textAnchor="middle"
                      className="deep-value"
                    >
                      {number(p.value, chart.unit === "đ/cp" ? 0 : 1)}
                    </text>
                    <text
                      x={x + band * 0.45}
                      y="168"
                      textAnchor="middle"
                      className="deep-axis"
                      textLength={Math.min(p.label.length * 6, band - 10)}
                      lengthAdjust="spacingAndGlyphs"
                    >
                      {p.label}
                    </text>
                  </g>
                );
              })}
              {chart.reference != null && (
                <g>
                  <line
                    x1="72"
                    x2="618"
                    y1={y(chart.reference)}
                    y2={y(chart.reference)}
                    stroke="#bd7813"
                    strokeDasharray="6 4"
                    strokeWidth="2"
                  />
                  <text x="614" y="17" textAnchor="end" className="deep-axis">
                    Giá tham chiếu: {number(chart.reference, 0)} đ/cp
                  </text>
                </g>
              )}
            </svg>
          </div>
        );
      })}
      <p className="deep-caption">{chart.note}</p>
      <details className="deep-chart-data">
        <summary>Xem số liệu biểu đồ</summary>
        {chart.series.map((series) => (
          <table key={series.name}>
            <caption>
              {series.name} · {chart.unit}
            </caption>
            <thead>
              <tr>
                <th scope="col">Kỳ / chỉ tiêu</th>
                <th scope="col">Giá trị</th>
              </tr>
            </thead>
            <tbody>
              {series.points.map((p) => (
                <tr key={p.label}>
                  <th scope="row">{p.label}</th>
                  <td>{number(p.value, chart.unit === "đ/cp" ? 0 : 2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ))}
      </details>
    </figure>
  );
}

export default function ResearchDocument({
  report: r,
  print = false,
}: {
  report: ResearchReport;
  print?: boolean;
}) {
  const s = r.evidence.summary;
  const prefix = `research-${r.id || r.analysis_id}`;
  const ratings: Record<string, string> = {
    MUA: "buy",
    "KHẢ QUAN": "favorable",
    "NẮM GIỮ": "hold",
    "KÉM KHẢ QUAN": "unfavorable",
    BÁN: "sell",
    "THEO DÕI": "watch",
  };
  return (
    <article className={`deep-report${print ? " deep-report-print" : ""}`}>
      <div className="deep-report-heading">
        <div>
          <span className="deep-kicker">Hồ sơ phân tích · {r.ticker}</span>
          <h2>Nhận định phân tích chuyên sâu</h2>
        </div>
        <span className={`deep-source ${r.source === "ai" ? "is-ai" : ""}`}>
          {r.source === "ai" ? "AI diễn giải" : "Nhận xét bằng quy tắc"}
        </span>
      </div>
      <p className="deep-caption">
        BCTC {s.period || "chưa xác định"} · Giá tham chiếu ngày{" "}
        {date(s.session)}
        {r.created_at ? ` · Tạo ${date(r.created_at)}` : ""}
        {r.source === "ai" && r.word_count
          ? ` · ${number(r.word_count, 0)} từ`
          : ""}
      </p>
      <div className="deep-summary">
        <div>
          <span>Đánh giá tóm tắt</span>
          <strong
            className={`deep-rating ${ratings[s.rating] || "watch"}`}
            title={RATING_HINT}
          >
            {ratingLabel(s.rating)}
          </strong>
        </div>
        <div>
          <span>Điểm tổng hợp</span>
          <strong>{number(s.score, 0)}/100</strong>
        </div>
        <div>
          <span>Giá tham chiếu</span>
          <strong>{number(s.price, 0)} đ/cp</strong>
        </div>
        <div>
          <span>Mục tiêu cơ sở</span>
          <strong>{number(s.target, 0)} đ/cp</strong>
        </div>
        <div>
          <span>Chênh lệch cơ sở</span>
          <strong
            className={s.upside != null && s.upside < 0 ? "deep-negative" : ""}
          >
            {percent(s.upside)}
          </strong>
        </div>
      </div>
      <nav className="deep-toc" aria-label="Mục lục nhận định chuyên sâu">
        {r.sections.map((section, i) => (
          <a key={section.key} href={`#${prefix}-${section.key}`}>
            {i + 1}. {section.title}
          </a>
        ))}
      </nav>
      {r.sections.map((section, i) => (
        <section
          className={`deep-section deep-section-${section.key}`}
          key={section.key}
          id={`${prefix}-${section.key}`}
        >
          <h3>
            <span>{String(i + 1).padStart(2, "0")}</span>
            {section.title}
          </h3>
          <div className="deep-prose">
            {section.paragraphs.map((p, j) => {
              const readable = p.text.replace(
                /trên thang Thang điểm tối đa /g,
                "trên thang ",
              );
              const content = narrativeEmphasis(readable).map((part, k) =>
                part.strong ? <strong key={k}>{part.text}</strong> : part.text,
              );
              return (
                <div className="deep-paragraph" key={j}>
                  <p>
                    {section.key === "limitations" ? (
                      <em>{content}</em>
                    ) : (
                      content
                    )}
                  </p>
                  {!!p.evidence_ids.length && (
                    <details className="deep-evidence">
                      <summary>Dữ kiện đối chiếu</summary>
                      <dl>
                        {p.evidence_ids.map((id) => {
                          const f = r.evidence.facts[id];
                          return f ? (
                            <div key={id} className={`evidence-${f.tone}`}>
                              <dt>
                                {f.label}
                                {f.period ? ` · ${f.period}` : ""}
                              </dt>
                              <dd>
                                <strong>{f.display}</strong>
                                <small>{f.source}</small>
                              </dd>
                            </div>
                          ) : null;
                        })}
                      </dl>
                    </details>
                  )}
                </div>
              );
            })}
          </div>
          {r.evidence.charts
            .filter((c) => c.key === section.key)
            .map((c) => (
              <Figure chart={c} key={c.key} prefix={prefix} />
            ))}
        </section>
      ))}
      <footer className="deep-report-footer">
        <h3>Nguồn và cách đọc</h3>
        <ul>
          {r.evidence.sources.map((source, i) => (
            <li key={i}>
              <strong>{source.item}:</strong> {source.source}
              {source.period ? ` · ${source.period}` : ""}
              {source.as_of ? ` · ${source.as_of}` : ""}
              {source.note ? ` — ${source.note}` : ""}
            </li>
          ))}
        </ul>
        <p>
          <em>
            AI chỉ diễn giải bằng chứng đã có. Điểm, giá mục tiêu và xếp hạng do
            bộ quy tắc quyết định. Các kịch bản là ước tính theo giả định; không
            phải cam kết lợi nhuận.
          </em>
        </p>
        {r.source === "ai" && (
          <small>
            OpenAI · {r.model} · {r.version}
          </small>
        )}
      </footer>
    </article>
  );
}
