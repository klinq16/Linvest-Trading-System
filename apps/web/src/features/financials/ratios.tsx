"use client";
import { useMemo, useState } from "react";
import { Search, X } from "lucide-react";
import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ChartTooltip } from "@/components/ui/chart-parts";
import { CHART, axisProps } from "@/lib/chart-theme";
import { useApi } from "@/lib/api/client";
import type { RatioTable } from "@/lib/api/types";
import { number, percent } from "@/lib/format";
import { Empty, Panel, SectionTitle, State } from "@/components/ui/common";

function normalize(value: string) {
  return value
    .toLocaleLowerCase("vi-VN")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/[_/()%\-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

// "Tỷ suất sinh lời trên vốn chủ sở hữu (ROE) (%) (Y)" → "Tỷ suất sinh lời trên vốn chủ sở hữu (ROE)"
const cleanName = (n: string) => n.replace(/\s*\((%|Lần|Y|lần|ngày|Ngày)\)/g, "").trim();
const cleanGroup = (g: string) => g.replace(/^\d+\.\s*/, "");
type Peers = { name: string; metrics: { key: string; median: number | null }[] };

export default function Ratios({ ticker }: { ticker: string }) {
  const r = useApi<RatioTable>(`/api/v1/stocks/${ticker}/ratios`);
  const peers = useApi<Peers>(`/api/v1/stocks/${ticker}/peers`);
  const [picked, setPicked] = useState<string | null>("roe");
  const [query, setQuery] = useState("");
  const years = r.data?.years ?? [];
  const latest = (v: Record<string, number | null>) => {
    for (const y of [...years].reverse()) if (v[y] != null && Number.isFinite(v[y]!)) return { year: y, value: v[y]! };
    return null;
  };
  const fmt = (item: { fmt: string }, v: number | null | undefined) =>
    item.fmt.includes("%") ? percent(v) : number(v, 2);
  // Group cards: up to 4 ratios per group that have a recent value.
  const groups = useMemo(() => {
    const m = new Map<string, NonNullable<typeof r.data>["items"]>();
    for (const it of r.data?.items ?? []) {
      if (!latest(it.values)) continue;
      const list = m.get(it.group) ?? [];
      if (list.length < 4) list.push(it);
      m.set(it.group, list);
    }
    return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0], "vi", { numeric: true }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [r.data]);
  const sel = r.data?.items.find((i) => i.code === picked) ?? null;
  const median = peers.data?.metrics.find((m) => m.key === picked)?.median ?? null;
  const trend = sel ? years.map((y) => ({ time: String(y), value: sel.values[y] ?? null })) : [];
  const terms = normalize(query).split(" ").filter(Boolean);
  const items =
    r.data?.items.filter((item) => {
      const text = normalize(
        `${item.name} ${item.code} ${item.formula} ${item.group}`,
      );
      return terms.every((term) => text.includes(term));
    }) ?? [];
  return (
    <Panel>
      <SectionTitle
        title="Chỉ số tài chính"
        sub="Công thức và kết quả từ arminer; không mặc định áp dụng mọi tỷ số cho mọi loại doanh nghiệp"
      />
      <State error={r.error} loading={r.loading} />
      {r.data && (
        <>
          <p className="footnote">{r.data.note}</p>
          <div className="ratio-groups">
            {groups.map(([g, list]) => (
              <section key={g} className="ratio-group" aria-label={cleanGroup(g)}>
                <h3>{cleanGroup(g)}</h3>
                <ul>
                  {list.map((it) => {
                    const l = latest(it.values);
                    return (
                      <li key={it.code}>
                        <button type="button" aria-pressed={picked === it.code} onClick={() => setPicked(it.code)}>
                          <span>{cleanName(it.name)}</span>
                          <b>{fmt(it, l?.value)}</b>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
          </div>
          {sel && (
            <section className="ratio-detail" aria-label={`Xu hướng ${cleanName(sel.name)}`}>
              <div className="ratio-detail-head">
                <div>
                  <h3>{cleanName(sel.name)}</h3>
                  <small>{cleanGroup(sel.group)}</small>
                </div>
                <strong>{fmt(sel, latest(sel.values)?.value)}</strong>
              </div>
              <div className="ratio-detail-chart" role="img" aria-label={`${cleanName(sel.name)} qua các năm`}>
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart
                    data={trend.map((t) => ({ ...t, value: t.value == null ? null : sel.fmt.includes("%") ? t.value * 100 : t.value }))}
                    margin={{ top: 10, right: 16, left: 0, bottom: 0 }}
                  >
                    <CartesianGrid vertical={false} stroke={CHART.grid} />
                    <XAxis dataKey="time" {...axisProps} />
                    <YAxis domain={["auto", "auto"]} width={52} {...axisProps} tickFormatter={(v) => number(Number(v), 1) + (sel.fmt.includes("%") ? "%" : "")} />
                    <Tooltip content={<ChartTooltip digits={2} unit={sel.fmt.includes("%") ? "%" : ""} labelFormat={(l) => `FY${l}`} />} />
                    {median != null && (
                      <ReferenceLine
                        y={sel.fmt.includes("%") ? median * 100 : median}
                        stroke={CHART.hold}
                        strokeDasharray="5 4"
                        label={{ value: `Trung vị ${peers.data?.name ?? "ngành"}`, position: "insideTopRight", fill: CHART.hold, fontSize: 11 }}
                      />
                    )}
                    <Line type="linear" dataKey="value" name={ticker} stroke={CHART.stock} strokeWidth={2.4} dot={{ r: 3 }} connectNulls isAnimationActive={false} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
              <div className="glossary-formula">
                <span>Công thức</span>
                <code>{sel.formula}</code>
              </div>
              {median == null && <p className="footnote">Chưa có trung vị ngành cho chỉ số này; trung vị hiện có cho ROE và ROA.</p>}
            </section>
          )}
          <h3 className="ratio-all-title">Toàn bộ chỉ số theo năm</h3>
          <div className="ratio-search-toolbar">
            <div className="ratio-search-field">
              <label htmlFor={`ratio-search-${ticker}`}>
                Tìm chỉ số tài chính
              </label>
              <div className="ratio-search-input">
                <Search size={18} aria-hidden="true" />
                <input
                  id={`ratio-search-${ticker}`}
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Ví dụ: ROE, ROA, lợi nhuận, thanh khoản…"
                  autoComplete="off"
                  aria-controls={`ratio-results-${ticker}`}
                  aria-describedby={`ratio-search-help-${ticker}`}
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => setQuery("")}
                    aria-label="Xóa tìm kiếm"
                  >
                    <X size={16} aria-hidden="true" />
                  </button>
                )}
              </div>
              <small id={`ratio-search-help-${ticker}`}>
                Tìm theo tên, mã, nhóm hoặc công thức · có thể gõ không dấu
              </small>
            </div>
            <span
              className="ratio-result-count"
              role="status"
              aria-live="polite"
            >
              {items.length} / {r.data.items.length} chỉ số
            </span>
          </div>
          {!items.length ? (
            <Empty
              title={
                r.data.items.length
                  ? "Không tìm thấy chỉ số phù hợp"
                  : "Chưa có chỉ số tài chính"
              }
            >
              {r.data.items.length
                ? "Thử từ khóa khác hoặc xóa tìm kiếm để xem tất cả chỉ số."
                : "Doanh nghiệp này chưa có dữ liệu chỉ số trong bộ dữ liệu hiện tại."}
            </Empty>
          ) : (
            <div className="table-scroll financial-table">
              <table id={`ratio-results-${ticker}`}>
                <thead>
                  <tr>
                    <th>Chỉ số / công thức</th>
                    {r.data.years.map((y) => (
                      <th key={y} className="numeric">
                        FY{y}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {items.map((item) => (
                    <tr key={item.code}>
                      <th scope="row">
                        {item.name}
                        <small>{item.formula}</small>
                      </th>
                      {r.data!.years.map((y) => (
                        <td key={y} className="numeric">
                          {item.fmt.includes("%")
                            ? percent(item.values[y])
                            : number(item.values[y], 2)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </Panel>
  );
}
