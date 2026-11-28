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
export default function Ratios({ ticker }: { ticker: string }) {
  const r = useApi<RatioTable>(`/api/v1/stocks/${ticker}/ratios`);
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
          <div className="table-scroll financial-table">
            <table>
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
                {r.data.items.map((item) => (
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
        </>
      )}
    </Panel>
  );
}
