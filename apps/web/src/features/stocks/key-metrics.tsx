"use client";
import { Change } from "@/components/ui/common";
import { useApi } from "@/lib/api/client";
import { date, number, percent } from "@/lib/format";

type PeerTable = {
  year: number;
  rows: { ticker: string; own: boolean; market_cap: number | null; pe: number | null; pb: number | null; roe: number | null; roa: number | null }[];
};
type Bars = { bars: { time: string; close: number; change_percent?: number | null }[] };
type Risk = { beta?: number | null };

const multiple = (v: number | null | undefined) => (v == null || !Number.isFinite(v) || v <= 0 ? "—" : `${number(v, 1)}x`);

/** Price and the six numbers a beginner checks first, each from data already served. */
export default function KeyMetrics({ ticker }: { ticker: string }) {
  const peers = useApi<PeerTable>(`/api/v1/stocks/${ticker}/peer-table`);
  const prices = useApi<Bars>(`/api/v1/stocks/${ticker}/prices?days=10`);
  const risk = useApi<Risk>(`/api/v1/stocks/${ticker}/risk`);
  const own = peers.data?.rows.find((r) => r.own);
  const last = prices.data?.bars.at(-1);
  const items = [
    { label: "Vốn hóa", value: own?.market_cap == null ? "—" : `${number(own.market_cap / 1e9)} tỷ` },
    { label: "P/E", value: multiple(own?.pe) },
    { label: "P/B", value: multiple(own?.pb) },
    { label: "ROE", value: own?.roe == null ? "—" : percent(own.roe) },
    { label: "ROA", value: own?.roa == null ? "—" : percent(own.roa) },
    { label: "Beta", value: risk.data?.beta == null ? "—" : number(risk.data.beta, 2) },
  ];
  return (
    <section className="key-metrics" aria-label="Chỉ số chính">
      <div className="key-price">
        <strong>{last ? `${number(last.close, 0)} đ` : "—"}</strong>
        {last?.change_percent != null && <Change value={last.change_percent} points pill />}
        <small>Giá cuối ngày {date(last?.time)}</small>
      </div>
      <dl>
        {items.map((i) => (
          <div key={i.label}>
            <dt>{i.label}</dt>
            <dd>{i.value}</dd>
          </div>
        ))}
      </dl>
      <p className="footnote">
        P/E, P/B, ROE, ROA theo BCTC FY{peers.data?.year ?? "—"} và giá SSI; vốn hóa = giá × số cổ phiếu niêm yết. Beta so với VN-Index.
      </p>
    </section>
  );
}
