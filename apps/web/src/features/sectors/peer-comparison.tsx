"use client";
import { useState } from "react";
import { ExternalLink } from "lucide-react";
import { useApi } from "@/lib/api/client";
import type {
  FinancialTable,
  RatioTable,
  PeerStats,
  NewsResponse,
  StockOverview,
} from "@/lib/api/types";
import { date, number, percent } from "@/lib/format";
import Link from "next/link";
import { Empty, Panel, SectionTitle, State, Term } from "@/components/ui/common";

type PeerTable = {
  year: number | null;
  level?: string;
  name?: string;
  note: string;
  medians?: Record<string, number | null>;
  rows: {
    ticker: string;
    name: string;
    own: boolean;
    market_cap: number | null;
    price_as_of: string | null;
    pe: number | null;
    pb: number | null;
    roe: number | null;
    roa: number | null;
  }[];
};

const RANK_METRICS = [
  { key: "roe", label: "ROE", pct: true, better: "cao" },
  { key: "roa", label: "ROA", pct: true, better: "cao" },
  { key: "pb", label: "P/B", pct: false, better: "thấp" },
  { key: "pe", label: "P/E", pct: false, better: "thấp" },
] as const;

// Where this company stands among its largest same-type peers, one metric at a time.
function PeerRanking({ ticker }: { ticker: string }) {
  const r = useApi<PeerTable>(`/api/v1/stocks/${ticker}/peer-table`);
  const [metric, setMetric] = useState<(typeof RANK_METRICS)[number]["key"]>("roe");
  const m = RANK_METRICS.find((x) => x.key === metric)!;
  const d = r.data;
  const rows = (d?.rows ?? [])
    .filter((x) => x[metric] != null && Number.isFinite(x[metric] as number) && (m.pct || (x[metric] as number) > 0))
    .slice(0, 8)
    .sort((a, b) => (b[metric] as number) - (a[metric] as number));
  const median = d?.medians?.[metric] ?? null;
  const max = Math.max(1e-9, ...rows.map((x) => Math.abs(x[metric] as number)), Math.abs(median ?? 0));
  const show = (v: number | null) => (v == null ? "—" : m.pct ? percent(v) : `${number(v, 1)}x`);
  if (!d || !d.rows.length) return null;
  return (
    <Panel>
      <SectionTitle
        title={`Vị thế trong nhóm ${d.name ?? "cùng ngành"}`}
        sub={`FY${d.year ?? "—"} · ${rows.length} doanh nghiệp lớn nhất theo vốn hóa`}
        action={
          <div className="seg small" role="group" aria-label="Chỉ số so sánh">
            {RANK_METRICS.map((x) => (
              <button key={x.key} type="button" aria-pressed={metric === x.key} onClick={() => setMetric(x.key)}>
                {x.label}
              </button>
            ))}
          </div>
        }
      />
      <ul className="peer-rank">
        {rows.map((x) => (
          <li key={x.ticker} className={x.own ? "own" : ""}>
            <span className="peer-rank-name">
              {x.own ? <b>{x.ticker}</b> : <Link href={`/stock/${x.ticker}?tab=peers`}>{x.ticker}</Link>}
            </span>
            <span className="peer-rank-track" aria-hidden="true">
              <span style={{ width: `${(Math.abs(x[metric] as number) / max) * 100}%` }} />
            </span>
            <span className="numeric">{show(x[metric])}</span>
          </li>
        ))}
        {median != null && (
          <li className="median">
            <span className="peer-rank-name">Trung vị ngành</span>
            <span className="peer-rank-track" aria-hidden="true">
              <span style={{ width: `${(Math.abs(median) / max) * 100}%` }} />
            </span>
            <span className="numeric">{show(median)}</span>
          </li>
        )}
      </ul>
      <p className="footnote">
        {m.label} {m.better === "cao" ? "càng cao càng sinh lời tốt hơn" : "thấp hơn nghĩa là giá rẻ hơn so với lợi nhuận/giá trị sổ sách"}; so trong cùng loại doanh nghiệp mới có ý nghĩa. Trung vị không gồm {ticker}.
      </p>
    </Panel>
  );
}

// Valuation multiples next to profitability for the largest same-type peers.
function PeerMultiples({ ticker }: { ticker: string }) {
  const r = useApi<PeerTable>(`/api/v1/stocks/${ticker}/peer-table`);
  const d = r.data;
  const own = d?.rows.find((x) => x.own);
  const others = d?.rows.filter((x) => !x.own && x.market_cap) ?? [];
  const caps = others.map((x) => x.market_cap as number).sort((a, b) => a - b);
  const medianCap = caps.length ? caps[Math.floor(caps.length / 2)] : null;
  const dwarfed = own?.market_cap && medianCap && own.market_cap > 10 * medianCap;
  return (
    <Panel>
      <SectionTitle
        title="Định giá so với doanh nghiệp cùng ngành"
        sub={d?.name ? `${d.name} · FY${d.year ?? "—"} · xếp theo vốn hóa` : undefined}
      />
      <State error={r.error} loading={r.loading} />
      {d && !d.rows.length && <p className="footnote">{d.note}</p>}
      {d && !!d.rows.length && (
        <>
          {dwarfed && (
            <div className="disclaimer-line" role="note">
              {ticker} lớn hơn nhiều so với các doanh nghiệp còn lại trong nhóm
              (vốn hóa gấp hơn 10 lần trung vị), nên trung vị ngành chỉ mang tính
              tham khảo.
            </div>
          )}
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Mã</th>
                  <th className="numeric">Vốn hóa · nghìn tỷ</th>
                  <th className="numeric"><Term k="pe" /></th>
                  <th className="numeric"><Term k="pb" /></th>
                  <th className="numeric"><Term k="roe" /></th>
                  <th className="numeric"><Term k="roa" /></th>
                </tr>
              </thead>
              <tbody>
                {d.rows.map((x) => (
                  <tr key={x.ticker} className={x.own ? "row-own" : ""}>
                    <th scope="row">
                      {x.own ? (
                        x.ticker
                      ) : (
                        <Link className="ticker-link" href={`/stock/${x.ticker}`}>
                          {x.ticker}
                        </Link>
                      )}
                    </th>
                    <td className="numeric">
                      {x.market_cap == null ? "—" : number(x.market_cap / 1e12, 1)}
                    </td>
                    <td className="numeric">{x.pe == null ? "—" : `${number(x.pe, 1)}×`}</td>
                    <td className="numeric">{x.pb == null ? "—" : `${number(x.pb, 2)}×`}</td>
                    <td className="numeric">{percent(x.roe)}</td>
                    <td className="numeric">{percent(x.roa)}</td>
                  </tr>
                ))}
                <tr className="row-median">
                  <th scope="row"><Term k="median">Trung vị nhóm</Term></th>
                  <td className="numeric">—</td>
                  <td className="numeric">
                    {d.medians?.pe == null ? "—" : `${number(d.medians.pe, 1)}×`}
                  </td>
                  <td className="numeric">
                    {d.medians?.pb == null ? "—" : `${number(d.medians.pb, 2)}×`}
                  </td>
                  <td className="numeric">{percent(d.medians?.roe)}</td>
                  <td className="numeric">{percent(d.medians?.roa)}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p className="footnote">{d.note}</p>
        </>
      )}
    </Panel>
  );
}
export default function Peers({
  ticker,
  own,
}: {
  ticker: string;
  own: StockOverview["series"][number] | undefined;
}) {
  const r = useApi<PeerStats>(`/api/v1/stocks/${ticker}/peers`);
  const labels: Record<string, string> = {
    roe: "ROE",
    roa: "ROA",
    net_margin: "Biên lợi nhuận ròng",
    debt_to_assets: "Nợ / tổng tài sản",
    current_ratio: "Thanh toán hiện hành",
  };
  return (
    <>
    <PeerRanking ticker={ticker} />
    <PeerMultiples ticker={ticker} />
    <Panel>
      <SectionTitle
        title="Đối chiếu trong ngành"
        sub={`${r.data?.name || "Đang xác định nhóm so sánh"} · ${r.data?.year ? `FY${r.data.year}` : ""}`}
      />
      <State error={r.error} loading={r.loading} />
      {r.data && (
        <>
          <p className="footnote">{r.data.note}</p>
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Chỉ số</th>
                  <th className="numeric">{ticker}</th>
                  <th className="numeric">Trung bình ngành</th>
                  <th className="numeric">Trung vị</th>
                  <th className="numeric">Số mẫu</th>
                </tr>
              </thead>
              <tbody>
                {r.data.metrics.map((m) => (
                  <tr key={m.key}>
                    <th scope="row">{labels[m.key] || m.key}</th>
                    <td className="numeric">
                      {m.key === "current_ratio"
                        ? number(m.own, 2)
                        : percent(m.own)}
                    </td>
                    <td className="numeric">
                      {m.key === "current_ratio"
                        ? number(m.mean, 2)
                        : percent(m.mean)}
                    </td>
                    <td className="numeric">
                      {m.key === "current_ratio"
                        ? number(m.median, 2)
                        : percent(m.median)}
                    </td>
                    <td className="numeric">{number(m.count)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </Panel>
    </>
  );
}
