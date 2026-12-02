"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useMemo, useRef, useState, type FormEvent } from "react";
import { ChevronRight, Info, Search } from "lucide-react";
import { Empty, Panel, Skeleton, State } from "@/components/ui/common";
import { useApi } from "@/lib/api/client";
import { windowed } from "@/lib/backtest";
import { date, number, percent } from "@/lib/format";
import { runParam } from "@/lib/backtest";
import { DrawdownChart, EquityChart, REASONS, STRATEGY, points, type Equity, type Stats } from "./common";
import "./market.css";

type Results = {
  status: string;
  count: number;
  results: Record<string, Stats>;
  equity?: Equity[];
  capital?: number;
};
type Sector = Results & {
  sector: string;
  requested: number;
  excluded: number;
  start: string;
  end: string;
  exclusions: Record<string, number>;
};
type Report = {
  status?: string;
  message?: string;
  run_id: string;
  version: string;
  created_at: string;
  start: string;
  end: string;
  requested: number;
  eligible: number;
  excluded: number;
  sectors: Sector[];
  overall: Results;
  vnindex: Stats;
  costs: { fee: number; tax: number; slippage: number };
  source: string;
  basis: string;
  methodology: string;
  disclaimer: string;
  exclusions: Record<string, number>;
};
type Stock = {
  ticker: string;
  name: string;
  sector: string;
  status: string;
  eligible: boolean;
  reason: string;
  results: Record<string, Stats>;
};
type StockPage = { items: Stock[]; total: number; has_more: boolean; offset: number };

// The backtest needs 3+ years of history for ~1,560 symbols; SSI serves 89-day
// windows (about 30 s per symbol), so the long series come from a public source.
const SOURCE_NOTE =
  "Dữ liệu chính của Linvest là SSI FastConnect. Riêng chuỗi giá dài cho backtest toàn thị trường lấy từ nguồn công khai Vietcap; " +
  "đối chiếu 30 mã VN30 trong 3 năm, hai nguồn khớp nhau và không có phiên giảm vượt biên độ sàn, tức giá đã điều chỉnh cổ tức/chia tách.";
const PAGE = 50;

const signed = (v: number | null | undefined) => (v == null ? "—" : `${v > 0 ? "+" : ""}${percent(v)}`);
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

function Verdict({ active, d, scopeName }: { active: Results; d: Report; scopeName: string }) {
  const rule = active.results.rule_v1;
  const hold = active.results.hold;
  if (!rule || !hold) return null;
  const gap = (rule.return - hold.return) * 100;
  const ddGain = (rule.max_drawdown - hold.max_drawdown) * 100;
  const sectors = d.sectors.filter((s) => s.count > 0 && s.results.rule_v1 && s.results.hold);
  const beating = sectors.filter((s) => s.results.rule_v1.return > s.results.hold.return).length;
  const wins = gap > 0;
  return (
    <Panel className="vn30-panel bt-verdict">
      <h2>Kết quả kiểm chứng</h2>
      <div className={`bt-verdict-box ${wins ? "win" : "lose"}`}>
        <span>So với mua và giữ cùng rổ · {scopeName}</span>
        <strong>{wins ? "Quy tắc vượt mua và giữ" : "Quy tắc chưa vượt mua và giữ"}</strong>
      </div>
      <dl className="health-list">
        <div>
          <dt>Chênh lệch lợi suất</dt>
          <dd className={tone(gap)}>{points(gap)}</dd>
        </div>
        <div>
          <dt>Sụt giảm lớn nhất nông hơn</dt>
          <dd className={tone(ddGain)}>{points(ddGain)}</dd>
        </div>
        <div>
          <dt>Ngành quy tắc vượt mua và giữ</dt>
          <dd>
            {beating}/{sectors.length}
          </dd>
        </div>
        <div>
          <dt>Giao dịch hoàn tất</dt>
          <dd>{number(rule.trades)}</dd>
        </div>
        <div>
          <dt>Mã đủ cùng kỳ</dt>
          <dd>{number(active.count)}</dd>
        </div>
        <div>
          <dt>VN-Index cùng kỳ (bối cảnh)</dt>
          <dd className={tone(d.vnindex?.return)}>{signed(d.vnindex?.return)}</dd>
        </div>
      </dl>
      <p className="footnote">
        So với mua-và-giữ cùng rổ mới công bằng: VN-Index tính theo vốn hóa, còn rổ ở đây chia đều 100 triệu đồng mỗi mã.
      </p>
    </Panel>
  );
}

function SectorHeat({ d, sector, choose }: { d: Report; sector: string; choose: (s: string) => void }) {
  const rows = d.sectors
    .filter((s) => s.count > 0 && s.results.rule_v1 && s.results.hold)
    .map((s) => ({ s, gap: (s.results.rule_v1.return - s.results.hold.return) * 100 }))
    .sort((a, b) => b.gap - a.gap);
  const max = Math.max(1, ...rows.map((r) => Math.abs(r.gap)));
  return (
    <div className="backtest-table">
      <table className="bt-heat">
        <thead>
          <tr>
            <th>Ngành</th>
            <th>Mã đủ / tổng</th>
            <th>Quy tắc</th>
            <th>Mua và giữ</th>
            <th>Chênh lệch</th>
            <th>Sụt giảm: quy tắc / giữ</th>
            <th>Tỷ lệ thắng</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ s, gap }) => {
            const a = Math.min(1, Math.abs(gap) / max);
            return (
              <tr key={s.sector} className={s.sector === sector ? "selected" : ""}>
                <th scope="row">
                  <button className="backtest-sector-link" onClick={() => choose(s.sector === sector ? "" : s.sector)}>
                    {s.sector}
                  </button>
                </th>
                <td>
                  {s.count}/{s.requested}
                </td>
                <td className={tone(s.results.rule_v1.return)}>{signed(s.results.rule_v1.return)}</td>
                <td className={tone(s.results.hold.return)}>{signed(s.results.hold.return)}</td>
                <td>
                  <span
                    className={`bt-cell ${gap >= 0 ? "up" : "down"}`}
                    style={{ background: gap >= 0 ? `rgba(5,115,77,${0.08 + a * 0.22})` : `rgba(179,38,59,${0.08 + a * 0.22})` }}
                  >
                    {gap >= 0 ? "▲ " : "▼ "}
                    {points(gap)}
                  </span>
                </td>
                <td>
                  {percent(s.results.rule_v1.max_drawdown)} / {percent(s.results.hold.max_drawdown)}
                </td>
                <td>{percent(s.results.rule_v1.win_rate)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function StockResults({ run, sector, pinned }: { run: string; sector: string; pinned: string | null }) {
  const [scope, setScope] = useState("eligible");
  const [draft, setDraft] = useState("");
  const [query, setQuery] = useState("");
  const [offset, setOffset] = useState(0);
  const listTop = useRef<HTMLDivElement>(null);
  const params = new URLSearchParams({ run_id: run, sector, q: query, scope, limit: String(PAGE), offset: String(offset) });
  const stocks = useApi<StockPage>(`/api/v1/backtests/rules/stocks?${params}`, 0, true);
  const pages = Math.max(1, Math.ceil((stocks.data?.total ?? 0) / PAGE));
  function goPage(next: number) {
    setOffset(next);
    const node = listTop.current;
    if (node) node.scrollTop = 0;
    if (node && node.getBoundingClientRect().top < 0) {
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      node.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
    }
  }
  function search(e: FormEvent) {
    e.preventDefault();
    setQuery(draft.trim().toUpperCase());
    setOffset(0);
  }
  return (
    <>
      <div className="bt-list-tools">
        <form onSubmit={search} className="explore-search bt-search" role="search">
          <Search size={17} aria-hidden="true" />
          <label className="sr-only" htmlFor="bt-q">
            Tìm mã
          </label>
          <input id="bt-q" value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Tìm mã, ví dụ FPT" maxLength={20} />
          <button className="start-cta" type="submit">
            Tìm
          </button>
        </form>
        <div className="seg small" role="group" aria-label="Phạm vi danh sách">
          {[
            ["eligible", "Đủ cùng kỳ"],
            ["excluded", "Chưa đủ / bị loại"],
            ["all", "Tất cả"],
          ].map(([id, label]) => (
            <button
              key={id}
              type="button"
              aria-pressed={scope === id}
              onClick={() => {
                setScope(id);
                setOffset(0);
              }}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      <State loading={stocks.loading && !stocks.data} error={stocks.error} />
      <div ref={listTop} className={`backtest-table tall${stocks.refreshing ? " is-refreshing" : ""}`} aria-busy={stocks.refreshing}>
        <table>
          <thead>
            <tr>
              <th>Mã / doanh nghiệp</th>
              <th>Ngành</th>
              <th>Quy tắc</th>
              <th>Mua và giữ</th>
              <th>Chênh lệch</th>
              <th>Sharpe</th>
              <th>Sụt giảm lớn nhất</th>
              <th>GD</th>
              <th>
                <span className="sr-only">Chi tiết</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {stocks.data?.items.map((s) => {
              const rule = s.results.rule_v1;
              const hold = s.results.hold;
              const gap = rule && hold ? (rule.return - hold.return) * 100 : null;
              return (
                <tr key={s.ticker}>
                  <th scope="row">
                    <Link href={`/backtest/${s.ticker}${pinned ? `?run=${pinned}` : ""}`}>{s.ticker}</Link>
                    <small>{s.name}</small>
                    {!s.eligible && <span className="backtest-state excluded">{REASONS[s.reason] || s.reason}</span>}
                  </th>
                  <td>{s.sector}</td>
                  <td className={tone(rule?.return)}>{signed(rule?.return)}</td>
                  <td className={tone(hold?.return)}>{signed(hold?.return)}</td>
                  <td className={tone(gap)}>{points(gap)}</td>
                  <td>{number(rule?.sharpe, 2)}</td>
                  <td>{percent(rule?.max_drawdown)}</td>
                  <td>{number(rule?.trades)}</td>
                  <td>
                    <Link className="explore-open" href={`/backtest/${s.ticker}${pinned ? `?run=${pinned}` : ""}`}>
                      Chi tiết <ChevronRight size={15} aria-hidden="true" />
                    </Link>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {stocks.data?.items.length === 0 && (
        <Empty title="Không có mã khớp bộ lọc">
          Thử bỏ bộ lọc ngành, chọn “Tất cả” ở phạm vi, hoặc tìm theo mã chứng khoán (ví dụ FPT).
        </Empty>
      )}
      <div className="backtest-pagination pager">
        <button className="button" disabled={offset === 0 || stocks.loading || stocks.refreshing} onClick={() => goPage(Math.max(0, offset - PAGE))}>
          Trang trước
        </button>
        <span aria-live="polite">
          Trang {Math.floor(offset / PAGE) + 1}/{pages}
          {stocks.data ? ` · ${number(stocks.data.total)} mã` : ""}
          {stocks.refreshing ? " · đang tải…" : ""}
        </span>
        <button className="button" disabled={!stocks.data?.has_more || stocks.loading || stocks.refreshing} onClick={() => goPage(offset + PAGE)}>
          Trang sau
        </button>
      </div>
    </>
  );
}

export default function MarketBacktest() {
  const pinned = runParam(useSearchParams().get("run"));
  const report = useApi<Report>(`/api/v1/backtests/rules${pinned ? `?run_id=${pinned}` : ""}`);
  const d = report.data;
  const [sector, setSector] = useState("");
  const [range, setRange] = useState<number | null>(null);
  const [showConfig, setShowConfig] = useState(false);
  const run = d?.run_id;
  const detail = useApi<Sector>(
    run && sector ? `/api/v1/backtests/rules/sector?name=${encodeURIComponent(sector)}&run_id=${run}` : null,
  );
  const active = sector ? detail.data : d?.overall;
  const scopeName = sector || "toàn thị trường";
  const equity = useMemo(() => windowed(active?.equity ?? [], ["rule_v1", "hold"], range) as Equity[], [active, range]);
  const rule = active?.results.rule_v1;
  const hold = active?.results.hold;
  return (
    <div className="page-stack market-backtest">
      <div className="page-heading">
        <div>
          <div className="breadcrumb">Nghiên cứu / Backtest</div>
          <h1>Backtest quy tắc</h1>
          <p>
            Kiểm chứng một quy tắc kỹ thuật phổ biến trên dữ liệu lịch sử: nó có thật sự thắng chiến lược mua-và-giữ sau
            phí và thuế không? Kết quả được công bố trung thực, kể cả khi quy tắc thua.
          </p>
        </div>
        <a className="text-link bt-method-link" href="#phuong-phap">
          <Info size={15} aria-hidden="true" /> Phương pháp kiểm chứng
        </a>
      </div>
      <State error={report.error} />
      {report.loading && !d && <Skeleton rows={8} label="Đang đọc kết quả backtest" />}
      {d?.status === "pending" && (
        <Panel>
          <p>{d.message}</p>
        </Panel>
      )}
      {d && run && (
        <>
          <Panel className="bt-config">
            <div className="bt-fields">
              <div className="bt-field">
                <span>Chiến lược</span>
                <b>{STRATEGY}</b>
              </div>
              <label className="bt-field">
                <span>Phạm vi</span>
                <select value={sector} onChange={(e) => setSector(e.target.value)}>
                  <option value="">Toàn thị trường ({number(d.eligible)} mã)</option>
                  {d.sectors
                    .filter((s) => s.count > 0)
                    .map((s) => (
                      <option key={s.sector} value={s.sector}>
                        {s.sector} ({s.count} mã)
                      </option>
                    ))}
                </select>
              </label>
              <div className="bt-field">
                <span>Giai đoạn</span>
                <b>
                  {date(d.start)} – {date(d.end)}
                </b>
              </div>
              <div className="bt-field">
                <span>So sánh với</span>
                <b>Mua và giữ cùng rổ</b>
              </div>
            </div>
            <div className="bt-config-foot">
              <span>Đã tính phí, thuế bán và trượt giá · vốn 100 triệu đồng mỗi mã</span>
              <button type="button" className="explore-open as-button" aria-expanded={showConfig} onClick={() => setShowConfig((v) => !v)}>
                {showConfig ? "Ẩn cấu hình" : "Xem cấu hình chi tiết"}
              </button>
            </div>
            {showConfig && (
              <ul className="bt-config-detail">
                <li>
                  Mua khi cả 7 điều kiện cùng đạt sau một phiên chưa đạt: giá trên EMA29, EMA29 trên EMA50, MACD trên đường
                  tín hiệu, RSI14 từ 50 đến 70, khối lượng trên trung bình 20 phiên, VN-Index trên EMA50, GTGD từ 5 tỷ đồng/phiên.
                </li>
                <li>Bán khi giá đóng cửa ≤ EMA50, chạm mức dừng 2 ATR14, hoặc đủ 20 phiên. Lệnh khớp giá mở cửa phiên sau; tiền bán về T+2.</li>
                <li>
                  Phí {number(d.costs.fee * 100, 3)}% mỗi chiều, thuế bán {number(d.costs.tax * 100, 2)}%, trượt giá{" "}
                  {number(d.costs.slippage * 100, 2)}% mỗi chiều; lô 100 cổ phiếu, mỗi lệnh tối đa 10% GTGD bình quân.
                </li>
              </ul>
            )}
          </Panel>

          {sector && <State loading={detail.loading} error={detail.error} />}
          {active && rule && hold ? (
            <>
              <div className="bt-kpis">
                <Kpi label="Lợi suất tích lũy" value={signed(rule.return)} cls={tone(rule.return)} sub={`Mua và giữ ${signed(hold.return)}`} />
                <Kpi label="CAGR" value={signed(rule.cagr)} cls={tone(rule.cagr)} sub={`Mua và giữ ${signed(hold.cagr)}`} />
                <Kpi label="Sụt giảm lớn nhất" value={percent(rule.max_drawdown)} cls="negative" sub={`Mua và giữ ${percent(hold.max_drawdown)}`} />
                <Kpi label="Sharpe" value={number(rule.sharpe, 2)} sub={`Mua và giữ ${number(hold.sharpe, 2)}`} />
                <Kpi label="Tỷ lệ thắng" value={percent(rule.win_rate)} sub={`${number(rule.trades)} giao dịch hoàn tất`} />
              </div>

              <div className="sector-row">
                <Panel className="vn30-panel">
                  <div className="vn30-table-head">
                    <h2>Đường vốn tích lũy · {scopeName}</h2>
                    <div className="seg small" role="group" aria-label="Khoảng thời gian">
                      {[
                        [365, "1 năm"],
                        [730, "2 năm"],
                        [null, "Toàn kỳ"],
                      ].map(([v, label]) => (
                        <button key={String(label)} type="button" aria-pressed={range === v} onClick={() => setRange(v as number | null)}>
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>
                  {equity.length ? <EquityChart rows={equity} /> : <p className="footnote">Chưa có đường vốn cho phạm vi này.</p>}
                  <p className="footnote">
                    Gốc 100 ở đầu khoảng đã chọn. Vốn {number((active.capital ?? 0) / 1e9, 1)} tỷ đồng chia đều {number(active.count)} mã, không tái
                    cân bằng.
                  </p>
                </Panel>
                <Verdict active={active} d={d} scopeName={scopeName} />
              </div>

              {!!equity.length && (
                <Panel className="vn30-panel">
                  <h2>Mức sụt giảm từ đỉnh</h2>
                  <DrawdownChart rows={equity} />
                  <p className="footnote">
                    Đỏ: quy tắc; nét đứt: mua và giữ. Quy tắc đứng ngoài thị trường phần lớn thời gian nên sụt giảm nông hơn,
                    đổi lại bỏ lỡ các nhịp tăng.
                  </p>
                </Panel>
              )}
            </>
          ) : (
            active &&
            !detail.loading && <p className="notice">Phạm vi này chưa có mã đủ dữ liệu cho kỳ so sánh chung.</p>
          )}

          <Panel className="vn30-panel">
            <div className="vn30-table-head">
              <h2>Hiệu quả theo ngành</h2>
              <small className="footnote">Xếp theo chênh lệch với mua và giữ; bấm tên ngành để xem riêng</small>
            </div>
            <SectorHeat d={d} sector={sector} choose={setSector} />
          </Panel>

          <Panel className="vn30-panel">
            <div className="vn30-table-head">
              <h2>Kết quả chi tiết theo cổ phiếu{sector ? ` · ${sector}` : ""}</h2>
              <small className="footnote">Bấm một mã để xem biểu đồ điểm mua/bán và nhật ký giao dịch</small>
            </div>
            <StockResults key={sector} run={run} sector={sector} pinned={pinned} />
          </Panel>

          <Panel className="vn30-panel" >
            <h2 id="phuong-phap">Phương pháp kiểm chứng và bài học</h2>
            <ul className="backtest-lessons">
              <li>
                Một bộ chỉ báo phổ biến với ngưỡng cố định không bảo đảm thắng thị trường sau phí và thuế. Kết quả quá khứ không
                phải dự báo.
              </li>
              <li>{d.methodology}</li>
              <li>
                {number(d.requested)} mã trong danh mục, {number(d.eligible)} mã đủ cùng kỳ; {number(d.excluded)} mã bị loại khỏi
                tổng hợp ({Object.entries(d.exclusions).map(([k, n]) => `${REASONS[k] || k} ${number(n)}`).join(", ")}).
              </li>
              <li>{SOURCE_NOTE}</li>
            </ul>
            <p className="footnote">
              Lượt tính {run} · {d.version} · tính {date(d.created_at)}. Mô phỏng trên lịch sử, chưa phải kiểm chứng ngoài mẫu
              độc lập; danh mục hiện tại có thiên lệch sống sót. Không thay đổi bản đánh giá cơ bản hay giá hợp lý ước tính.
            </p>
          </Panel>
          <p className="backtest-disclaimer">{d.disclaimer}</p>
        </>
      )}
    </div>
  );
}
