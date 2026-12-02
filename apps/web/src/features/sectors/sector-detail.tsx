"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, type ReactNode } from "react";
import { ChevronLeft, ChevronRight, Search } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  LabelList,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useApi } from "@/lib/api/client";
import { Change, Empty, Panel, Skeleton, State } from "@/components/ui/common";
import { ChartTooltip, endLabel } from "@/components/ui/chart-parts";
import { CHART, axisDate, axisProps, spanDays } from "@/lib/chart-theme";
import { date, number, percent } from "@/lib/format";
import { CountBars } from "@/features/universe/vn30-charts";
import { SectorIcon, multiple, trillion, type Period, type SectorSummary } from "./common";

type Member = {
  ticker: string;
  name: string;
  exchange: string;
  industry: string;
  market_cap: number | null;
  pe: number | null;
  pb: number | null;
  reported: boolean;
  roe: number | null;
  roa: number | null;
  net_margin: number | null;
  bank_nim: number | null;
  debt_to_assets: number | null;
  returns: Record<Period, number | null>;
};
type History = { year: number; roe: number | null; roa: number | null; profit: number | null; revenue: number | null; profit_sample?: number };
type Detail = {
  year: number;
  as_of: string | null;
  sector: SectorSummary & { history: History[] };
  others: { name: string; slug: string }[];
  market_medians: { pe: number | null; pb: number | null; roe: number | null };
  members: Member[];
  index: { points: { time: string; sector: number; vnindex: number }[]; members: string[]; cap_share: number | null } | null;
  note: string;
  index_note: string;
};

const TABS = [
  { id: "overview", label: "Tổng quan" },
  { id: "companies", label: "Doanh nghiệp trong ngành" },
] as const;

function HealthList({ s }: { s: Detail["sector"] }) {
  const m = s.medians;
  const items: { label: string; value: string }[] = s.bank
    ? [
        { label: "ROE", value: percent(m.roe) },
        { label: "ROA", value: percent(m.roa) },
        { label: "NIM (biên lãi thuần)", value: percent(m.bank_nim) },
        { label: "CIR (chi phí / thu nhập)", value: percent(m.bank_cir) },
        { label: "LDR (cho vay / huy động)", value: percent(m.bank_ldr) },
        { label: "Chi phí tín dụng", value: percent(m.bank_credit_cost) },
      ]
    : [
        { label: "ROE", value: percent(m.roe) },
        { label: "ROA", value: percent(m.roa) },
        { label: "Biên lợi nhuận gộp", value: percent(m.gross_margin) },
        { label: "Biên lợi nhuận ròng", value: percent(m.net_margin) },
        { label: "Nợ / tổng tài sản", value: percent(m.debt_to_assets) },
        { label: "Thanh toán hiện hành", value: m.current_ratio == null ? "—" : `${number(m.current_ratio, 2)} lần` },
      ];
  return (
    <dl className="health-list">
      {items.map((i) => (
        <div key={i.label}>
          <dt>{i.label} trung vị</dt>
          <dd>{i.value}</dd>
        </div>
      ))}
    </dl>
  );
}

function IndexChart({ d }: { d: Detail }) {
  const pts = d.index?.points ?? [];
  if (!d.index || pts.length < 20)
    return (
      <Empty title="Chưa đủ lịch sử giá">
        Hệ thống chỉ lưu nến ngày cho các mã lớn; ngành này chưa có đủ mã có lịch sử để dựng chỉ số.
      </Empty>
    );
  const first = pts[0].time;
  const last = pts.at(-1)!.time;
  return (
    <>
      <div className="sector-chart">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={pts} margin={{ top: 12, right: 96, left: 0, bottom: 4 }}>
            <CartesianGrid stroke={CHART.grid} vertical={false} />
            <XAxis dataKey="time" {...axisProps} tickFormatter={axisDate(spanDays(first, last))} minTickGap={36} />
            <YAxis domain={["auto", "auto"]} {...axisProps} width={44} tickFormatter={(v) => number(Number(v), 0)} />
            <Tooltip content={<ChartTooltip against="vnindex" againstLabel="VN-Index" digits={1} />} />
            <Line
              type="monotone"
              dataKey="sector"
              name={d.sector.name}
              stroke={CHART.stock}
              strokeWidth={2.2}
              dot={false}
              isAnimationActive={false}
              label={endLabel("Ngành", CHART.stock, pts.length)}
            />
            <Line
              type="monotone"
              dataKey="vnindex"
              name="VN-Index"
              stroke={CHART.vnindex}
              strokeWidth={1.6}
              strokeDasharray="5 4"
              dot={false}
              isAnimationActive={false}
              label={endLabel("VN-Index", CHART.vnindex, pts.length)}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <p className="footnote">
        Gốc 100 ở phiên {date(first)}. Gồm {d.index.members.length} mã ({d.index.members.join(", ")}), chiếm{" "}
        {percent(d.index.cap_share)} vốn hóa ngành. {d.index_note}
      </p>
    </>
  );
}

function ProfitChart({ h }: { h: History[] }) {
  const data = h
    .filter((x) => x.profit != null)
    .map((x, i, arr) => ({
      year: String(x.year),
      profit: x.profit! / 1e12,
      growth: i > 0 && arr[i - 1].profit ? (x.profit! / arr[i - 1].profit! - 1) * 100 : null,
    }));
  if (!data.length) return <p className="footnote">Chưa đủ doanh nghiệp có lợi nhuận đủ các năm.</p>;
  return (
    <>
      <div className="sector-chart short">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 22, right: 8, left: 0, bottom: 4 }}>
            <CartesianGrid stroke={CHART.grid} vertical={false} />
            <XAxis dataKey="year" {...axisProps} />
            <YAxis {...axisProps} width={44} tickFormatter={(v) => number(Number(v), 0)} />
            <Tooltip
              cursor={{ fill: "#f1f4f9" }}
              content={<ChartTooltip digits={1} unit=" nghìn tỷ" labelFormat={(l) => `Năm ${l}`} />}
            />
            <Bar dataKey="profit" name="LNST" fill={CHART.stock} radius={[5, 5, 0, 0]} isAnimationActive={false}>
              <LabelList
                dataKey="growth"
                position="top"
                fontSize={11}
                fill={CHART.tick}
                formatter={(v: unknown) => (v == null ? "" : `${Number(v) >= 0 ? "+" : ""}${number(Number(v), 0)}%`)}
              />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
      <p className="footnote">
        Tổng LNST (nghìn tỷ đồng) của cùng {number(h[0]?.profit_sample)} doanh nghiệp có số liệu đủ các năm, để số
        doanh nghiệp niêm yết thêm không bị đọc thành tăng trưởng. Số trên cột: tăng/giảm so với năm trước.
      </p>
    </>
  );
}

function ReturnsChart({ h }: { h: History[] }) {
  const data = h.map((x) => ({
    year: String(x.year),
    roe: x.roe == null ? null : x.roe * 100,
    roa: x.roa == null ? null : x.roa * 100,
  }));
  return (
    <div className="sector-chart short">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 12, right: 64, left: 0, bottom: 4 }}>
          <CartesianGrid stroke={CHART.grid} vertical={false} />
          <XAxis dataKey="year" {...axisProps} />
          <YAxis {...axisProps} width={40} tickFormatter={(v) => `${number(Number(v), 0)}%`} />
          <Tooltip content={<ChartTooltip digits={1} unit="%" labelFormat={(l) => `Năm ${l}`} />} />
          <Line dataKey="roe" name="ROE" stroke={CHART.stock} strokeWidth={2.2} isAnimationActive={false} label={endLabel("ROE", CHART.stock, data.length)} />
          <Line dataKey="roa" name="ROA" stroke={CHART.hold} strokeWidth={2} isAnimationActive={false} label={endLabel("ROA", CHART.hold, data.length)} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

type SortKey = "market_cap" | "pe" | "pb" | "roe" | "roa" | "net_margin" | "bank_nim" | "r1m";
const PAGE = 20;

function Companies({ d, industry, setIndustry }: { d: Detail; industry: string | null; setIndustry: (v: string | null) => void }) {
  const [q, setQ] = useState("");
  const [shown, setShown] = useState(PAGE);
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({ key: "market_cap", dir: -1 });
  const bank = d.sector.bank;
  const val = (m: Member, k: SortKey) => (k === "r1m" ? m.returns["1m"] : m[k]);
  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return d.members
      .filter((m) => !industry || m.industry === industry)
      .filter((m) => !needle || m.ticker.toLowerCase().includes(needle) || m.name.toLowerCase().includes(needle))
      .sort((a, b) => {
        const x = val(a, sort.key);
        const y = val(b, sort.key);
        if (x == null) return 1;
        if (y == null) return -1;
        return (x - y) * sort.dir;
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [d.members, industry, q, sort]);
  const head = (k: SortKey, label: ReactNode) => (
    <th className="numeric" aria-sort={sort.key === k ? (sort.dir > 0 ? "ascending" : "descending") : "none"}>
      <button
        type="button"
        className="sort-button"
        onClick={() => setSort((s) => ({ key: k, dir: s.key === k ? (s.dir === 1 ? -1 : 1) : -1 }))}
      >
        {label}
        {sort.key === k ? (sort.dir > 0 ? " ↑" : " ↓") : ""}
      </button>
    </th>
  );
  return (
    <>
      <div className="sector-filter">
        <label className="explore-search sector-search">
          <Search size={17} aria-hidden="true" />
          <span className="sr-only">Tìm doanh nghiệp trong ngành</span>
          <input value={q} onChange={(e) => { setQ(e.target.value); setShown(PAGE); }} placeholder="Tìm mã hoặc tên doanh nghiệp" />
        </label>
        {d.sector.industries.length > 1 && (
          <div className="news-chips" role="group" aria-label="Ngành cấp 2">
            <button type="button" aria-pressed={!industry} onClick={() => setIndustry(null)}>
              Tất cả <span>{d.members.length}</span>
            </button>
            {d.sector.industries.map((i) => (
              <button key={i.name} type="button" aria-pressed={industry === i.name} onClick={() => setIndustry(industry === i.name ? null : i.name)}>
                {i.name} <span>{i.count}</span>
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="table-scroll">
        <table className="sector-table members">
          <thead>
            <tr>
              <th>Doanh nghiệp</th>
              {head("market_cap", "Vốn hóa · nghìn tỷ")}
              {head("pe", "P/E")}
              {head("pb", "P/B")}
              {head("roe", "ROE")}
              {head("roa", "ROA")}
              {bank ? head("bank_nim", "NIM") : head("net_margin", "Biên LN ròng")}
              {head("r1m", "1 tháng")}
            </tr>
          </thead>
          <tbody>
            {rows.slice(0, shown).map((m) => (
              <tr key={m.ticker}>
                <th scope="row">
                  <Link className="explore-company" href={`/stock/${m.ticker}`}>
                    <span>
                      <b>{m.ticker}</b>
                      <small>
                        {m.name} · {m.exchange}
                      </small>
                    </span>
                  </Link>
                </th>
                <td className="numeric">{trillion(m.market_cap)}</td>
                <td className="numeric">{multiple(m.pe)}</td>
                <td className="numeric">{multiple(m.pb, 2)}</td>
                <td className="numeric">{percent(m.roe)}</td>
                <td className="numeric">{percent(m.roa)}</td>
                <td className="numeric">{percent(bank ? m.bank_nim : m.net_margin)}</td>
                <td className="numeric">
                  <Change value={m.returns["1m"]} points digits={1} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!rows.length && <p className="footnote">Không có doanh nghiệp khớp bộ lọc. Thử bỏ lọc ngành cấp 2 hoặc tìm theo tên khác.</p>}
      <div className="explore-pager">
        <span>
          Hiển thị {number(Math.min(shown, rows.length))}/{number(rows.length)} doanh nghiệp
        </span>
        {shown < rows.length && (
          <button type="button" className="button" onClick={() => setShown((n) => n + PAGE)}>
            Xem thêm {Math.min(PAGE, rows.length - shown)}
          </button>
        )}
      </div>
      <p className="footnote">
        P/E, P/B theo vốn hóa phiên {date(d.as_of)} và BCTC FY{d.year}; “—” khi lỗ, vốn chủ âm hoặc chưa có số liệu
        lợi nhuận. Bấm mã để mở hồ sơ doanh nghiệp.
      </p>
    </>
  );
}

export default function SectorDetail({ slug }: { slug: string }) {
  const router = useRouter();
  const r = useApi<Detail>(`/api/v1/sectors/detail?slug=${encodeURIComponent(slug)}`);
  const [tab, setTab] = useState<(typeof TABS)[number]["id"]>("overview");
  const [industry, setIndustry] = useState<string | null>(null);
  const d = r.data;
  const s = d?.sector;
  const openIndustry = (name: string | null) => {
    setIndustry(name);
    setTab("companies");
  };
  return (
    <div className="page-stack sector-page">
      <div className="breadcrumb">
        <Link href="/nganh" className="back-link">
          <ChevronLeft size={15} aria-hidden="true" /> Phân tích ngành
        </Link>{" "}
        / {s?.name ?? "…"}
      </div>
      <State error={r.error} />
      {r.loading && !d && <Skeleton rows={8} label="Đang tổng hợp số liệu ngành" />}
      {d && s && (
        <>
          <Panel className="sector-hero">
            <div className="sector-hero-head">
              <span className="sector-icon-lg">
                <SectorIcon slug={s.slug} size={26} />
              </span>
              <div>
                <h1>Ngành {s.name}</h1>
                <p>
                  {number(s.count)} doanh nghiệp · {number(s.reported)} có số liệu lợi nhuận FY{d.year} ·{" "}
                  {percent(s.cap_share)} vốn hóa thị trường
                </p>
              </div>
              <label className="explore-select sector-switch">
                <span className="sr-only">Đổi ngành</span>
                <select value={s.slug} onChange={(e) => router.push(`/nganh/${e.target.value}`)}>
                  {d.others.map((o) => (
                    <option key={o.slug} value={o.slug}>
                      {o.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <dl className="sector-hero-kpis">
              <div>
                <dt>P/E trung vị</dt>
                <dd>{multiple(s.medians.pe)}</dd>
                <small>Thị trường {multiple(d.market_medians.pe)}</small>
              </div>
              <div>
                <dt>P/B trung vị</dt>
                <dd>{multiple(s.medians.pb, 2)}</dd>
                <small>Thị trường {multiple(d.market_medians.pb, 2)}</small>
              </div>
              <div>
                <dt>ROE trung vị</dt>
                <dd>{percent(s.medians.roe)}</dd>
                <small>Thị trường {percent(d.market_medians.roe)}</small>
              </div>
              <div>
                <dt>ROA trung vị</dt>
                <dd>{percent(s.medians.roa)}</dd>
                <small>FY{d.year}</small>
              </div>
              <div>
                <dt>Hiệu suất 3 tháng</dt>
                <dd>
                  <Change value={s.performance["3m"]?.weighted} points digits={1} />
                </dd>
                <small>
                  1 tháng <Change value={s.performance["1m"]?.weighted} points digits={1} /> · 1 phiên{" "}
                  <Change value={s.performance["1d"]?.weighted} points digits={1} />
                </small>
              </div>
            </dl>
          </Panel>

          <div className="tabs sector-tabs" role="tablist" aria-label="Nội dung ngành">
            {TABS.map((t) => (
              <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} className={tab === t.id ? "selected" : ""} onClick={() => setTab(t.id)}>
                {t.label}
              </button>
            ))}
          </div>

          {tab === "overview" ? (
            <>
              <div className="sector-row">
                <Panel className="vn30-panel">
                  <h2>Hiệu suất ngành so với VN-Index · 1 năm</h2>
                  <IndexChart d={d} />
                </Panel>
                <Panel className="vn30-panel">
                  <h2>Sức khỏe tài chính</h2>
                  <HealthList s={s} />
                  <p className="footnote">Trung vị FY{d.year}, cần ít nhất 3 doanh nghiệp có số liệu.</p>
                </Panel>
              </div>
              <div className="sector-row even">
                <Panel className="vn30-panel">
                  <h2>Tăng trưởng lợi nhuận</h2>
                  <ProfitChart h={s.history} />
                </Panel>
                <Panel className="vn30-panel">
                  <h2>ROE và ROA trung vị qua các năm</h2>
                  <ReturnsChart h={s.history} />
                  <p className="footnote">Trung vị của các doanh nghiệp có số liệu từng năm.</p>
                </Panel>
              </div>
              {s.industries.length > 1 && (
                <Panel className="vn30-panel">
                  <h2>Ngành cấp 2</h2>
                  <CountBars
                    items={s.industries.map((i) => ({ key: i.name, label: i.name, count: i.count, color: CHART.stock }))}
                    total={s.count}
                    selected={industry}
                    onSelect={openIndustry}
                    unit="DN"
                  />
                  <p className="footnote">Bấm một nhóm để xem danh sách doanh nghiệp của nhóm đó.</p>
                </Panel>
              )}
              <Panel className="vn30-panel">
                <div className="vn30-table-head">
                  <h2>Doanh nghiệp lớn nhất ngành</h2>
                  <button type="button" className="explore-open as-button" onClick={() => openIndustry(null)}>
                    Xem tất cả {number(s.count)} <ChevronRight size={15} aria-hidden="true" />
                  </button>
                </div>
                <div className="table-scroll">
                  <table className="sector-table members">
                    <thead>
                      <tr>
                        <th>Doanh nghiệp</th>
                        <th className="numeric">Vốn hóa · nghìn tỷ</th>
                        <th className="numeric">P/E</th>
                        <th className="numeric">P/B</th>
                        <th className="numeric">ROE</th>
                        <th className="numeric">1 tháng</th>
                      </tr>
                    </thead>
                    <tbody>
                      {d.members.slice(0, 8).map((m) => (
                        <tr key={m.ticker}>
                          <th scope="row">
                            <Link className="explore-company" href={`/stock/${m.ticker}`}>
                              <span>
                                <b>{m.ticker}</b>
                                <small>{m.name}</small>
                              </span>
                            </Link>
                          </th>
                          <td className="numeric">{trillion(m.market_cap)}</td>
                          <td className="numeric">{multiple(m.pe)}</td>
                          <td className="numeric">{multiple(m.pb, 2)}</td>
                          <td className="numeric">{percent(m.roe)}</td>
                          <td className="numeric">
                            <Change value={m.returns["1m"]} points digits={1} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Panel>
            </>
          ) : (
            <Panel className="vn30-panel">
              <h2>Doanh nghiệp trong ngành {s.name}</h2>
              <Companies d={d} industry={industry} setIndustry={setIndustry} />
            </Panel>
          )}
          <p className="footnote">{d.note}</p>
        </>
      )}
    </div>
  );
}
