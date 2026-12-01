"use client";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Download, ExternalLink, Printer, ShieldCheck } from "lucide-react";
import { API, useApi } from "@/lib/api/client";
import type { StockOverview } from "@/lib/api/types";
import { billion, date, number, percent } from "@/lib/format";
import {
  Badge,
  Panel,
  SectionTitle,
  State,
} from "@/components/ui/common";
import Financials from "@/features/financials/statements";
import Ratios from "@/features/financials/ratios";
import Peers from "@/features/sectors/peer-comparison";
import News from "@/features/news/news-list";
import SSIChart from "@/features/market/ssi-chart";
import FinancialChart from "@/features/financials/chart";
import TechnicalPanel from "@/features/technicals/panel";
import RecommendationPanel from "@/features/recommendations/panel";
import FundamentalRecommendations from "@/features/recommendations/fundamental";
import AIConnection from "@/features/recommendations/ai-connection";
import RiskCard from "@/features/risk/risk-card";

const tabs = [
  { id: "overview", name: "Tổng quan" },
  { id: "financials", name: "BCTC" },
  { id: "ratios", name: "Chỉ số tài chính" },
  { id: "peers", name: "So sánh ngành" },
  { id: "news", name: "Tin tức 30 ngày" },
  { id: "technical", name: "Kỹ thuật" },
  { id: "recommendation", name: "Đánh giá" },
  { id: "ai", name: "Nhận định AI" },
];

export default function StockDetail({ ticker }: { ticker: string }) {
  const query = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();
  const rawTab = query.get("tab") || "overview";
  const tab = tabs.some((t) => t.id === rawTab) ? rawTab : "overview";
  const resource = useApi<StockOverview>(`/api/v1/stocks/${ticker}/overview`);
  const d = resource.data;
  const last = d?.series.at(-1);
  function setTab(id: string) {
    const p = new URLSearchParams(query);
    p.set("tab", id);
    router.push(`${pathname}?${p}`, { scroll: false });
  }
  return (
    <div className="page-stack">
      <div className="breadcrumb">
        <Link href="/thi-truong">Cổ phiếu</Link> /{" "}
        <span translate="no">{ticker}</span>
      </div>
      <State error={resource.error} loading={resource.loading} />
      {d && (
        <>
          <div className="stock-heading">
            <div className="stock-identity">
              <span className="ticker-large" translate="no">
                {ticker}
              </span>
              <div>
                <div className="inline-badges">
                  <Badge>{d.profile.exchange}</Badge>
                  <Badge tone="blue">{d.profile.sector}</Badge>
                </div>
                <h1>{d.profile.name}</h1>
                <p>
                  {d.profile.icb4} · BCTC mới nhất{" "}
                  {last ? `FY${last.year}` : "chưa có"}
                </p>
              </div>
            </div>
            <div className="actions">
              <a
                className="button primary"
                href={`${API}/api/v1/stocks/${ticker}/export.xlsx`}
              >
                <Download size={16} />
                Xuất Excel
              </a>
              <Link className="button" href={`/report/${ticker}`}>
                <Printer size={16} aria-hidden="true" />
                Báo cáo PDF
              </Link>
            </div>
          </div>
          <div className="notice">
            <ShieldCheck size={18} />
            <span>
              Nguồn: arminer · Nhập {date(d.imported_at)}. Số liệu năm, không
              phải báo giá realtime.
            </span>
          </div>
          <nav className="tabs no-print" aria-label="Nội dung hồ sơ">
            {tabs.map((t) => (
              <button
                key={t.id}
                className={tab === t.id ? "selected" : ""}
                aria-current={tab === t.id ? "page" : undefined}
                onClick={() => setTab(t.id)}
              >
                {t.name}
              </button>
            ))}
          </nav>
          {tab === "overview" && (
            <>
              <SSIChart symbol={ticker} />
              <div className="stat-grid">
                {[
                  {
                    label: `Doanh thu FY${last?.year || "—"}`,
                    value: billion(last?.revenue),
                    sub: "Tỷ VND",
                  },
                  {
                    label: `LNST FY${last?.year || "—"}`,
                    value: billion(last?.profit),
                    sub: "Tỷ VND · theo chỉ tiêu nguồn",
                  },
                  {
                    label: "ROE",
                    value: percent(last?.roe),
                    sub: "LNST / vốn chủ sở hữu cuối kỳ",
                  },
                  {
                    label: "ROA",
                    value: percent(last?.roa),
                    sub: "LNST / tổng tài sản cuối kỳ",
                  },
                ].map((s) => (
                  <Panel key={s.label} className="stat-panel">
                    <div className="stat-label">{s.label}</div>
                    <strong className="stat-value">{s.value}</strong>
                    <span className="stat-sub">{s.sub}</span>
                  </Panel>
                ))}
              </div>
              <RiskCard ticker={ticker} />
              <div className="dashboard-grid">
                <Panel>
                  <SectionTitle
                    title="Kết quả kinh doanh qua các năm"
                    sub="Doanh thu và lợi nhuận · Tỷ VND"
                  />
                  <div className="chart-legend">
                    <span>
                      <i style={{ background: "#315be8" }} />
                      Doanh thu
                    </span>
                    <span>
                      <i style={{ background: "#b6c6fa" }} />
                      Lợi nhuận
                    </span>
                  </div>
                  <FinancialChart rows={d.series} />
                  <div className="table-scroll">
                    <table>
                      <thead>
                        <tr>
                          <th>Năm</th>
                          <th className="numeric">Doanh thu · tỷ</th>
                          <th className="numeric">LNST · tỷ</th>
                          <th className="numeric">ROE</th>
                        </tr>
                      </thead>
                      <tbody>
                        {d.series.map((r) => (
                          <tr key={r.year}>
                            <td>FY{r.year}</td>
                            <td className="numeric">{billion(r.revenue)}</td>
                            <td className="numeric">{billion(r.profit)}</td>
                            <td className="numeric">{percent(r.roe)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </Panel>
                <Panel>
                  <SectionTitle title="Thông tin doanh nghiệp" />
                  <dl className="profile-facts">
                    <dt>Mã chứng khoán</dt>
                    <dd translate="no">{ticker}</dd>
                    <dt>Sàn</dt>
                    <dd>{d.profile.exchange}</dd>
                    <dt>Ngành</dt>
                    <dd>{d.profile.industry}</dd>
                    <dt>Phân ngành</dt>
                    <dd>{d.profile.icb4}</dd>
                    <dt>Dữ liệu có sẵn</dt>
                    <dd>{d.years.join(", ") || "Chưa có BCTC"}</dd>
                  </dl>
                  {/^https?:\/\//.test(d.profile.website) && (
                    <a
                      className="text-link"
                      href={d.profile.website}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      Website doanh nghiệp <ExternalLink size={14} />
                    </a>
                  )}
                  <div className="small-note">
                    {d.notes.map((n) => (
                      <p key={n}>{n}</p>
                    ))}
                  </div>
                </Panel>
              </div>
            </>
          )}
          {tab === "financials" && <Financials ticker={ticker} />}{" "}
          {tab === "ratios" && <Ratios ticker={ticker} />}{" "}
          {tab === "peers" && <Peers ticker={ticker} own={last} />}{" "}
          {tab === "news" && <News key={ticker} ticker={ticker} />}{" "}
          {tab === "technical" && (
            <>
              <TechnicalPanel ticker={ticker} />
            </>
          )}
          {tab === "ai" && (
            <>
              <AIConnection />
              <FundamentalRecommendations key={ticker} ticker={ticker} narrativeOnly />
            </>
          )}
          {tab === "recommendation" && <RecommendationPanel key={ticker} ticker={ticker} />}
        </>
      )}
    </div>
  );
}
