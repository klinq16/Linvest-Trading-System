"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ChartTooltip, endLabel } from "@/components/ui/chart-parts";
import { CHART, axisDate, axisProps, spanDays } from "@/lib/chart-theme";
import { Badge, Empty, Panel, SectionTitle, State } from "@/components/ui/common";
import { useApi } from "@/lib/api/client";
import { date, number, percent } from "@/lib/format";
import "./market.css";

type Stats = {
  return: number;
  cagr: number;
  sharpe: number;
  max_drawdown: number;
  trades?: number;
  win_rate?: number | null;
  open_positions?: number;
};
type Equity = { time: string; rule_v1: number; hold: number };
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
  industry: string;
  exchange: string;
  status: string;
  eligible: boolean;
  reason: string;
  start: string | null;
  end: string | null;
  results: Record<string, Stats>;
};
type StockPage = {
  items: Stock[];
  total: number;
  has_more: boolean;
  offset: number;
};
type Detail = {
  summary: Stock;
  backtest?: {
    start: string;
    end: string;
    equity?: Equity[];
    results: Record<string, Stats>;
    vnindex: Stats;
    note: string;
    capital: number;
  };
  source?: string;
  disclaimer: string;
  message?: string;
};
// The backtest needs 3+ years of history for ~1,560 symbols; SSI serves 89-day
// windows (about 30 s per symbol), so the long series come from a public source.
const SOURCE_NOTE =
  "Dữ liệu chính của Linvest là SSI FastConnect. Riêng chuỗi giá dài cho backtest toàn thị trường lấy từ nguồn công khai Vietcap; " +
  "đối chiếu 30 mã VN30 trong 3 năm, hai nguồn khớp nhau và không có phiên giảm vượt biên độ sàn, tức giá đã điều chỉnh cổ tức/chia tách.";

const reasons: Record<string, string> = {
  ready: "Đủ cùng kỳ",
  no_data: "Chưa có giá",
  failed: "Lỗi nguồn giá",
  stale_price: "Thiếu phiên cuối",
  insufficient_history: "Lịch sử ngắn",
  insufficient_indicators: "Thiếu chỉ báo",
  insufficient_data: "Chưa đủ dữ liệu",
  calculation_failed: "Chưa tính được",
  suspected_unadjusted_price: "Nghi giá chưa điều chỉnh quyền",
};

function StatsTable({
  results,
  benchmark,
}: {
  results: Record<string, Stats>;
  benchmark?: Stats;
}) {
  const rows: [string, Stats][] = Object.entries(results);
  if (benchmark) rows.push(["vnindex", benchmark]);
  return (
    <div className="backtest-table">
      <table>
        <thead>
          <tr>
            <th>Phương án</th>
            <th>Lợi suất</th>
            <th>CAGR</th>
            <th>Sharpe</th>
            <th>Sụt giảm lớn nhất</th>
            <th>GD hoàn tất</th>
            <th>Tỷ lệ thắng</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(([key, s]) => (
            <tr key={key}>
              <th scope="row">
                {key === "rule_v1"
                  ? "Quy tắc EMA / MACD / RSI"
                  : key === "hold"
                    ? "Mua và giữ cùng rổ, sau chi phí"
                    : "VN-Index · bối cảnh (theo vốn hóa)"}
              </th>
              <td>{percent(s.return)}</td>
              <td>{percent(s.cagr)}</td>
              <td>{number(s.sharpe, 2)}</td>
              <td>{percent(s.max_drawdown)}</td>
              <td>{number(s.trades)}</td>
              <td>{percent(s.win_rate)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function EquityChart({ rows }: { rows: Equity[] }) {
  const span = spanDays(rows[0]?.time, rows.at(-1)?.time);
  return (
    <div
      className="backtest-equity"
      role="img"
      aria-label="Đường vốn quy tắc và mua giữ, chuẩn hóa vốn ban đầu 100"
    >
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={rows} margin={{ top: 14, right: 118, left: 0, bottom: 8 }}>
          <CartesianGrid stroke={CHART.grid} vertical={false} />
          <XAxis
            dataKey="time"
            {...axisProps}
            tickFormatter={axisDate(span)}
            minTickGap={48}
          />
          <YAxis
            width={48}
            domain={["auto", "auto"]}
            {...axisProps}
            tickFormatter={(v) => number(Number(v), 0)}
          />
          <ReferenceLine y={100} stroke={CHART.reference} strokeDasharray="4 4" />
          <Tooltip
            content={<ChartTooltip against="hold" againstLabel="mua và giữ" />}
          />
          <Line
            name="Quy tắc"
            type="linear"
            dataKey="rule_v1"
            stroke={CHART.rule}
            dot={false}
            strokeWidth={2.2}
            isAnimationActive={false}
            label={endLabel("Quy tắc", CHART.rule, rows.length)}
          />
          <Line
            name="Mua và giữ"
            type="linear"
            dataKey="hold"
            stroke={CHART.hold}
            dot={false}
            strokeWidth={2}
            isAnimationActive={false}
            label={endLabel("Mua và giữ", CHART.hold, rows.length)}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

// Educational verdict generated from the published numbers, never hand-written.
function Conclusion({ d }: { d: Report }) {
  const rule = d.overall.results.rule_v1;
  const hold = d.overall.results.hold;
  if (!rule || !hold) return null;
  const beatsHold = rule.return > hold.return;
  const shallower = rule.max_drawdown > hold.max_drawdown;
  const beatsIndex = d.vnindex && rule.return > d.vnindex.return;
  return (
    <Panel className="backtest-conclusion">
      <SectionTitle
        title="Kết luận: quy tắc kỹ thuật phổ biến có thắng thị trường không?"
        sub={`${number(d.eligible)} mã đủ cùng kỳ · ${date(d.start)} – ${date(d.end)} · đã trừ phí, thuế, trượt giá`}
      />
      <div className="backtest-verdict">
        <div>
          <span>Quy tắc EMA/MACD/RSI</span>
          <strong className={rule.return >= 0 ? "positive" : "negative"}>
            {percent(rule.return)}
          </strong>
          <small>Sụt giảm lớn nhất {percent(rule.max_drawdown)}</small>
        </div>
        <div>
          <span>Mua và giữ cùng rổ (chia đều vốn)</span>
          <strong className={hold.return >= 0 ? "positive" : "negative"}>
            {percent(hold.return)}
          </strong>
          <small>Sụt giảm lớn nhất {percent(hold.max_drawdown)}</small>
        </div>
        {d.vnindex && (
          <div>
            <span>VN-Index · bối cảnh</span>
            <strong className={d.vnindex.return >= 0 ? "positive" : "negative"}>
              {percent(d.vnindex.return)}
            </strong>
            <small>Sụt giảm lớn nhất {percent(d.vnindex.max_drawdown)}</small>
          </div>
        )}
      </div>
      <ul className="backtest-lessons">
        <li>
          <strong>
            {beatsHold
              ? "Quy tắc có lợi suất cao hơn mua-và-giữ cùng rổ"
              : "Quy tắc không thắng mua-và-giữ cùng rổ"}
          </strong>{" "}
          trong kỳ này, sau chi phí giao dịch.
          {shallower
            ? ` Đổi lại, mức sụt giảm lớn nhất nhỏ hơn (${percent(rule.max_drawdown)} so với ${percent(hold.max_drawdown)}): quy tắc đứng ngoài thị trường phần lớn thời gian nên giảm rủi ro nhưng cũng bỏ lỡ đà tăng.`
            : ""}
        </li>
        {d.vnindex && (
          <li>
            {beatsIndex ? "Quy tắc cao hơn VN-Index." : "Quy tắc thấp hơn VN-Index."}{" "}
            VN-Index tính theo vốn hóa nên phụ thuộc nhiều vào vài mã lớn, còn
            rổ ở đây chia đều vốn cho từng mã đủ dữ liệu. Vì vậy chênh lệch với
            VN-Index không chỉ do quy tắc; so với mua-và-giữ cùng rổ mới là phép
            so sánh công bằng.
          </li>
        )}
        <li>
          Bài học: một bộ chỉ báo phổ biến, ngưỡng cố định, không bảo đảm thắng
          thị trường sau phí và thuế. Kết quả quá khứ không phải dự báo; danh
          mục hiện tại có thiên lệch sống sót.
        </li>
      </ul>
    </Panel>
  );
}

function StockDetail({
  ticker,
  run,
  close,
}: {
  ticker: string;
  run: string;
  close: () => void;
}) {
  useEffect(() => {
    document.querySelector(".backtest-detail")?.scrollIntoView({
      block: "start",
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "instant"
        : "smooth",
    });
  }, [ticker]);
  const result = useApi<Detail>(
    `/api/v1/backtests/rules/stocks/${encodeURIComponent(ticker)}?run_id=${run}`,
  );
  const d = result.data;
  return (
    <Panel className="backtest-detail">
      <SectionTitle
        title={`Backtest ${ticker}`}
        action={
          <button className="button" onClick={close}>
            Đóng chi tiết
          </button>
        }
      />
      <State loading={result.loading} error={result.error} />
      {d && (
        <>
          <p>
            {d.summary.name} · {d.summary.sector}
          </p>
          <p className="footnote">
            {date(d.backtest?.start)} – {date(d.backtest?.end)} · Vốn{" "}
            {number((d.backtest?.capital ?? 1e8) / 1e6)} triệu VND
          </p>
          {d.message && <p className="notice">{d.message}</p>}
          {d.backtest ? (
            <>
              <StatsTable
                results={d.backtest.results}
                benchmark={d.backtest.vnindex}
              />
              {d.backtest.equity?.length ? (
                <EquityChart rows={d.backtest.equity} />
              ) : (
                <p className="footnote">
                  Lượt backtest này chưa lưu đường vốn theo mã; chạy lại tác
                  vụ backtest để có biểu đồ riêng.
                </p>
              )}
            </>
          ) : (
            <p>Chưa đủ lịch sử để chạy backtest cho mã này.</p>
          )}
          <p className="footnote">{d.backtest?.note}</p>
          <p className="footnote">
            Nguồn bổ trợ: {d.source} · {d.disclaimer}
          </p>
          <Link
            className="text-link"
            href={`/stock/${ticker}?tab=recommendation`}
          >
            Mở phân tích và đánh giá vị thế {ticker}
          </Link>
        </>
      )}
    </Panel>
  );
}

export default function MarketBacktest() {
  const report = useApi<Report>("/api/v1/backtests/rules");
  const d = report.data;
  const [sector, setSector] = useState("");
  const [scope, setScope] = useState("all");
  const [draft, setDraft] = useState("");
  const [query, setQuery] = useState("");
  const [offset, setOffset] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const run = d?.run_id;
  const detail = useApi<Sector>(
    run && sector
      ? `/api/v1/backtests/rules/sector?name=${encodeURIComponent(sector)}&run_id=${run}`
      : null,
  );
  const params = new URLSearchParams({
    run_id: run || "",
    sector,
    q: query,
    scope,
    limit: "50",
    offset: String(offset),
  });
  const stocks = useApi<StockPage>(
    run ? `/api/v1/backtests/rules/stocks?${params}` : null,
    0,
    true,
  );
  const listTop = useRef<HTMLDivElement>(null);
  const pages = Math.max(1, Math.ceil((stocks.data?.total ?? 0) / 50));
  function goPage(next: number) {
    setOffset(next);
    // Keep the reader at the start of the list, not at the pager below it.
    const node = listTop.current;
    if (node) node.scrollTop = 0;
    if (node && node.getBoundingClientRect().top < 0) {
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      node.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
    }
  }
  const active = sector ? detail.data : d?.overall;
  function chooseSector(value: string) {
    setSector(value);
    setOffset(0);
    setSelected(null);
  }
  function search(event: FormEvent) {
    event.preventDefault();
    const ticker = draft.trim().toUpperCase();
    setQuery(ticker);
    setOffset(0);
    // A ticker search opens that stock's own result instead of the aggregate.
    setSelected(/^[A-Z0-9]{3,12}$/.test(ticker) ? ticker : null);
  }
  return (
    <div className="page-stack market-backtest">
      <div className="page-heading">
        <div>
          <div className="breadcrumb">Nghiên cứu / Backtest</div>
          <h1>Kiểm tra quy tắc trên các ngành.</h1>
          <p>
            Trang này dùng để học: các quy tắc kỹ thuật phổ biến (EMA29/EMA50,
            MACD, RSI) có thật sự thắng thị trường sau phí và thuế không? Kết
            quả được công bố trung thực, kể cả khi quy tắc thua.
          </p>
        </div>
        <Badge tone="blue">Quy tắc cố định · Không dùng ML</Badge>
      </div>
      <State loading={report.loading} error={report.error} />
      {d?.status === "pending" && (
        <Panel>
          <p>{d.message}</p>
        </Panel>
      )}
      {d && run && (
        <>
          <Conclusion d={d} />
          <Panel>
            <div className="backtest-coverage">
              <div>
                <span>Mã trong danh mục</span>
                <strong>{number(d.requested)}</strong>
              </div>
              <div>
                <span>Đủ cùng kỳ so sánh</span>
                <strong>{number(d.eligible)}</strong>
              </div>
              <div>
                <span>Chưa đủ / bị loại</span>
                <strong>{number(d.excluded)}</strong>
              </div>
              <div>
                <span>Phiên kết thúc</span>
                <strong>{date(d.end)}</strong>
              </div>
            </div>
            <p className="footnote">
              {date(d.start)} – {date(d.end)} · Tính {date(d.created_at)} · Nguồn
              bổ trợ: {d.source}
            </p>
            <p className="footnote">{SOURCE_NOTE}</p>
            <p className="footnote">
              Phí mỗi chiều {number(d.costs.fee * 100, 3)}%, thuế bán{" "}
              {number(d.costs.tax * 100, 3)}%, trượt giá mỗi chiều{" "}
              {number(d.costs.slippage * 100, 3)}%.
            </p>
            <p>{d.methodology}</p>
            <details>
              <summary>Xem lý do loại khỏi tổng hợp</summary>
              <ul>
                {Object.entries(d.exclusions).map(([key, n]) => (
                  <li key={key}>
                    {reasons[key] || key}: {number(n)} mã
                  </li>
                ))}
              </ul>
            </details>
          </Panel>
          <Panel>
            <div className="backtest-controls">
              <label>
                Ngành
                <select
                  value={sector}
                  onChange={(e) => chooseSector(e.target.value)}
                >
                  <option value="">Toàn bộ ngành</option>
                  {d.sectors.map((s) => (
                    <option key={s.sector} value={s.sector}>
                      {s.sector} ({s.count}/{s.requested})
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Độ phủ danh sách
                <select
                  value={scope}
                  onChange={(e) => {
                    setScope(e.target.value);
                    setOffset(0);
                  }}
                >
                  <option value="all">Tất cả mã</option>
                  <option value="eligible">Đủ cùng kỳ</option>
                  <option value="excluded">Chưa đủ / bị loại</option>
                </select>
              </label>
              <form onSubmit={search}>
                <label>
                  Tìm mã trong danh sách
                  <input
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    placeholder="Ví dụ: FPT"
                    maxLength={20}
                  />
                </label>
                <button className="button" type="submit">
                  Tìm
                </button>
              </form>
            </div>
          </Panel>
          <Panel>
            <SectionTitle
              title={sector ? `Tổng hợp ngành ${sector}` : "Tổng hợp các ngành"}
              sub="Vốn ban đầu bằng nhau cho từng mã, không tái cân bằng"
            />
            {sector && <State loading={detail.loading} error={detail.error} />}
            {active?.count ? (
              <>
                <StatsTable results={active.results} benchmark={d.vnindex} />
                {!!active.equity?.length && (
                  <EquityChart rows={active.equity} />
                )}
                <p className="footnote">
                  {active.count} mã · Vốn ban đầu{" "}
                  {number((active.capital ?? 0) / 1e9, 2)} tỷ VND. Tỷ lệ thắng
                  tính theo số giao dịch hoàn tất; drawdown tính từ đường vốn
                  tổng hợp. Vị thế còn mở được định giá theo giá đóng cửa, chưa
                  trừ chi phí thoát giả định.
                </p>
              </>
            ) : (
              active &&
              !detail.loading && (
                <p className="notice">
                  Ngành này chưa có mã đủ dữ liệu cho kỳ so sánh chung.
                </p>
              )
            )}
          </Panel>
          <Panel>
            <SectionTitle
              title="So sánh theo ngành"
              sub="Cùng kỳ và cùng bộ quy tắc; các mã thiếu dữ liệu được công bố riêng"
            />
            <div className="backtest-table">
              <table>
                <thead>
                  <tr>
                    <th>Ngành</th>
                    <th>Đủ / tổng</th>
                    <th>Lợi suất quy tắc</th>
                    <th>Mua và giữ</th>
                    <th>Sụt giảm lớn nhất</th>
                    <th>GD hoàn tất</th>
                    <th>Tỷ lệ thắng</th>
                  </tr>
                </thead>
                <tbody>
                  {d.sectors.map((s) => (
                    <tr
                      key={s.sector}
                      className={s.sector === sector ? "selected" : ""}
                    >
                      <th scope="row">
                        <button
                          className="backtest-sector-link"
                          onClick={() => chooseSector(s.sector)}
                        >
                          {s.sector}
                        </button>
                      </th>
                      <td>
                        {s.count}/{s.requested}
                      </td>
                      <td>{percent(s.results.rule_v1?.return)}</td>
                      <td>{percent(s.results.hold?.return)}</td>
                      <td>{percent(s.results.rule_v1?.max_drawdown)}</td>
                      <td>{number(s.results.rule_v1?.trades)}</td>
                      <td>{percent(s.results.rule_v1?.win_rate)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>
          <Panel>
            <SectionTitle
              title="Kết quả từng cổ phiếu"
              sub={
                stocks.data
                  ? `${number(stocks.data.total)} mã theo bộ lọc · 50 mã mỗi trang`
                  : "Đang đọc kết quả đã tính"
              }
            />
            <State loading={stocks.loading} error={stocks.error} />
            <div
              ref={listTop}
              className={`backtest-table tall${stocks.refreshing ? " is-refreshing" : ""}`}
              aria-busy={stocks.refreshing}
            >
              <table>
                <thead>
                  <tr>
                    <th>Mã / doanh nghiệp</th>
                    <th>Ngành</th>
                    <th>Độ phủ</th>
                    <th>Lợi suất</th>
                    <th>Sụt giảm lớn nhất</th>
                    <th>GD hoàn tất</th>
                    <th>Chi tiết</th>
                  </tr>
                </thead>
                <tbody>
                  {stocks.data?.items.map((s) => (
                    <tr key={s.ticker}>
                      <th scope="row">
                        <Link href={`/stock/${s.ticker}?tab=recommendation`}>
                          {s.ticker}
                        </Link>
                        <small>{s.name}</small>
                      </th>
                      <td>{s.sector}</td>
                      <td>
                        <span
                          className={`backtest-state ${s.eligible ? "ready" : "excluded"}`}
                        >
                          {reasons[s.reason] || s.reason}
                        </span>
                      </td>
                      <td>{percent(s.results.rule_v1?.return)}</td>
                      <td>{percent(s.results.rule_v1?.max_drawdown)}</td>
                      <td>{number(s.results.rule_v1?.trades)}</td>
                      <td>
                        <button
                          className="button"
                          onClick={() => setSelected(s.ticker)}
                        >
                          Xem {s.ticker}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {stocks.data?.items.length === 0 && (
              <Empty title="Không có mã khớp bộ lọc">
                Thử bỏ bộ lọc ngành, chọn “Tất cả” ở phạm vi, hoặc tìm theo mã
                chứng khoán (ví dụ FPT).
              </Empty>
            )}
            <div className="backtest-pagination pager">
              <button
                className="button"
                disabled={offset === 0 || stocks.loading || stocks.refreshing}
                onClick={() => goPage(Math.max(0, offset - 50))}
              >
                Trang trước
              </button>
              <span aria-live="polite">
                Trang {Math.floor(offset / 50) + 1}/{pages}
                {stocks.data ? ` · ${number(stocks.data.total)} mã` : ""}
                {stocks.refreshing ? " · đang tải…" : ""}
              </span>
              <button
                className="button"
                disabled={!stocks.data?.has_more || stocks.loading || stocks.refreshing}
                onClick={() => goPage(offset + 50)}
              >
                Trang sau
              </button>
            </div>
          </Panel>
          {selected && (
            <StockDetail
              key={`${run}:${selected}`}
              ticker={selected}
              run={run}
              close={() => setSelected(null)}
            />
          )}
          <p className="backtest-disclaimer">{d.disclaimer}</p>
          <p className="footnote">
            Lượt tính {run} · {d.version}. Kết quả là mô phỏng trên lịch sử,
            chưa phải kiểm chứng ngoài mẫu độc lập. Không thay đổi bản đánh
            giá cơ bản hay giá hợp lý ước tính.
          </p>
        </>
      )}
    </div>
  );
}
