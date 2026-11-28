"use client";
import Link from "next/link";
import {
  ArrowUpRight,
  CirclePause,
  Database,
  FileSpreadsheet,
  Layers3,
  ShieldCheck,
} from "lucide-react";
import { useState } from "react";
import { useApi } from "@/lib/api/client";
import type {
  MarketOverview,
  StockOverview,
  SymbolsResponse,
} from "@/lib/api/types";
import { billion, date, number } from "@/lib/format";
import { Badge, Panel, SectionTitle, State } from "@/components/ui/common";
import SSIChart, { useSSIIndex } from "@/features/market/ssi-chart";
import FinancialChart from "@/features/financials/chart";

export default function Dashboard() {
  const market = useSSIIndex();
  const { data, error, loading } = useApi<MarketOverview>(
    "/api/v1/market/overview",
  );
  const [ticker, setTicker] = useState("FPT");
  const company = useApi<StockOverview>(`/api/v1/stocks/${ticker}/overview`);
  const list = useApi<SymbolsResponse>("/api/v1/symbols?page_size=6");
  return (
    <div className="page-stack">
      <div className="page-heading">
        <div>
          <div className="breadcrumb">
            Không gian nghiên cứu / Thị trường Việt Nam
          </div>
          <h1>Nghiên cứu cổ phiếu cùng Linvest.</h1>
          <p>Khám phá doanh nghiệp từ nền tảng tài chính và bối cảnh ngành.</p>
        </div>
        <Link className="button" href="/nguon">
          <Database size={16} /> Nguồn dữ liệu
        </Link>
      </div>
      <State loading={loading} error={error} />
      <div className="status-ribbon">
        <span>
          <span
            className={`status-dot ${market.data && !market.data.stale ? "green" : "amber"}`}
          />
          {market.data
            ? market.data.stale
              ? "SSI cache cũ"
              : "SSI REST đã kết nối"
            : "SSI chưa sẵn sàng"}
        </span>
        <span>
          VN-Index <b>{number(market.data?.price, 2)}</b>
        </span>
        <span>
          Phiên gần nhất <b>{date(market.data?.as_of)}</b>
        </span>
        <span className="ribbon-end">
          Đang hiển thị kho BCTC năm <Badge tone="blue">Dữ liệu thật</Badge>
        </span>
      </div>
      <div className="stat-grid">
        {[
          {
            label: "Doanh nghiệp trong danh mục",
            value: number(data?.symbols),
            icon: Database,
            sub: "HOSE · HNX · UPCOM",
          },
          {
            label: "Mã có số liệu tài chính",
            value: number(data?.financial_coverage),
            icon: FileSpreadsheet,
            sub: "Theo bộ dữ liệu đang phục vụ",
          },
          {
            label: "Nhóm ngành",
            value: number(data?.sectors.length),
            icon: Layers3,
            sub: "Phân loại từ nguồn arminer",
          },
          {
            label: "Kỳ tài chính mới nhất",
            value: data?.years[1] ? `FY${data.years[1]}` : "—",
            icon: ShieldCheck,
            sub: `Nhập ngày ${date(data?.imported_at)}`,
          },
        ].map((s) => (
          <Panel key={s.label} className="stat-panel">
            <div className="stat-label">
              {s.label}
              <s.icon size={17} aria-hidden="true" />
            </div>
            <strong className="stat-value">{s.value}</strong>
            <span className="stat-sub">{s.sub}</span>
          </Panel>
        ))}
      </div>
      <SSIChart />
      <div className="dashboard-grid">
        <Panel className="financial-panel">
          <SectionTitle
            title="Nhìn vào kết quả kinh doanh"
            sub="Doanh thu và lợi nhuận theo năm · Tỷ VND"
            action={
              <div>
                <label htmlFor="featured-ticker" className="sr-only">
                  Doanh nghiệp xem nhanh
                </label>
                <select
                  id="featured-ticker"
                  value={ticker}
                  onChange={(e) => setTicker(e.target.value)}
                >
                  {["FPT", "HPG", "VNM", "VCB"].map((t) => (
                    <option key={t}>{t}</option>
                  ))}
                </select>
              </div>
            }
          />
          <div className="company-line">
            <span className="ticker-square">{ticker}</span>
            <div>
              <b>{company.data?.profile.name || ticker}</b>
              <p>
                {company.data?.profile.industry ||
                  "Đang lấy thông tin doanh nghiệp…"}
              </p>
            </div>
            <Link
              href={`/stock/${ticker}`}
              className="icon-link"
              aria-label={`Xem hồ sơ ${ticker}`}
            >
              <ArrowUpRight size={20} />
            </Link>
          </div>
          <State loading={company.loading} error={company.error} />
          {company.data && (
            <>
              <div className="chart-legend">
                <span>
                  <i style={{ background: "#315be8" }} />
                  Doanh thu
                </span>
                <span>
                  <i style={{ background: "#b6c6fa" }} />
                  Lợi nhuận
                </span>
                <Badge>Hàng năm</Badge>
              </div>
              <FinancialChart rows={company.data.series} />
              <details className="chart-data">
                <summary>Xem số liệu biểu đồ</summary>
                <div className="table-scroll">
                  <table>
                    <thead>
                      <tr>
                        <th>Năm</th>
                        <th className="numeric">Doanh thu · tỷ</th>
                        <th className="numeric">LNST · tỷ</th>
                      </tr>
                    </thead>
                    <tbody>
                      {company.data.series.map((r) => (
                        <tr key={r.year}>
                          <td>{r.year}</td>
                          <td className="numeric">{billion(r.revenue)}</td>
                          <td className="numeric">{billion(r.profit)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </details>
            </>
          )}
        </Panel>
        <Panel className="sector-panel">
          <SectionTitle
            title="Bản đồ dữ liệu ngành"
            sub="Số doanh nghiệp trong danh mục"
          />
          <div className="sector-list">
            {data?.sectors.slice(0, 8).map((s, i) => (
              <Link
                className="sector-row"
                href={`/thi-truong?sector=${encodeURIComponent(s.name)}`}
                key={s.name}
              >
                <div>
                  <span
                    className="sector-color"
                    style={{
                      background: ["#315be8", "#5c81e9", "#82a3ee", "#497f96"][
                        i % 4
                      ],
                    }}
                  />
                  <span>{s.name}</span>
                  <b>{number(s.count)}</b>
                </div>
                <span className="sector-track">
                  <span
                    style={{
                      width: `${(s.count / (data.sectors[0]?.count || 1)) * 100}%`,
                      background: i % 2 ? "#99b2f3" : "#315be8",
                    }}
                  />
                </span>
              </Link>
            ))}
          </div>
          <p className="footnote">
            Phân bố doanh nghiệp, không phải hiệu suất giá ngành.
          </p>
          <Link className="text-link" href="/nganh">
            Khám phá các nhóm ngành
          </Link>
        </Panel>
      </div>
      <Panel>
        <SectionTitle
          title="Bắt đầu từ một doanh nghiệp"
          sub="Mở hồ sơ, đọc BCTC và đối chiếu công thức tài chính"
          action={
            <Link className="text-link" href="/thi-truong">
              Xem toàn bộ danh mục
            </Link>
          }
        />
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Mã cổ phiếu</th>
                <th>Doanh nghiệp</th>
                <th>Sàn</th>
                <th>Nhóm ngành</th>
                <th className="numeric">Hồ sơ</th>
              </tr>
            </thead>
            <tbody>
              {list.data?.items.map((s) => (
                <tr key={s.ticker}>
                  <td>
                    <Link className="ticker-link" href={`/stock/${s.ticker}`}>
                      {s.ticker}
                    </Link>
                  </td>
                  <td>{s.name}</td>
                  <td>
                    <Badge>{s.exchange}</Badge>
                  </td>
                  <td className="muted">{s.industry}</td>
                  <td className="numeric">
                    <Link
                      className="icon-link"
                      href={`/stock/${s.ticker}`}
                      aria-label={`Xem ${s.ticker}`}
                    >
                      <ArrowUpRight size={17} />
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
      <div className="context-note">
        <CirclePause size={20} />
        <p>
          <b>Giá SSI đọc qua REST, có ghi rõ ngày giao dịch.</b> Bạn vẫn có thể
          đọc BCTC, xem chỉ số, so sánh ngành và xuất Excel mà không cần LLM.
        </p>
      </div>
    </div>
  );
}
