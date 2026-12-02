"use client";
import Link from "next/link";
import { ArrowRight, FlaskConical, Info } from "lucide-react";
import { Line, LineChart, ReferenceLine, ResponsiveContainer, YAxis } from "recharts";
import { useApi } from "@/lib/api/client";
import { CHART } from "@/lib/chart-theme";
import { number, percent } from "@/lib/format";

type Overview = {
  start: string;
  end: string;
  eligible: number;
  overall?: {
    results: Record<string, { return?: number | null }>;
    equity: { time: string; rule_v1: number; hold: number }[];
  };
};

const signed = (v?: number | null) => (v == null ? "—" : `${v >= 0 ? "+" : ""}${percent(v)}`);

// Real equity curves from the published backtest, not an illustration: the
// rule loses to buy-and-hold here, and the teaser says so.
export default function BacktestTeaser() {
  const r = useApi<Overview>("/api/v1/backtests/rules");
  const o = r.data?.overall;
  const step = Math.max(1, Math.floor((o?.equity.length ?? 0) / 120));
  const curve = (o?.equity ?? []).filter((_, i, a) => i % step === 0 || i === a.length - 1);
  return (
    <section className="start-card backtest-teaser" aria-labelledby="kiem-chung">
      <div className="teaser-text">
        <div className="start-card-head">
          <span className="start-icon" aria-hidden="true">
            <FlaskConical size={22} />
          </span>
          <h2 id="kiem-chung">Kiểm chứng chiến lược</h2>
        </div>
        <p>
          Các quy tắc giao dịch kỹ thuật phổ biến có thực sự hiệu quả sau khi tính chi phí và
          thuế?
        </p>
        <ul className="start-chips" aria-label="Chỉ báo dùng trong quy tắc">
          <li>EMA29/50</li>
          <li>MACD</li>
          <li>RSI</li>
        </ul>
        <Link className="start-cta wide" href="/backtest">
          Khám phá Backtest <ArrowRight size={16} aria-hidden="true" />
        </Link>
      </div>
      <figure className="teaser-chart">
        <figcaption>Đường vốn tích lũy (vốn ban đầu = 100)</figcaption>
        {curve.length > 1 ? (
          <div className="teaser-plot" role="img" aria-label={`Quy tắc ${signed(o?.results.rule_v1?.return)}, mua và giữ cùng rổ ${signed(o?.results.hold?.return)} sau phí và thuế`}>
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={curve} margin={{ top: 8, right: 8, bottom: 4, left: 8 }}>
                {/* Hidden axis fitted to the data: around 100 the moves are a few percent. */}
                <YAxis hide domain={["dataMin - 2", "dataMax + 2"]} />
                <ReferenceLine y={100} stroke={CHART.reference} strokeDasharray="3 4" />
                <Line dataKey="hold" stroke={CHART.hold} strokeWidth={2} strokeDasharray="5 4" dot={false} isAnimationActive={false} />
                <Line dataKey="rule_v1" stroke={CHART.rule} strokeWidth={2.4} dot={false} isAnimationActive={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        ) : r.loading ? (
          <div className="teaser-plot skeleton-line" aria-hidden="true" />
        ) : (
          <p className="empty-note">
            Chưa có lượt backtest được công bố. Trang Backtest sẽ hiện kết quả sau khi tác vụ
            tính toán hoàn tất.
          </p>
        )}
        {o && (
        <ul className="teaser-legend">
          <li>
            <i style={{ background: CHART.rule }} aria-hidden="true" /> Quy tắc{" "}
            <b>{signed(o?.results.rule_v1?.return)}</b>
          </li>
          <li>
            <i className="dashed" style={{ borderColor: CHART.hold }} aria-hidden="true" /> Mua và giữ cùng rổ{" "}
            <b>{signed(o?.results.hold?.return)}</b>
          </li>
        </ul>
        )}
        {o && r.data && (
          <small>
            Kết quả thật, {number(r.data.eligible)} mã, kỳ {r.data.start.slice(0, 4)}–{r.data.end.slice(0, 4)}, đã trừ phí,
            thuế, trượt giá.
          </small>
        )}
      </figure>
      <p className="teaser-note">
        <Info size={16} aria-hidden="true" /> Kết quả trong quá khứ không bảo đảm hiệu quả trong
        tương lai. Backtest phục vụ kiểm chứng, không phải khuyến nghị giao dịch.
      </p>
    </section>
  );
}
