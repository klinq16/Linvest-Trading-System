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
