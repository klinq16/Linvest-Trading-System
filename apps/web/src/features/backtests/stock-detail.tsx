"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ChevronLeft, ChevronRight, CircleCheck, CircleX, CircleHelp } from "lucide-react";
import { useApi } from "@/lib/api/client";
import { runParam } from "@/lib/backtest";
import { Empty, Panel, Skeleton, State } from "@/components/ui/common";
import { date, number, percent } from "@/lib/format";
import { DrawdownChart, EquityChart, REASONS, STRATEGY, points, type Equity, type Stats } from "./common";
import TradeChart, { type Bar, type Trade } from "./trade-chart";
import "./market.css";

type Check = { key: string; label: string; value: number | null; passed: boolean | null };
type Detail = {
  ticker: string;
  status: string;
  session?: string;
  signal?: string;
  checks?: Check[];
  passed?: number;
  total?: number;
  message?: string;
  source?: string;
  disclaimer: string;
  chart?: Bar[];
  summary: {
    ticker: string;
    name: string;
    sector: string;
    industry: string;
    exchange: string;
    eligible: boolean;
    reason: string;
  };
  backtest?: {
    start: string;
    end: string;
    capital: number;
    costs: { fee: number; tax: number; slippage: number };
    results: Record<"rule_v1" | "hold", Stats & { open_position?: { entry_session: string | null; entry_price: number | null; shares: number; holding_sessions: number } }>;
    vnindex: Stats;
    equity?: Equity[];
    trades?: Trade[];
    note: string;
  };
};

const signed = (v: number | null | undefined) =>
  v == null ? "—" : `${v > 0 ? "+" : ""}${percent(v)}`;
const tone = (v: number | null | undefined) => (v == null ? "" : v > 0 ? "positive" : v < 0 ? "negative" : "");

function Kpi({ label, value, sub, cls = "" }: { label: string; value: string; sub?: string; cls?: string }) {
  return (
    <div className="bt-kpi">
      <span>{label}</span>
      <b className={cls}>{value}</b>
      {sub && <small>{sub}</small>}
    </div>
  );
}

export default function BacktestStock({ ticker }: { ticker: string }) {
  const pinned = runParam(useSearchParams().get("run"));
  const r = useApi<Detail>(`/api/v1/backtests/rules/stocks/${encodeURIComponent(ticker)}${pinned ? `?run_id=${pinned}` : ""}`);
  const d = r.data;
  const bt = d?.backtest;
  const rule = bt?.results.rule_v1;
  const hold = bt?.results.hold;
  const trades = bt?.trades ?? [];
  const open = rule?.open_position ?? null;
  const lastClose = d?.chart?.at(-1)?.[4];
  return (
    <div className="page-stack market-backtest">
      <div className="breadcrumb">
        <Link href={pinned ? `/backtest?run=${pinned}` : "/backtest"} className="back-link">
          <ChevronLeft size={15} aria-hidden="true" /> Kết quả backtest
        </Link>{" "}
        / {ticker}
      </div>
      <State error={r.error} />
      {r.loading && !d && <Skeleton rows={8} label="Đang đọc kết quả backtest" />}
      {d && (
        <>
          <Panel className="bt-hero">
            <div>
              <h1>
                {ticker} · {STRATEGY}
              </h1>
              <p>
                {d.summary.name} · {d.summary.sector} · {d.summary.exchange}
                {bt && (
                  <>
                    {" "}
                    · {date(bt.start)} – {date(bt.end)} · vốn {number(bt.capital / 1e6)} triệu đồng
                  </>
                )}
              </p>
              {!d.summary.eligible && (
                <p className="notice">
                  {REASONS[d.summary.reason] || d.summary.reason}: mã này không nằm trong tổng hợp toàn thị trường.{" "}
                  {d.message}
                </p>
              )}
            </div>
            <Link className="button" href={`/stock/${ticker}`}>
              Hồ sơ doanh nghiệp <ChevronRight size={15} aria-hidden="true" />
            </Link>
          </Panel>

          {!bt || !rule || !hold ? (
            <Panel>
              <Empty title="Chưa có backtest cho mã này">{d.message || "Chưa đủ lịch sử giá để mô phỏng trong kỳ chung."}</Empty>
            </Panel>
          ) : (
            <>
              <div className="bt-kpis">
                <Kpi label="Lợi suất quy tắc" value={signed(rule.return)} cls={tone(rule.return)} sub={`CAGR ${signed(rule.cagr)}`} />
                <Kpi label="Mua và giữ" value={signed(hold.return)} cls={tone(hold.return)} sub={`Chênh lệch ${points((rule.return - hold.return) * 100)}`} />
                <Kpi label="Sharpe" value={number(rule.sharpe, 2)} sub={`Mua và giữ ${number(hold.sharpe, 2)}`} />
                <Kpi label="Sụt giảm lớn nhất" value={percent(rule.max_drawdown)} cls="negative" sub={`Mua và giữ ${percent(hold.max_drawdown)}`} />
                <Kpi label="Giao dịch hoàn tất" value={number(rule.trades)} sub={`Tỷ lệ thắng ${percent(rule.win_rate)}`} />
              </div>

              <Panel className="vn30-panel">
                <h2>Biểu đồ giá và điểm giao dịch mô phỏng</h2>
                {d.chart?.length ? (
                  <TradeChart bars={d.chart} trades={trades} open={open} />
                ) : (
                  <p className="footnote">Lượt backtest này chưa lưu chuỗi giá theo mã.</p>
                )}
                <p className="footnote">
                  Tín hiệu xét cuối phiên, lệnh khớp ở giá mở cửa phiên sau. Giá nguồn bổ trợ ({d.source}), chưa xác minh
                  điều chỉnh quyền.
                </p>
              </Panel>

              {!!bt.equity?.length && (
                <div className="sector-row even">
                  <Panel className="vn30-panel">
                    <h2>Đường vốn · gốc 100</h2>
                    <EquityChart rows={bt.equity} height={240} />
                  </Panel>
                  <Panel className="vn30-panel">
                    <h2>Mức sụt giảm từ đỉnh</h2>
                    <DrawdownChart rows={bt.equity} height={240} />
                    <p className="footnote">Đỏ: quy tắc; nét đứt: mua và giữ. Càng sâu càng lỗ nhiều từ đỉnh gần nhất.</p>
                  </Panel>
                </div>
              )}

              <Panel className="vn30-panel">
                <div className="vn30-table-head">
                  <h2>Nhật ký giao dịch mô phỏng</h2>
                  <small className="footnote">
                    {number(trades.length)} giao dịch hoàn tất{open ? " · 1 vị thế đang mở" : ""}
                  </small>
                </div>
                {bt.trades === undefined ? (
                  <p className="footnote">
                    Lượt backtest đang công bố chưa lưu nhật ký giao dịch theo mã; kết quả tổng hợp ở trên vẫn đúng. Chạy lại tác vụ backtest để có điểm mua/bán và nhật ký.
                  </p>
                ) : trades.length || open ? (
                  <div className="backtest-table">
                    <table>
                      <thead>
                        <tr>
                          <th>Ngày mua</th>
                          <th>Giá mua</th>
                          <th>Ngày bán</th>
                          <th>Giá bán</th>
                          <th>Số phiên</th>
                          <th>Lãi/lỗ ròng</th>
                          <th>Lý do bán</th>
                        </tr>
                      </thead>
                      <tbody>
                        {open && (
                          <tr className="bt-open">
                            <td>{date(open.entry_session)}</td>
                            <td>{number(open.entry_price, 0)}</td>
                            <td>Đang nắm giữ</td>
                            <td>{lastClose ? `${number(lastClose, 0)} (đóng cửa)` : "—"}</td>
                            <td>{number(open.holding_sessions)}</td>
                            <td className={tone(lastClose && open.entry_price ? lastClose / open.entry_price - 1 : null)}>
                              {lastClose && open.entry_price ? `${signed(lastClose / open.entry_price - 1)}*` : "—"}
                            </td>
                            <td>Chưa có tín hiệu bán đến cuối kỳ</td>
                          </tr>
                        )}
                        {trades.map((t) => (
                          <tr key={`${t.entry_time}-${t.time}`}>
                            <td>{date(t.entry_time)}</td>
                            <td>{number(t.entry_price, 0)}</td>
                            <td>{date(t.time)}</td>
                            <td>{number(t.exit_price, 0)}</td>
                            <td>{number(t.sessions)}</td>
                            <td className={tone(t.return)}>{signed(t.return)}</td>
                            <td className="bt-reason">{t.reason ?? "—"}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <p className="footnote">
                    Quy tắc không phát tín hiệu mua nào trong kỳ: 7 điều kiện không cùng thỏa ở một phiên nào, hoặc thanh
                    khoản dưới 5 tỷ đồng/phiên.
                  </p>
                )}
                <p className="footnote">
                  Giá mua/bán đã gồm trượt giá {number(bt.costs.slippage * 100, 2)}%; lãi/lỗ ròng sau phí{" "}
                  {number(bt.costs.fee * 100, 3)}% mỗi chiều và thuế bán {number(bt.costs.tax * 100, 2)}%.
                  {open && " * Vị thế đang mở tính theo giá đóng cửa cuối kỳ, chưa trừ chi phí bán."}
                </p>
              </Panel>

              {!!d.checks?.length && (
                <Panel className="vn30-panel">
                  <div className="vn30-table-head">
                    <h2>Điều kiện mua tại phiên {date(d.session)}</h2>
                    <small className="footnote">
                      Đạt {d.passed}/{d.total} · {d.signal === "buy" ? "có tín hiệu mua mới" : "chưa có tín hiệu mua"}
                    </small>
                  </div>
                  <ul className="bt-checks">
                    {d.checks.map((c) => (
                      <li key={c.key} className={c.passed ? "ok" : c.passed === false ? "no" : "na"}>
                        {c.passed ? (
                          <CircleCheck size={17} aria-hidden="true" />
                        ) : c.passed === false ? (
                          <CircleX size={17} aria-hidden="true" />
                        ) : (
                          <CircleHelp size={17} aria-hidden="true" />
                        )}
                        <span>{c.label}</span>
                        <b>{c.passed ? "Đạt" : c.passed === false ? "Chưa đạt" : "Thiếu dữ liệu"}</b>
                      </li>
                    ))}
                  </ul>
                  <p className="footnote">Quy tắc chỉ mua khi cả 7 điều kiện cùng đạt sau một phiên chưa đạt.</p>
                </Panel>
              )}
              <p className="footnote">{bt.note}</p>
            </>
          )}
          <p className="backtest-disclaimer">{d.disclaimer}</p>
        </>
      )}
    </div>
  );
}
