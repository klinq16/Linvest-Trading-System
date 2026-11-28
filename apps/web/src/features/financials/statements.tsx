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
export default function Financials({ ticker }: { ticker: string }) {
  const [statement, setStatement] = useState("income_statement");
  const r = useApi<FinancialTable>(
    `/api/v1/stocks/${ticker}/financials?statement=${statement}`,
  );
  return (
    <Panel>
      <SectionTitle
        title="Báo cáo tài chính năm"
        sub="Giá trị gốc của nguồn; không chia chung mọi dòng cho tỷ"
        action={
          <>
            <label className="sr-only" htmlFor="statement">
              Loại báo cáo
            </label>
            <select
              id="statement"
              value={statement}
              onChange={(e) => setStatement(e.target.value)}
            >
              <option value="income_statement">Kết quả kinh doanh</option>
              <option value="balance_sheet">Cân đối kế toán</option>
              <option value="cash_flow">Lưu chuyển tiền tệ</option>
            </select>
          </>
        }
      />
      <State error={r.error} loading={r.loading} />
      {r.data && (
        <>
          <p className="footnote">{r.data.unit}</p>
          <div className="table-scroll financial-table">
            <table>
              <thead>
                <tr>
                  <th>Chỉ tiêu</th>
                  {r.data.years.map((y) => (
                    <th className="numeric" key={y}>
                      FY{y}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {r.data.items.map((item) => (
                  <tr key={item.code}>
                    <th scope="row" title={item.code}>
                      {item.name}
                    </th>
                    {r.data!.years.map((y) => (
                      <td className="numeric" key={y}>
                        {number(item.values[y], 0)}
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
