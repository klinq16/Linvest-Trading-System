"use client";
import { useState } from "react";
import Link from "next/link";
import { useApi } from "@/lib/api/client";
import { date, number, percent } from "@/lib/format";
import { Badge, Panel, State } from "@/components/ui/common";
import "./panel.css";
import RuleRecommendations from "./rules";
import FundamentalRecommendations from "./fundamental";

type Recommendation = {
  ticker: string;
  status: string;
  message?: string;
  version: string | null;
  session: string | null;
  signal: string;
  probability: number | null;
  score: number | null;
  threshold?: number;
  stale: boolean;
  disclaimer: string;
  liquid?: boolean;
  evaluation_available?: boolean;
  candidate?: {
    version: string;
    status: string;
    evaluation_available: boolean;
    blocking_reasons?: string[];
    coverage?: { banks: number; as_of?: string };
  };
  factors: { feature: string; value: number; influence: number }[];
  simulation?: {
    holding: boolean;
    entry_session: string | null;
    holding_sessions: number;
    exit_pending: boolean;
  };
};
type Evaluation = {
  blocking_reasons?: string[];
  costs?: { fee: number; tax: number; slippage: number };
  version: string;
  family?: string;
  test_start?: string;
  test_end?: string;
  serving_ready?: boolean;
  evaluation?: {
    brier: number;
    baseline_brier: number;
    auc: number | null;
    calibration_error: number;
    samples: number;
  };
  validation?: Record<string, { brier: number; baseline_brier: number }>;
  backtests?: Record<
    string,
    {
      return: number;
      cagr: number;
      sharpe: number;
      max_drawdown: number;
      trades?: number;
      win_rate?: number | null;
      open_positions?: number;
    }
  >;
};
const labels: Record<string, string> = {
  price_ema29: "Giá so với EMA29",
  price_ema50: "Giá so với EMA50",
  ema_spread: "EMA29 so với EMA50",
  ema_slope5: "Độ dốc EMA29",
  rsi14: "RSI14",
  macd_pct: "MACD / giá",
  macd_signal_pct: "Tín hiệu MACD / giá",
  ret5: "Hiệu suất 5 phiên",
  ret10: "Hiệu suất 10 phiên",
  ret20: "Hiệu suất 20 phiên",
  ret60: "Hiệu suất 60 phiên",
  atr_pct: "ATR / giá",
  volatility20: "Biến động 20 phiên",
  drawdown60: "Giảm từ đỉnh 60 phiên",
  volume_ratio: "Khối lượng / trung bình 20 phiên trước",
  adv20: "GTGD trung bình 20 phiên",
  market_ret20: "VN-Index 20 phiên",
  market_ema50: "VN-Index so với EMA50",
  relative_ret20: "Hiệu suất so với VN-Index",
};

function EvaluationPanel({ version }: { version: string }) {
  const result = useApi<Evaluation>(`/api/v1/models/${version}/evaluation`);
  const d = result.data;
  return (
    <Panel>
      <h2>Kiểm chứng ngoài mẫu</h2>
      <State error={result.error} loading={result.loading} />
      {d && (
        <>
          <p className="footnote">
            {d.family} · {date(d.test_start)} – {date(d.test_end)} · {d.version}
          </p>
          {!d.serving_ready && (
            <div className="notice">
              Chưa đủ điều kiện kích hoạt:{" "}
              {d.blocking_reasons?.join(" ") || "Model còn cần kiểm chứng."}
            </div>
          )}
          {d.evaluation ? (
            <>
              <dl className="recommend-metrics">
                <div>
                  <dt>Brier · thấp hơn tốt hơn</dt>
                  <dd>{number(d.evaluation.brier, 4)}</dd>
                </div>
                <div>
                  <dt>Brier mức đoán cơ sở</dt>
                  <dd>{number(d.evaluation.baseline_brier, 4)}</dd>
                </div>
                <div>
                  <dt>AUC</dt>
                  <dd>{number(d.evaluation.auc, 3)}</dd>
                </div>
                <div>
                  <dt>Số mẫu kiểm tra</dt>
                  <dd>{number(d.evaluation.samples)}</dd>
                </div>
              </dl>
              {d.validation && (
                <p className="footnote">
                  Brier kiểm định:{" "}
                  {Object.entries(d.validation)
                    .map(
                      ([name, value]) => `${name}: ${number(value.brier, 4)}`,
                    )
                    .join(" · ")}
                  . Chọn model bằng kiểm định; tập kiểm tra cuối không dùng để
                  chọn lại.
                </p>
              )}
              <div className="recommend-table">
                <table>
                  <thead>
                    <tr>
                      <th>Chiến lược</th>
                      <th>Lợi suất</th>
                      <th>Sharpe</th>
                      <th>Sụt giảm lớn nhất</th>
                      <th>Lượt thoát</th>
                    </tr>
                  </thead>
                  <tbody>
                    {Object.entries(d.backtests ?? {}).map(([name, value]) => (
                      <tr key={name}>
                        <td>
                          {{
                            model: "Model 20 phiên",
                            buy_hold: "Mua và giữ",
                            rule: "Quy tắc xu hướng",
                            double_cost: "Model · chi phí ×2",
                            vnindex: "VN-Index (chỉ số giá)",
                          }[name] ?? name}
                        </td>
                        <td>{percent(value.return)}</td>
                        <td>{number(value.sharpe, 2)}</td>
                        <td>{percent(value.max_drawdown)}</td>
                        <td>{value.trades ?? "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="footnote">
                Vốn chia đều theo mã, giữ vị thế tối đa 20 phiên, không tái phân
                bổ giữa mã. Phí mỗi chiều{" "}
                {number((d.costs?.fee ?? 0.00125) * 100, 3)}%, thuế bán{" "}
                {number((d.costs?.tax ?? 0.001) * 100, 3)}%, trượt giá mỗi chiều{" "}
                {number((d.costs?.slippage ?? 0.001) * 100, 3)}%. Vị thế chưa
                thoát cuối kỳ được định giá theo nến cuối, chưa tính chi phí
                thoát giả định. Mẫu theo ngày chồng lấn và các ngân hàng có
                tương quan; số mẫu không phải số thử nghiệm độc lập.
              </p>
            </>
          ) : (
            <p>Chưa đủ dữ liệu để tạo kết quả kiểm chứng.</p>
          )}
        </>
      )}
    </Panel>
  );
}

function MLRecommendationPanel({ ticker }: { ticker: string }) {
  const result = useApi<Recommendation>(
    `/api/v1/stocks/${ticker}/recommendation`,
  );
  const [showEvaluation, setShowEvaluation] = useState(false);
  const d = result.data;
  const version = d?.version ?? d?.candidate?.version;
  const canEvaluate =
    d?.evaluation_available || d?.candidate?.evaluation_available;
  return (
    <>
      <Panel>
        <div className="recommend-heading">
          <div>
            <h2>Tín hiệu mô hình thử nghiệm</h2>
            <p className="footnote">
              Nhóm ngân hàng · Kỳ dự đoán 20 phiên · Cập nhật sau phiên
            </p>
          </div>
          <Badge tone="amber">Nghiên cứu học thuật</Badge>
        </div>
        <State error={result.error} loading={result.loading} />
        {d && (
          <>
            <div
              className={`recommend-verdict ${d.status === "ready" && d.signal === "buy" ? "positive" : ""}`}
            >
              <h3>
                {d.status === "ready"
                  ? d.signal === "buy"
                    ? "Có tín hiệu mua thử nghiệm"
                    : "Chờ"
                  : d.stale
                    ? "Tạm dừng tín hiệu · dữ liệu cũ"
                    : d.status === "no_active_model"
                      ? "Model ML chưa đạt tiêu chí khuyến nghị"
                      : "Chưa đủ dữ liệu để khuyến nghị"}
              </h3>
              <p>
                {d.message ||
                  "Điều kiện model được kết hợp với bộ lọc thanh khoản. Tín hiệu không thực hiện giao dịch tự động."}
              </p>
            </div>
            {d.session && (
              <dl className="recommend-metrics">
                <div>
                  <dt>Phiên dữ liệu</dt>
                  <dd>{date(d.session)}</dd>
                </div>
                <div>
                  <dt>
                    {d.probability !== null
                      ? "Xác suất có lãi sau chi phí"
                      : "Điểm model · không phải xác suất"}
                  </dt>
                  <dd>
                    {d.probability !== null
                      ? percent(d.probability)
                      : number(d.score, 1)}
                  </dd>
                </div>
                <div>
                  <dt>Thanh khoản TB20 ≥ 5 tỷ</dt>
                  <dd>{d.liquid ? "Đạt" : "Chưa đạt"}</dd>
                </div>
                <div>
                  <dt>Phiên bản</dt>
                  <dd className="recommend-version">{d.version}</dd>
                </div>
              </dl>
            )}
            {d.simulation?.holding && (
              <div className="recommend-verdict">
                <h3>
                  {d.simulation.holding_sessions >= 20
                    ? "Có tín hiệu bán thử nghiệm"
                    : "Tiếp tục giữ · danh mục mô phỏng"}
                </h3>
                <p>
                  Mô phỏng mua ngày {date(d.simulation.entry_session)}, đã giữ{" "}
                  {d.simulation.holding_sessions} phiên. Quy tắc thoát sau 20
                  phiên; đây không phải vị thế thực tế của bạn.
                </p>
              </div>
            )}
            {d.candidate && (
              <p>
                Đã kiểm tra dữ liệu: {d.candidate.coverage?.banks ?? 0} ngân
                hàng đạt độ phủ yêu cầu.{" "}
                {d.candidate.evaluation_available
                  ? "Có báo cáo ứng viên; chưa kích hoạt phục vụ."
                  : "Cần ít nhất 10 ngân hàng và lịch sử chung tối thiểu 4 năm để huấn luyện."}
              </p>
            )}
            {d.candidate?.blocking_reasons?.map((reason) => (
              <p className="notice" key={reason}>
                {reason}
              </p>
            ))}
            {d.factors.length > 0 && (
              <>
                <h3>Yếu tố ảnh hưởng đến model</h3>
                <ul className="recommend-factors">
                  {d.factors.map((f) => (
                    <li key={f.feature}>
                      <span>{labels[f.feature] ?? f.feature}</span>
                      <strong>
                        {f.influence >= 0 ? "Tăng" : "Giảm"} điểm dự đoán
                      </strong>
                    </li>
                  ))}
                </ul>
                <p className="footnote">
                  So sánh với trường hợp thay từng đầu vào bằng trung vị huấn
                  luyện. Các yếu tố có thể tương quan; đây không phải quan hệ
                  nhân quả hay phần đóng góp cộng được.
                </p>
              </>
            )}
            <p className="footnote">
              Nếu đang nắm giữ, cần xem ngày mua và quy tắc thoát vị thế riêng.
              Điểm thấp không tự đồng nghĩa với tín hiệu bán.
            </p>
            <div className="notice">{d.disclaimer}</div>
            {version && canEvaluate && (
              <button
                type="button"
                className="recommend-toggle"
                onClick={() => setShowEvaluation((v) => !v)}
                aria-expanded={showEvaluation}
              >
                {showEvaluation
                  ? "Ẩn kết quả kiểm chứng"
                  : "Xem kết quả kiểm chứng"}
              </button>
            )}
          </>
        )}
      </Panel>
      {version && showEvaluation && <EvaluationPanel version={version} />}
    </>
  );
}

const SHOW_ML = process.env.NEXT_PUBLIC_SHOW_ML === "1";

export default function RecommendationPanel({ ticker }: { ticker: string }) {
  return (
    <>
      <FundamentalRecommendations key={ticker} ticker={ticker} />
      <details className="rule-ml-details">
        <summary>Tín hiệu kỹ thuật, đánh giá vị thế và backtest</summary>
        <p>
          <Link className="text-link" href={`/backtest/${ticker}`}>
            Xem backtest {ticker}: điểm mua/bán và nhật ký giao dịch
          </Link>{" "}
          ·{" "}
          <Link className="text-link" href="/backtest">
            Backtest toàn thị trường
          </Link>
        </p>
        <RuleRecommendations ticker={ticker} />
      </details>
      {/* The ML study has no promoted model; it stays a local research view. */}
      {SHOW_ML && (
        <details className="rule-ml-details">
          <summary>Xem nghiên cứu model ML (độc lập với quy tắc)</summary>
          <MLRecommendationPanel ticker={ticker} />
        </details>
      )}
    </>
  );
}
