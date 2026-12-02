"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, type ReactNode } from "react";
import { BarChart3, Building2, ChevronRight, Layers3, Percent } from "lucide-react";
import { useApi } from "@/lib/api/client";
import { Change, Panel, PagePurpose, Skeleton, State, Term } from "@/components/ui/common";
import { date, number, percent } from "@/lib/format";
import { Donut } from "@/features/universe/vn30-charts";
import {
  PERIODS,
  SectorIcon,
  SectorMatrix,
  multiple,
  trillion,
  type Basis,
  type Period,
  type SectorOverview,
  type SectorSummary,
} from "./common";

const DONUT_COLORS = ["#315be8", "#6f8fe8", "#10859b", "#8b46de", "#a8b7cd"];

type SortKey = "name" | "count" | "market_cap" | "pe" | "pb" | "roe" | "perf";

function perfOf(s: SectorSummary, period: Period, basis: Basis) {
  return s.performance[period]?.[basis] ?? null;
}

function PerformanceBars({
  sectors,
  period,
  basis,
}: {
  sectors: SectorSummary[];
  period: Period;
  basis: Basis;
}) {
  const rows = sectors
    .filter((s) => perfOf(s, period, basis) != null)
    .sort((a, b) => perfOf(b, period, basis)! - perfOf(a, period, basis)!);
  const max = Math.max(0.1, ...rows.map((r) => Math.abs(perfOf(r, period, basis)!)));
  return (
    <ul className="sector-bars sector-perf">
      {rows.map((s) => {
        const v = perfOf(s, period, basis)!;
        return (
          <li key={s.slug}>
            <Link className="sector-name" href={`/nganh/${s.slug}`}>
              {s.name}
            </Link>
            <span className="sector-track" aria-hidden="true">
              <span className={v >= 0 ? "pos" : "neg"} style={{ width: `${(Math.abs(v) / max) * 50}%` }} />
            </span>
            <Change value={v} points digits={1} />
          </li>
        );
      })}
    </ul>
  );
}

function CapMix({ sectors }: { sectors: SectorSummary[] }) {
  const total = sectors.reduce((a, s) => a + s.market_cap, 0);
  const top = sectors.slice(0, 4);
  const rest = sectors.slice(4).reduce((a, s) => a + s.market_cap, 0);
  const segments = [
    ...top.map((s, i) => ({ key: s.slug, label: s.name, value: s.market_cap, color: DONUT_COLORS[i] })),
    { key: "other", label: `${sectors.length - 4} ngành khác`, value: rest, color: DONUT_COLORS[4] },
  ];
  // The donut scales arcs by `total` and prints it in the middle, so the arcs
  // are given as shares of the sector count it shows.
  const n = sectors.length;
  const arcs = segments.map((s) => ({
    ...s,
    label: `${s.label} ${percent(total ? s.value / total : 0)}`,
    value: total ? (s.value / total) * n : 0,
  }));
  return (
    <div className="cap-mix">
      <Donut segments={arcs} total={n} caption="ngành" />
      <ul className="cap-legend">
        {segments.map((s) => (
          <li key={s.key}>
            <span className="cap-dot" style={{ background: s.color }} aria-hidden="true" />
            <span>{s.label}</span>
            <b>{percent(total ? s.value / total : 0)}</b>
          </li>
        ))}
      </ul>
    </div>
  );
}

function CompareTable({
  sectors,
  period,
  basis,
}: {
  sectors: SectorSummary[];
  period: Period;
  basis: Basis;
}) {
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({ key: "market_cap", dir: -1 });
  const value = (s: SectorSummary, k: SortKey): number | string | null =>
    k === "name"
      ? s.name
      : k === "count"
        ? s.count
        : k === "market_cap"
          ? s.market_cap
          : k === "perf"
            ? perfOf(s, period, basis)
            : s.medians[k];
  const rows = [...sectors].sort((a, b) => {
    const x = value(a, sort.key);
    const y = value(b, sort.key);
    if (x == null) return 1;
    if (y == null) return -1;
    return (typeof x === "string" ? x.localeCompare(String(y), "vi") : x - (y as number)) * sort.dir;
  });
  const head = (k: SortKey, label: ReactNode, numeric = true) => (
    <th className={numeric ? "numeric" : ""} aria-sort={sort.key === k ? (sort.dir > 0 ? "ascending" : "descending") : "none"}>
      <button
        type="button"
        className="sort-button"
        onClick={() => setSort((s) => ({ key: k, dir: s.key === k ? (s.dir === 1 ? -1 : 1) : k === "name" ? 1 : -1 }))}
      >
        {label}
        {sort.key === k ? (sort.dir > 0 ? " ↑" : " ↓") : ""}
      </button>
    </th>
  );
  const periodName = PERIODS.find((p) => p.id === period)?.label;
  return (
    <div className="table-scroll">
      <table className="sector-table">
        <thead>
          <tr>
            {head("name", "Ngành", false)}
            {head("count", "Số DN")}
            {head("market_cap", "Vốn hóa · nghìn tỷ")}
            {head("pe", <>P/E</>)}
            {head("pb", <>P/B</>)}
            {head("roe", <>ROE</>)}
            {head("perf", `Hiệu suất ${periodName}`)}
            <th className="numeric">
              <span className="sr-only">Mở</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((s) => (
            <tr key={s.slug}>
              <th scope="row">
                <Link className="sector-cell" href={`/nganh/${s.slug}`}>
                  <span className="sector-icon-sm">
                    <SectorIcon slug={s.slug} size={16} />
                  </span>
                  {s.name}
                </Link>
              </th>
              <td className="numeric">{number(s.count)}</td>
              <td className="numeric">
                {trillion(s.market_cap)}
                <small className="cell-sub">{percent(s.cap_share)}</small>
              </td>
              <td className="numeric">{multiple(s.medians.pe)}</td>
              <td className="numeric">{multiple(s.medians.pb, 2)}</td>
              <td className="numeric">{percent(s.medians.roe)}</td>
              <td className="numeric">
                <Change value={perfOf(s, period, basis)} points digits={1} />
              </td>
              <td className="numeric">
                <Link className="explore-open" href={`/nganh/${s.slug}`}>
                  Phân tích <ChevronRight size={15} aria-hidden="true" />
                </Link>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function SectorList() {
  const router = useRouter();
  const [period, setPeriod] = useState<Period>("1m");
  const [basis, setBasis] = useState<Basis>("weighted");
  const r = useApi<SectorOverview>("/api/v1/sectors/overview");
  const d = r.data;
  const sectors = useMemo(() => d?.sectors ?? [], [d]);
  return (
    <div className="page-stack sector-page">
      <div className="page-heading">
        <div>
          <div className="breadcrumb">Nghiên cứu / Ngành</div>
          <h1>Phân tích ngành</h1>
          <PagePurpose>
            Xem đặc điểm và vị thế của từng nhóm ngành: ngành nào đang tăng/giảm, định giá và khả năng
            sinh lời so với toàn thị trường. So sánh một doanh nghiệp với <Term k="median" /> của ngành
            giúp con số có ý nghĩa hơn.
          </PagePurpose>
        </div>
        {d && (
          <span className="sector-stamp">
            BCTC FY{d.year} · giá {date(d.as_of)}
          </span>
        )}
      </div>
      <State error={r.error} />
      {r.loading && !d && <Skeleton rows={8} label="Đang tổng hợp số liệu ngành" />}
      {d && (
        <>
          <ul className="vn30-kpis sector-kpis">
            <li>
              <div className="kpi-card">
                <span className="kpi-top">
                  <Layers3 size={18} aria-hidden="true" />
                </span>
                <span>Nhóm ngành</span>
                <b>{sectors.length}</b>
                <small>ICB cấp 1</small>
              </div>
            </li>
            <li>
              <div className="kpi-card">
                <span className="kpi-top">
                  <Building2 size={18} aria-hidden="true" />
                </span>
                <span>Doanh nghiệp</span>
                <b>{number(d.count)}</b>
                <small>
                  {number(d.reported)} có số liệu lợi nhuận FY{d.year}
                </small>
              </div>
            </li>
            <li>
              <div className="kpi-card">
                <span className="kpi-top">
                  <BarChart3 size={18} aria-hidden="true" />
                </span>
                <span>
                  P/E trung vị thị trường
                </span>
                <b>{multiple(d.medians.pe)}</b>
                <small>P/B trung vị {multiple(d.medians.pb, 2)}</small>
              </div>
            </li>
            <li>
              <div className="kpi-card">
                <span className="kpi-top">
                  <Percent size={18} aria-hidden="true" />
                </span>
                <span>ROE trung vị thị trường</span>
                <b>{percent(d.medians.roe)}</b>
                <small>doanh nghiệp có số liệu FY{d.year}</small>
              </div>
            </li>
          </ul>

          <div className="sector-row">
            <Panel className="vn30-panel">
              <div className="vn30-table-head">
                <h2>Hiệu suất các ngành</h2>
                <div className="sector-controls">
                  <div className="seg small" role="group" aria-label="Kỳ hiệu suất">
                    {PERIODS.map((p) => (
                      <button key={p.id} type="button" aria-pressed={period === p.id} onClick={() => setPeriod(p.id)}>
                        {p.label}
                      </button>
                    ))}
                  </div>
                  <div className="seg small" role="group" aria-label="Cách tính">
                    <button type="button" aria-pressed={basis === "weighted"} onClick={() => setBasis("weighted")}>
                      Theo vốn hóa
                    </button>
                    <button type="button" aria-pressed={basis === "median"} onClick={() => setBasis("median")}>
                      Trung vị
                    </button>
                  </div>
                </div>
              </div>
              {d.market_ready ? (
                <PerformanceBars sectors={sectors} period={period} basis={basis} />
              ) : (
                <p className="footnote">Chưa có dữ liệu giá thị trường; chạy sync-market để có hiệu suất ngành.</p>
              )}
              <p className="footnote">
                {basis === "weighted"
                  ? "Bình quân theo vốn hóa: mã lớn ảnh hưởng nhiều hơn, gần với cách tính chỉ số."
                  : "Trung vị: mức thay đổi của doanh nghiệp đứng giữa ngành, không bị vài mã lớn chi phối."}{" "}
                Thanh xanh tăng, đỏ giảm. Bấm tên ngành để mở phân tích.
              </p>
            </Panel>
            <Panel className="vn30-panel">
              <h2>Cơ cấu vốn hóa</h2>
              <CapMix sectors={sectors} />
              <p className="footnote">
                Tỷ trọng vốn hóa của {number(d.count)} doanh nghiệp, phiên {date(d.as_of)}. Ngành Tài chính
                theo ICB gồm bất động sản, chứng khoán và bảo hiểm.
              </p>
            </Panel>
          </div>

          <Panel className="vn30-panel">
            <div className="vn30-table-head">
              <h2>So sánh các nhóm ngành</h2>
              <small className="footnote">
                P/E, P/B, ROE là trung vị FY{d.year}; bấm tiêu đề cột để sắp xếp
              </small>
            </div>
            <CompareTable sectors={sectors} period={period} basis={basis} />
          </Panel>

          <Panel className="vn30-panel">
            <h2>Ma trận định giá và khả năng sinh lời</h2>
            <SectorMatrix sectors={sectors} market={d.medians} onSelect={(slug) => router.push(`/nganh/${slug}`)} />
          </Panel>

          <p className="footnote">{d.note}</p>
        </>
      )}
    </div>
  );
}
