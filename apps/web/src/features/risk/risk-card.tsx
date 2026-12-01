"use client";
import { AlertTriangle } from "lucide-react";
import { useApi } from "@/lib/api/client";
import { date, number, percent } from "@/lib/format";
import { Panel, SectionTitle, State, Term } from "@/components/ui/common";

type Level = "low" | "medium" | "high" | null;
type Drawdown = { value: number; peak: string; trough: string } | null;
type Window = {
  sessions: number;
  volatility: number | null;
  volatility_level: Level;
  max_drawdown: Drawdown;
  drawdown_level: Level;
  benchmark_volatility: number | null;
  benchmark_drawdown: Drawdown;
};
export type Risk = {
  state: "ready" | "insufficient";
  count: number;
  as_of: string | null;
  note?: string;
  windows?: Record<string, Window>;
  liquidity?: { value: number | null; level: Level; rule_threshold: number };
  beta?: number | null;
  returns?: Record<string, { stock: number | null; benchmark: number | null }>;
  adjustment_flags?: { session: string; move: number }[];
  observations?: string[];
  method: string;
  market?: {
    close: number | null;
    ema50: number | null;
    above_ema50: boolean | null;
    advances?: number | null;
    declines?: number | null;
    breadth?: number | null;
    as_of?: string | null;
  };
  source?: string;
  basis?: string;
  stale?: boolean;
  notes?: string[];
};

const LEVEL_TEXT: Record<string, string> = {
  low: "Rủi ro thấp",
  medium: "Rủi ro trung bình",
  high: "Rủi ro cao",
};

function LevelTag({ value }: { value: Level | undefined }) {
  if (!value) return null;
  return <span className={`risk-level ${value}`}>{LEVEL_TEXT[value]}</span>;
}

// Presentational body shared by the stock page (live) and the report (snapshot).
export function RiskBody({ risk }: { risk: Risk }) {
  if (risk.state !== "ready" || !risk.windows)
    return <p className="page-purpose">{risk.note}</p>;
  const one = risk.windows["1y"];
  const three = risk.windows["3y"];
  const beta = risk.beta;
  return (
    <>
      {!!risk.adjustment_flags?.length && (
        <div className="disclaimer-line" role="note">
          <AlertTriangle size={16} aria-hidden="true" />
          Có {risk.adjustment_flags.length} phiên biến động vượt biên độ sàn (
          {risk.adjustment_flags
            .slice(0, 3)
            .map((f) => `${date(f.session)} ${percent(f.move)}`)
            .join(", ")}
          ): nghi giá chưa điều chỉnh chia tách/cổ phiếu thưởng, sụt giảm và
          biến động bên dưới có thể bị phóng đại.
        </div>
      )}
      <div className="risk-grid">
        <div className="risk-item">
          <div className="stat-label">
            <Term k="volatility" /> · {one?.sessions} phiên
          </div>
          <div className="risk-value">{percent(one?.volatility)}/năm</div>
          <div className="risk-ref">
            VN-Index: {percent(one?.benchmark_volatility)}/năm
          </div>
          <LevelTag value={one?.volatility_level} />
        </div>
        <div className="risk-item">
          <div className="stat-label">
            <Term k="drawdown" /> · {one?.sessions} phiên
          </div>
          <div className="risk-value negative">
            {percent(one?.max_drawdown?.value)}
          </div>
          <div className="risk-ref">
            VN-Index: {percent(one?.benchmark_drawdown?.value)}
            {three?.max_drawdown &&
              ` · 3 năm: ${percent(three.max_drawdown.value)}`}
          </div>
          <LevelTag value={one?.drawdown_level} />
        </div>
        <div className="risk-item">
          <div className="stat-label">
            <Term k="liquidity" /> · TB 20 phiên
          </div>
          <div className="risk-value">
            {risk.liquidity?.value == null
              ? "—"
              : `${number(risk.liquidity.value / 1e9, 1)} tỷ`}
          </div>
          <div className="risk-ref">
            Giá trị khớp/phiên · ngưỡng quy tắc backtest{" "}
            {number((risk.liquidity?.rule_threshold ?? 5e9) / 1e9)} tỷ
          </div>
          <LevelTag value={risk.liquidity?.level} />
        </div>
        <div className="risk-item">
          <div className="stat-label">
            <Term k="beta" /> so với VN-Index
          </div>
          <div className="risk-value">{number(beta, 2)}</div>
          <div className="risk-ref">
            {beta == null
              ? "Chưa đủ 26 tuần dữ liệu chung"
              : beta > 1.2
                ? "Nhạy hơn thị trường"
                : beta < 0.8
                  ? "Ít nhạy hơn thị trường"
                  : "Gần với thị trường"}
          </div>
        </div>
      </div>
      {!!risk.observations?.length && (
        <ul className="risk-observations">
          {risk.observations.map((o) => (
            <li key={o}>{o}</li>
          ))}
        </ul>
      )}
      {risk.market && risk.market.close != null && (
        <div className="risk-market">
          <span>
            <strong>Bối cảnh thị trường:</strong> VN-Index{" "}
            {number(risk.market.close, 2)}{" "}
            {risk.market.above_ema50 == null
              ? ""
              : risk.market.above_ema50
                ? "đang trên EMA50 (xu hướng ngắn hạn tăng)"
                : "đang dưới EMA50 (xu hướng ngắn hạn yếu)"}
          </span>
          {risk.market.breadth != null && (
            <span>
              <Term k="breadth" />: {percent(risk.market.breadth)} (
              {number(risk.market.advances)} mã tăng /{" "}
              {number(risk.market.declines)} mã giảm
              {risk.market.as_of ? `, phiên ${risk.market.as_of}` : ""})
            </span>
          )}
        </div>
      )}
      <p className="footnote">
        {risk.method} Dữ liệu đến {risk.as_of ?? "—"} · {risk.count} phiên.
        {risk.basis ? ` ${risk.basis}` : ""}
        {risk.stale ? " Đang dùng cache cũ do lỗi nguồn." : ""}
      </p>
    </>
  );
}

// Stock vs VN-Index price change over 1, 3, 6 months and 1 year (sessions).
export function PerformanceChips({ ticker }: { ticker: string }) {
  const r = useApi<Risk>(`/api/v1/stocks/${ticker}/risk`);
  const returns = r.data?.returns;
  if (!returns) return null;
  const sign = (v: number | null) =>
    v == null ? "—" : `${v >= 0 ? "+" : ""}${percent(v)}`;
  return (
    <div className="perf-chips" aria-label="Hiệu suất giá so với VN-Index">
      {Object.entries(returns).map(([key, v]) => (
        <div key={key} className="perf-chip">
          <span>{key}</span>
          <strong
            className={
              v.stock == null ? "" : v.stock >= 0 ? "positive" : "negative"
            }
          >
            {sign(v.stock)}
          </strong>
          <small>VN-Index {sign(v.benchmark)}</small>
        </div>
      ))}
      <p className="footnote">
        Thay đổi giá đóng cửa theo số phiên (1T = 21, 3T = 63, 6T = 126, 1N =
        250), chưa tính cổ tức · dữ liệu đến {r.data?.as_of ?? "—"}.
      </p>
    </div>
  );
}

export default function RiskCard({ ticker }: { ticker: string }) {
  const r = useApi<Risk>(`/api/v1/stocks/${ticker}/risk`);
  return (
    <Panel>
      <SectionTitle
        title="Rủi ro khi nắm giữ"
        sub="Giá dao động mạnh đến đâu, từng giảm sâu bao nhiêu, mua bán có dễ không"
      />
      <State error={r.error} loading={r.loading} />
      {r.data && <RiskBody risk={r.data} />}
    </Panel>
  );
}
