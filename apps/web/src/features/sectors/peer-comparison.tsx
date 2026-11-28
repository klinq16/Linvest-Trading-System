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
import { Empty, Panel, SectionTitle, State } from "@/components/ui/common";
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
  );
}
