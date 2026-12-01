"use client";
import { useState } from "react";
import { useApi } from "@/lib/api/client";
import { date, number, percent } from "@/lib/format";
import { Badge, Panel, State } from "@/components/ui/common";

type Check = {
  key: string;
  label: string;
  passed: boolean | null;
  value: number | null;
};
type Stats = {
  return: number;
  sharpe: number;
  max_drawdown: number;
  trades?: number;
  win_rate?: number | null;
  open_positions?: number;
};
type Rules = {
  ticker: string;
  version: string;
  status: string;
  signal: string;
  session: string | null;
  message?: string;
  qualified?: boolean;
  passed?: number;
  total?: number;
  source?: string;
  stale?: boolean;
  checks: Check[];
  close?: number;
  ema29?: number;
  ema50?: number;
  atr14?: number;
  disclaimer: string;
  holding?: {
    signal: string;
    entry_session: string;
    entry_price: number;
    stop: number;
    holding_sessions: number;
    settled: boolean;
    reasons: string[];
    note: string;
  };
  financials?: {
    latest: {
      year: number;
      roe: number | null;
      roa: number | null;
      profit: number | null;
    };
    peers: { metrics: { key: string; median: number | null; count: number }[] };
    note: string;
  };
  backtest?: {
    start: string;
    end: string;
    capital: number;
    note: string;
    costs: { fee: number; tax: number; slippage: number };
    results: Record<string, Stats>;
    vnindex: Stats;
  };
};
function valueFor(check: Check) {
  if (check.value === null) return "Chưa đủ dữ liệu";
  if (check.key === "adv20") return `${number(check.value / 1e9, 2)} tỷ`;
  if (check.key === "rsi14") return number(check.value, 2);
  if (check.key === "volume_ratio") return `${number(check.value, 2)} lần`;
  return percent(check.value);
}
export default function RuleRecommendations({ ticker }: { ticker: string }) {
  const [holding, setHolding] = useState(false);
  const [entryDate, setEntryDate] = useState("");
  const [entryPrice, setEntryPrice] = useState("");
  const [query, setQuery] = useState("");
  const [showBacktest, setShowBacktest] = useState(false);
  const result = useApi<Rules>(`/api/v1/stocks/${ticker}/rules${query}`);
  const d = result.data;
  const ready = d?.status === "ready";
  const signal = holding ? d?.holding?.signal : d?.signal;
  const verdict = !d
    ? "Đang tải quy tắc…"
    : d.status === "unsupported"
      ? "Ngoài phạm vi ngân hàng"
      : d.stale
        ? "Dữ liệu cũ · tạm dừng tín hiệu"
        : !ready
          ? "Chưa đủ dữ liệu"
          : holding && !d.holding
            ? "Nhập vị thế để đánh giá"
            : signal === "buy"
              ? "Có tín hiệu mua"
              : signal === "sell"
                ? "Có tín hiệu bán"
                : signal === "hold"
                  ? "Tiếp tục giữ"
                  : "Chờ";
  return (
    <>
      <Panel>
        <div className="recommend-heading">
          <div>
            <h2>Khuyến nghị theo quy tắc</h2>
            <p className="footnote">
              Nhóm ngân hàng · Nến ngày · Không phụ thuộc model ML
            </p>
          </div>
          <Badge tone="blue">{d?.version ?? "EMA29 / EMA50"}</Badge>
        </div>
        <div
          className="rule-audience"
          role="group"
          aria-label="Trạng thái đầu tư"
        >
          <button
            type="button"
            aria-pressed={!holding}
            onClick={() => {
              setHolding(false);
              setQuery("");
            }}
          >
            Đang theo dõi
          </button>
          <button
            type="button"
            aria-pressed={holding}
            onClick={() => setHolding(true)}
          >
            Đang nắm giữ
          </button>
        </div>
        {holding && (
          <form
            className="rule-position"
            onSubmit={(event) => {
              event.preventDefault();
              setQuery(
                `?entry_date=${encodeURIComponent(entryDate)}&entry_price=${encodeURIComponent(entryPrice)}`,
              );
            }}
          >
            <label>
              Ngày mua
              <input
                type="date"
                required
                max={d?.session ?? undefined}
                value={entryDate}
                onChange={(e) => setEntryDate(e.target.value)}
              />
            </label>
            <label>
              Giá mua (VND/cổ phiếu)
              <input
                type="number"
                required
                min="1"
                max="100000000"
                step="any"
                value={entryPrice}
                onChange={(e) => setEntryPrice(e.target.value)}
                placeholder="Ví dụ: 52000"
              />
            </label>
            <button className="recommend-toggle" type="submit">
              Đánh giá vị thế
            </button>
          </form>
        )}
        <State error={result.error} loading={result.loading} />
        {d && (
          <>
            <div
              className={`recommend-verdict ${ready && signal === "buy" ? "positive" : ""}`}
            >
              <h3>{verdict}</h3>
              <p>
                {d.message ||
                  (holding
                    ? "Đánh giá dựa trên vị thế bạn nhập và phiên đóng cửa gần nhất."
                    : d.signal === "buy"
                      ? "Các điều kiện vừa đồng thời đạt ở phiên này; mô phỏng vào lệnh ở mở cửa phiên kế tiếp."
                      : d.qualified
                        ? "Các điều kiện đang đạt, nhưng chưa có chuyển trạng thái mới. Không lặp tín hiệu mua hằng ngày."
                        : "Chờ các điều kiện xu hướng, động lượng, khối lượng và thị trường cùng xác nhận.")}
              </p>
            </div>
            {d.session && (
              <p className="footnote">
                Phiên {date(d.session)} · {d.source} · Phiên bản {d.version}
              </p>
            )}
            {ready && (
              <dl className="recommend-metrics">
                <div>
                  <dt>Giá đóng cửa (VND)</dt>
                  <dd>{number(d.close)}</dd>
                </div>
                <div>
                  <dt>EMA29 / EMA50</dt>
                  <dd>
                    {number(d.ema29)} / {number(d.ema50)}
                  </dd>
                </div>
                <div>
                  <dt>ATR14 (VND)</dt>
                  <dd>{number(d.atr14, 2)}</dd>
                </div>
                <div>
                  <dt>Điều kiện đạt · không phải xác suất</dt>
                  <dd>
                    {d.passed}/{d.total}
                  </dd>
                </div>
              </dl>
            )}
            {d.holding && holding && (
              <>
                <h3>Vị thế đang nắm giữ</h3>
                <p>
                  Mua {date(d.holding.entry_session)} ở{" "}
                  {number(d.holding.entry_price)} VND · Đã qua{" "}
                  {d.holding.holding_sessions} phiên · Mức dừng ban đầu:{" "}
                  {number(d.holding.stop)} VND
                </p>
                <ul>
                  {d.holding.reasons.map((reason) => (
                    <li key={reason}>{reason}</li>
                  ))}
                </ul>
                {!d.holding.settled && (
                  <p className="notice">Chưa đủ T+2 để mô phỏng bán ngay.</p>
                )}
                <p className="footnote">{d.holding.note}</p>
              </>
            )}
            {d.checks.length > 0 && (
              <>
                <h3>Điều kiện vào lệnh</h3>
                <div className="recommend-table">
                  <table>
                    <thead>
                      <tr>
                        <th>Điều kiện</th>
                        <th>Giá trị</th>
                        <th>Trạng thái</th>
                      </tr>
                    </thead>
                    <tbody>
                      {d.checks.map((check) => (
                        <tr key={check.key}>
                          <td>{check.label}</td>
                          <td>{valueFor(check)}</td>
                          <td>
                            <Badge
                              tone={
                                check.passed === true
                                  ? "green"
                                  : check.passed === false
                                    ? "amber"
                                    : "neutral"
                              }
                            >
                              {check.passed === true
                                ? "Đạt"
                                : check.passed === false
                                  ? "Chưa đạt"
                                  : "Thiếu dữ liệu"}
                            </Badge>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
            <p className="footnote">
              Điều kiện bán: giá đóng cửa ≤ EMA50, giá đóng cửa ≤ giá mua − 2
              ATR14 trước phiên mua, hoặc đủ 20 phiên nắm giữ. Quyết định sau
              phiên; giá khớp có thể khác mức dừng. Không có lệnh giao dịch tự
              động.
            </p>
            {d.financials && (
              <>
                <h3>Bối cảnh tài chính · FY{d.financials.latest.year}</h3>
                <div className="recommend-table">
                  <table>
                    <thead>
                      <tr>
                        <th>Chỉ số</th>
                        <th>Doanh nghiệp</th>
                        <th>Trung vị nhóm cùng kỳ</th>
                        <th>Số mã so sánh</th>
                      </tr>
                    </thead>
                    <tbody>
                      {["roe", "roa"].map((key) => {
                        const peer = d.financials!.peers.metrics.find(
                          (m) => m.key === key,
                        );
                        return (
                          <tr key={key}>
                            <td>{key.toUpperCase()}</td>
                            <td>
                              {percent(
                                d.financials!.latest[key as "roe" | "roa"],
                              )}
                            </td>
                            <td>{percent(peer?.median)}</td>
                            <td>{peer?.count ?? 0}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                <p className="footnote">{d.financials.note}</p>
              </>
            )}
            <div className="notice">
              Bộ quy tắc được công bố trước khi chạy mô phỏng này; chưa chứng
              minh chiến lược có lợi nhuận. {d.disclaimer}
            </div>
            {d.backtest && (
              <button
                type="button"
                className="recommend-toggle"
                aria-expanded={showBacktest}
                onClick={() => setShowBacktest((v) => !v)}
              >
                {showBacktest ? "Ẩn backtest quy tắc" : "Xem backtest quy tắc"}
              </button>
            )}
          </>
        )}
      </Panel>
      {d?.backtest && showBacktest && (
        <Panel>
          <h2>Backtest đúng bộ quy tắc {d.version}</h2>
          <p className="footnote">
            {date(d.backtest.start)} – {date(d.backtest.end)} · {ticker} · Vốn{" "}
            {number(d.backtest.capital / 1e6)} triệu VND
          </p>
          <div className="recommend-table">
            <table>
              <thead>
                <tr>
                  <th>Phương án</th>
                  <th>Lợi suất</th>
                  <th>Sharpe</th>
                  <th>Sụt giảm lớn nhất</th>
                  <th>Giao dịch hoàn tất</th>
                  <th>Tỷ lệ thắng</th>
                </tr>
              </thead>
              <tbody>
                {[
                  ...Object.entries(d.backtest.results),
                  ["vnindex", d.backtest.vnindex] as [string, Stats],
                ].map(([name, stats]) => (
                  <tr key={name}>
                    <td>
                      {name === "rule_v1"
                        ? "Quy tắc EMA / MACD / RSI"
                        : name === "hold"
                          ? "Mua và giữ"
                          : "VN-Index · chỉ số giá"}
                    </td>
                    <td>{percent(stats.return)}</td>
                    <td>{number(stats.sharpe, 2)}</td>
                    <td>{percent(stats.max_drawdown)}</td>
                    <td>{stats.trades ?? "—"}</td>
                    <td>{percent(stats.win_rate)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="footnote">
            Phí mỗi chiều {number(d.backtest.costs.fee * 100, 3)}%, thuế bán{" "}
            {number(d.backtest.costs.tax * 100, 3)}%, trượt giá mỗi chiều{" "}
            {number(d.backtest.costs.slippage * 100, 3)}%.
          </p>
          <p>{d.backtest.note}</p>
        </Panel>
      )}
    </>
  );
}
