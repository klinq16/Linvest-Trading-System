"use client";
import { ShieldCheck } from "lucide-react";
import ValuationRange from "./valuation-range";
import { MethodsTable, RangeCompare, Simulator } from "./valuation-methods";
import { RatingPill } from "@/components/ui/rating-pill";

import { useState } from "react";
import { useApi } from "@/lib/api/client";
import { date, number, percent } from "@/lib/format";
import {
  Badge,
  Empty,
  Panel,
  SectionTitle,
  State,
} from "@/components/ui/common";
import "./fundamental.css";
import { narrativeEmphasis, narrativeSections } from "./narrative-format";
import ResearchPanel from "./research-panel";
import {
  DISCLAIMER,
  RATING_HINT,
  ratingLabel,
  relabelText,
} from "@/lib/rating";

type Method = {
  key: string;
  label: string;
  values: Record<string, number | null>;
  weight: number;
  inputs: Record<string, string | number>;
  note: string;
};
type Narrative = {
  source: "ai" | "rules";
  status: string;
  text: string;
  created_at: string;
  provider?: string;
  model?: string;
};
export type Analysis = {
  id?: string;
  ticker: string;
  status: string;
  message?: string;
  name: string;
  version: string;
  created_at: string;
  session: string;
  price: number | null;
  financial_period: string;
  rating: string;
  base_rating: string | null;
  reason: string;
  total_score: number | null;
  narrative: Narrative;
  scores: Record<
    string,
    { value: number | null; weight: number; reason: string }
  >;
  valuation: {
    methods: Method[];
    target: Record<string, number | null>;
    upside: number | null;
    confidence: string;
    confidence_reason: string;
    assumptions: Record<string, number | null>;
    skipped: string[];
  };
  thesis: string[];
  risks: string[];
  checks: { status: string; name: string; detail: string }[];
  sources: {
    item: string;
    source: string;
    period?: string;
    as_of?: string;
    note?: string;
    basis?: string;
    mapping?: Record<string, string>;
  }[];
  mapping_notes: string[];
  disclaimer: string;
  peer_comparison: {
    peer_symbols: string[];
    peer_count: number;
    level: string;
    name: string;
  };
};
type History = {
  items: {
    id: string;
    created_at: string;
    session: string;
    rating: string;
    target_price: number | null;
    total_score: number | null;
    price: number | null;
    reason: string;
  }[];
  has_more: boolean;
  offset: number;
};
const LABELS: Record<string, string> = {
  macro: "Vĩ mô",
  sector: "Ngành",
  quality: "Chất lượng",
  growth: "Tăng trưởng",
  valuation: "Định giá",
  technical: "Kỹ thuật",
  sentiment: "Tin tức",
};
const ASSUMPTIONS: Record<string, string> = {
  rf: "Lãi suất phi rủi ro",
  erp: "Phần bù rủi ro",
  beta: "Beta sử dụng",
  beta_used: "Beta sử dụng",
  beta_raw: "Beta ước tính",
  ke: "Chi phí vốn chủ sở hữu",
  ke_capm: "Chi phí vốn theo CAPM (trước mức sàn)",
  ke_floor: "Mức sàn chi phí vốn đang áp dụng",
  wacc: "Chi phí vốn bình quân",
  kd: "Chi phí nợ",
  wd: "Tỷ trọng nợ",
  growth: "Tăng trưởng lợi nhuận",
  terminal_growth: "Tăng trưởng dài hạn",
  bank_ke: "Chi phí vốn ngân hàng (gồm phần bù rủi ro)",
  bank_roe: "ROE ngân hàng",
  bank_g: "Tăng trưởng dài hạn ngân hàng",
  fcff_base: "Dòng tiền FCFF cơ sở",
};
const RATING_CLASS: Record<string, string> = {
  MUA: "buy",
  "KHẢ QUAN": "favorable",
  "NẮM GIỮ": "hold",
  "KÉM KHẢ QUAN": "unfavorable",
  BÁN: "sell",
  "THEO DÕI": "watch",
};
const money = (v: number | null | undefined) =>
  v == null ? "—" : `${number(v, 0)} đ/cp`;

function RatingBadge({
  rating,
  compact = false,
}: {
  rating: string;
  compact?: boolean;
}) {
  return (
    <span
      className={`research-rating ${RATING_CLASS[rating] || "watch"}${compact ? " compact" : ""}`}
      title={RATING_HINT}
    >
      {ratingLabel(rating)}
    </span>
  );
}

function NarrativeView({ d }: { d: Analysis }) {
  const n = d.narrative;
  const pending = ["pending", "attempted"].includes(n.status);
  const explanation: Record<string, string> = {
    disabled:
      "AI chưa được bật khi tạo bản nhận định này. Bật kết nối không tự tạo lại nội dung đã lưu; hiện hiển thị nhận xét bằng quy tắc.",
    unconfigured:
      "Khi tạo bản nhận định này, AI chưa được cấu hình đầy đủ. Hiện hiển thị nhận xét bằng quy tắc đã lưu.",
    provider_error:
      "Dịch vụ AI chưa trả kết quả. Hệ thống dùng nhận xét bằng quy tắc.",
    invalid_output:
      "Nội dung AI chưa đạt kiểm tra bằng chứng. Hệ thống giữ nhận xét bằng quy tắc.",
    stale: "Bản dữ liệu đã cũ; chưa tạo nhận định AI mới.",
  };
  return (
    <Panel>
      <SectionTitle
        title="Nhận định tiếng Việt"
        action={
          <Badge tone={n.source === "ai" ? "blue" : "neutral"}>
            {n.source === "ai" ? "AI diễn giải" : "Nhận xét bằng quy tắc"}
          </Badge>
        }
      />
      <p className="footnote">
        Bản phân tích {date(d.created_at)} · Giá tham chiếu {money(d.price)}{" "}
        ngày {date(d.session)} · {d.financial_period}
      </p>
      {n.source !== "ai" && (
        <p className="research-explanation">
          {pending
            ? "Đang chờ hoàn tất bước diễn giải. Nhận xét bằng quy tắc vẫn sẵn sàng."
            : explanation[n.status] || "Đang dùng nhận xét bằng quy tắc."}
        </p>
      )}
      <div className="research-narrative">
        {narrativeSections(n.text).map((section) => (
          <section
            key={section.title}
            className={`research-narrative-section${section.caveat ? " research-narrative-caveat" : ""}`}
          >
            <h3>{section.title}</h3>
            {section.paragraphs.map((paragraph, i) => {
              const content = narrativeEmphasis(paragraph).map((part, j) =>
                part.strong ? <strong key={j}>{part.text}</strong> : part.text,
              );
              return (
                <p key={i}>{section.caveat ? <em>{content}</em> : content}</p>
              );
            })}
          </section>
        ))}
      </div>
      <p className="footnote">
        {n.source === "ai" && `${n.provider} · ${n.model} · `}Tạo{" "}
        {date(n.created_at)}. AI chỉ diễn giải bằng chứng đã có; điểm, giá mục
        tiêu và xếp hạng do bộ quy tắc quyết định.
      </p>
    </Panel>
  );
}

// Gap to fair value with its sign; neutral colour (green/red is for price moves).
const signedGap = (v: number | null | undefined) =>
  v == null ? "—" : `${v >= 0 ? "+" : "−"}${percent(Math.abs(v))}`;

function AnalysisView({
  d,
  narrativeOnly,
}: {
  d: Analysis;
  narrativeOnly: boolean;
}) {
  return (
    <>
      {d.status === "stale" && (
        <div className="notice" role="status">
          {d.message ||
            "Dữ liệu cũ; đây là kết quả tại thời điểm đã ghi, chưa phải bản đánh giá mới."}
        </div>
      )}
      {!narrativeOnly && (
        <>
          <Panel>
            <SectionTitle
              title="Đánh giá cơ bản"
              sub={`${d.financial_period} · Dữ liệu giá ${date(d.session)}`}
              action={<RatingPill code={d.rating} />}
            />
            <div className="val-metrics">
              <div className="val-metric">
                <span>Giá tham chiếu</span>
                <strong>
                  {number(d.price, 0)} <small>đ/cp</small>
                </strong>
              </div>
              <div className="val-metric">
                <span>Giá trị hợp lý cơ sở</span>
                <strong>
                  {number(d.valuation.target.base, 0)} <small>đ/cp</small>
                </strong>
              </div>
              <div className="val-metric">
                <span>Chênh lệch so với giá tham chiếu</span>
                <strong>{signedGap(d.valuation.upside)}</strong>
                <small>Theo kịch bản cơ sở</small>
              </div>
              <div className="val-metric">
                <span>Điểm cơ bản tổng hợp</span>
                <strong>
                  {d.total_score == null ? "—" : number(d.total_score, 0)}
                  <small>/100</small>
                </strong>
                <progress
                  max={100}
                  value={d.total_score ?? 0}
                  aria-label="Điểm cơ bản tổng hợp"
                />
              </div>
            </div>
            {d.valuation.confidence !== "THẤP" && (
              <section className="val-zone" aria-label="Vùng giá trị hợp lý">
                <h3>Vùng giá trị hợp lý</h3>
                <ValuationRange
                  price={d.price}
                  bear={d.valuation.target.bear}
                  base={d.valuation.target.base}
                  bull={d.valuation.target.bull}
                />
                <ul className="val-scenarios">
                  {(
                    [
                      ["Bi quan", d.valuation.target.bear, false],
                      ["Cơ sở", d.valuation.target.base, true],
                      ["Lạc quan", d.valuation.target.bull, false],
                    ] as [string, number | null, boolean][]
                  ).map(([name, value, base]) => (
                    <li key={name} className={base ? "is-base" : ""}>
                      <span>{name}</span>
                      <b>{number(value, 0)}</b>
                      <small>
                        {value != null && d.price
                          ? `${signedGap(value / d.price - 1)} so với giá`
                          : "—"}
                      </small>
                    </li>
                  ))}
                </ul>
              </section>
            )}
            <div className="val-confidence">
              <ShieldCheck size={20} aria-hidden="true" />
              <div>
                <b>Độ tin cậy định giá</b>
                <p>{d.valuation.confidence_reason}. Đây không phải xác suất sinh lời.</p>
              </div>
              <span className={`conf-badge conf-${(d.valuation.confidence || "").toLowerCase().replace(/\s+/g, "-")}`}>
                {d.valuation.confidence ? d.valuation.confidence.charAt(0) + d.valuation.confidence.slice(1).toLowerCase() : "—"}
              </span>
            </div>
            <p className="val-reason">{relabelText(d.reason)}</p>
            {d.base_rating && d.base_rating !== d.rating && (
              <p className="footnote">
                Mức ban đầu chỉ theo chênh lệch giá: {ratingLabel(d.base_rating)}
                ; điểm thành phần điều chỉnh thành nhãn hiện tại.
              </p>
            )}
            <p className="footnote">
              {RATING_HINT} {DISCLAIMER}
            </p>
          </Panel>
          <div className="research-columns">
            <Panel>
              <SectionTitle title="Điểm thành phần" />
              {Object.entries(d.scores).map(([key, score]) => (
                <div className="research-score" key={key}>
                  <div>
                    <span>{LABELS[key] || key}</span>
                    <strong>
                      {score.value == null ? "N/A" : number(score.value, 0)}
                    </strong>
                    <small>{percent(score.weight)}</small>
                  </div>
                  <progress
                    aria-label={`Điểm ${LABELS[key]}`}
                    max={100}
                    value={score.value ?? 0}
                  />
                  {score.reason && <p className="footnote">{score.reason}</p>}
                </div>
              ))}
              <p className="footnote">
                Nhóm thiếu dữ liệu được loại và chuẩn hóa lại trọng số. Điểm
                không phải xác suất thắng.
              </p>
            </Panel>
            <Panel>
              <SectionTitle title="Luận điểm và rủi ro" />
              <h3>Luận điểm đầu tư</h3>
              <ul className="research-list">
                {d.thesis.length ? (
                  d.thesis.map((t, i) => <li key={i}>{t}</li>)
                ) : (
                  <li>Chưa đủ bằng chứng tạo luận điểm.</li>
                )}
              </ul>
              <h3>Rủi ro cần theo dõi</h3>
              <ul className="research-list">
                {d.risks.map((t, i) => (
                  <li key={i}>{t}</li>
                ))}
              </ul>
            </Panel>
          </div>
        </>
      )}
      {narrativeOnly && d.id ? (
        <ResearchPanel ticker={d.ticker} analysisId={d.id} />
      ) : (
        <NarrativeView d={d} />
      )}
      {!narrativeOnly && (
        <>
          <Panel>
            <SectionTitle
              title="Phương pháp định giá"
              sub={`${d.peer_comparison.name || "Chưa có nhóm so sánh"} · ${d.peer_comparison.peer_count} mã so sánh; loại chính mã đang xem.`}
            />
            <MethodsTable d={d} />
            {!d.valuation.methods.length && (
              <p className="empty-note">Chưa có phương pháp định giá nào đủ dữ liệu cho mã này (thường do thiếu BCTC hoặc giá). Xem mục “Giả định và lý do bỏ qua” bên dưới.</p>
            )}
          </Panel>
          <RangeCompare d={d} />
          <Simulator d={d} />
          <Panel>
            <SectionTitle title="Giả định và lý do bỏ qua" />
            <details>
              <summary>Xem chi tiết giả định</summary>
              <dl className="research-assumptions">
                {Object.entries(d.valuation.assumptions).map(([k, v]) => (
                  <div key={k}>
                    <dt>{ASSUMPTIONS[k] || k}</dt>
                    <dd>
                      {[
                        "rf",
                        "erp",
                        "ke",
                        "ke_capm",
                        "ke_floor",
                        "wacc",
                        "kd",
                        "wd",
                        "growth",
                        "terminal_growth",
                        "bank_ke",
                        "bank_roe",
                        "bank_g",
                      ].includes(k)
                        ? percent(v)
                        : number(v, 4)}
                    </dd>
                  </div>
                ))}
              </dl>
              <ul className="research-list">
                {d.valuation.skipped.map((v, i) => (
                  <li key={i}>{v}</li>
                ))}
              </ul>
            </details>
            {d.valuation.assumptions.ke_floor != null && (
              <p className="footnote">
                Chi phí vốn đang dùng mức sàn{" "}
                {percent(d.valuation.assumptions.ke_floor)} vì công thức CAPM
                chỉ cho {percent(d.valuation.assumptions.ke_capm)}. Mức sàn
                giữ định giá thận trọng khi beta thấp; đây là giả định của hệ
                thống.
              </p>
            )}
            <p className="footnote">
              Mã so sánh:{" "}
              {d.peer_comparison.peer_symbols.join(", ") || "Chưa đủ dữ liệu"}.
              Bội số sử dụng cùng cơ sở FY/TTM.
            </p>
          </Panel>
          <Panel>
            <SectionTitle title="Kiểm tra dữ liệu và nguồn" />
            {d.checks.map((c, i) => (
              <p key={i}>
                <Badge tone={c.status === "PASS" ? "green" : "amber"}>
                  {c.status}
                </Badge>{" "}
                <b>{c.name}</b> — {c.detail}
              </p>
            ))}
            {d.sources.map((s, i) => (
              <details className="research-source" key={i}>
                <summary>
                  {s.item}: {s.source} {s.period || s.as_of || ""}
                </summary>
                <p>{s.note || s.basis}</p>
                {s.mapping && (
                  <dl>
                    {Object.entries(s.mapping).map(([k, v]) => (
                      <div key={k}>
                        <dt>{k}</dt>
                        <dd>{v}</dd>
                      </div>
                    ))}
                  </dl>
                )}
              </details>
            ))}
            {!!d.mapping_notes.length && (
              <details>
                <summary>
                  Cảnh báo ánh xạ số liệu ({d.mapping_notes.length})
                </summary>
                {d.mapping_notes.map((s, i) => (
                  <p key={i} className="footnote">
                    {s}
                  </p>
                ))}
              </details>
            )}
            <p className="footnote">
              Phiên bản {d.version} · Tạo {date(d.created_at)}
            </p>
            <p className="notice">{d.disclaimer}</p>
          </Panel>
        </>
      )}
    </>
  );
}

export default function FundamentalRecommendations({
  ticker,
  narrativeOnly = false,
}: {
  ticker: string;
  narrativeOnly?: boolean;
}) {
  const [selected, setSelected] = useState("");
  const [offset, setOffset] = useState(0);
  const base = `/api/v1/stocks/${encodeURIComponent(ticker)}/fundamental-recommendation`;
  const result = useApi<Analysis>(
    selected ? `${base}/history/${selected}` : base,
    selected ? 0 : 30000,
  );
  const history = useApi<History>(
    narrativeOnly ? null : `${base}/history?limit=10&offset=${offset}`,
    30000,
  );
  const newest = useApi<Analysis>(selected && !narrativeOnly ? base : null);
  const d = result.data;
  return (
    <div className="page-stack research-panel">
      <State error={result.error} loading={result.loading} />
      {d && !d.id && (
        <Panel>
          <Empty title="Chưa có phân tích cơ bản">
            {d.message || "Chờ tác vụ cập nhật dữ liệu và phân tích hoàn tất."}
          </Empty>
        </Panel>
      )}
      {selected && (
        <div className="notice">
          Đang xem bản lịch sử.{" "}
          <button className="button" onClick={() => setSelected("")}>
            Về kết quả mới nhất
          </button>
        </div>
      )}
      {selected && d?.id && newest.data?.id && d.id !== newest.data.id && (
        <Panel>
          <SectionTitle title="So với kết quả mới nhất" />
          <div className="research-table-wrap">
            <table className="research-table">
              <thead>
                <tr>
                  <th>Chỉ tiêu</th>
                  <th>Bản đang xem</th>
                  <th>Mới nhất</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <th>Xếp hạng</th>
                  <td>
                    <RatingBadge rating={d.rating} compact />
                  </td>
                  <td>
                    <RatingBadge rating={newest.data.rating} compact />
                  </td>
                </tr>
                <tr>
                  <th>Điểm</th>
                  <td>{number(d.total_score)}</td>
                  <td>{number(newest.data.total_score)}</td>
                </tr>
                <tr>
                  <th>Giá tham chiếu</th>
                  <td>{money(d.price)}</td>
                  <td>{money(newest.data.price)}</td>
                </tr>
                <tr>
                  <th>Giá mục tiêu</th>
                  <td>{money(d.valuation.target.base)}</td>
                  <td>{money(newest.data.valuation.target.base)}</td>
                </tr>
                <tr>
                  <th>Kỳ BCTC</th>
                  <td>{d.financial_period}</td>
                  <td>{newest.data.financial_period}</td>
                </tr>
                {Object.entries(LABELS).map(([k, label]) => (
                  <tr key={k}>
                    <th>{label}</th>
                    <td>{number(d.scores[k]?.value)}</td>
                    <td>{number(newest.data?.scores[k]?.value)}</td>
                  </tr>
                ))}
                <tr>
                  <th>Lý do</th>
                  <td>{d.reason}</td>
                  <td>{newest.data.reason}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </Panel>
      )}
      {d?.id && <AnalysisView key={d.id} d={d} narrativeOnly={narrativeOnly} />}
      {!narrativeOnly && (
        <Panel>
          <SectionTitle
            title="Lịch sử đánh giá"
            sub="Lưu từ khi triển khai; không tái tạo tín hiệu quá khứ."
          />
          <State error={history.error} loading={history.loading} />
          <div className="research-table-wrap">
            <table className="research-table">
              <thead>
                <tr>
                  <th>Ngày tạo</th>
                  <th>Xếp hạng</th>
                  <th>Điểm</th>
                  <th>Giá mục tiêu</th>
                  <th>Chi tiết</th>
                </tr>
              </thead>
              <tbody>
                {history.data?.items.map((h) => (
                  <tr key={h.id}>
                    <td>{date(h.created_at)}</td>
                    <td>
                      <RatingBadge rating={h.rating} compact />
                    </td>
                    <td>{number(h.total_score, 0)}</td>
                    <td>{money(h.target_price)}</td>
                    <td>
                      <button
                        className="button"
                        aria-pressed={selected === h.id}
                        onClick={() => setSelected(h.id)}
                      >
                        Xem bản phân tích
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!history.loading && history.data?.items.length === 0 && (
            <p className="empty-note">Chưa có bản đánh giá trước đó. Lịch sử sẽ hiện sau lần cập nhật kế tiếp (workflow hằng ngày sau mỗi phiên).</p>
          )}
          <div className="research-pagination">
            <button
              className="button"
              disabled={!offset}
              onClick={() => setOffset((v) => Math.max(0, v - 10))}
            >
              Trang trước
            </button>
            <span>Trang {offset / 10 + 1}</span>
            <button
              className="button"
              disabled={!history.data?.has_more}
              onClick={() => setOffset((v) => v + 10)}
            >
              Trang sau
            </button>
          </div>
        </Panel>
      )}
    </div>
  );
}
