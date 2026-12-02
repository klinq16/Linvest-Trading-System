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
import RiskCard, { PerformanceChips } from "@/features/risk/risk-card";
import EventTimeline from "@/features/news/event-timeline";
import ValuationSnapshot from "@/features/recommendations/valuation-snapshot";
import QuickRead from "./quick-read";
import SectionNav from "./section-nav";
import KeyMetrics from "./key-metrics";
import Strengths from "@/features/recommendations/strengths";
import { useEffect } from "react";
import { pushRecent } from "@/lib/recent";

const tabs = [
  { id: "overview", name: "Tổng quan" },
  { id: "financials", name: "BCTC" },
  { id: "ratios", name: "Chỉ số tài chính" },
  { id: "peers", name: "So sánh ngành" },
  { id: "news", name: "Tin tức 30 ngày" },
  { id: "technical", name: "Biểu đồ & chỉ báo" },
  { id: "recommendation", name: "Đánh giá" },
  { id: "ai", name: "Nhận định AI" },
];

function QuestionHeading({ n, title, sub, id }: { n: string; title: string; sub: string; id?: string }) {
  return (
    <div className="question-heading" id={id}>
      <span>{n}</span>
      <div>
        <h2>{title}</h2>
        <p>{sub}</p>
      </div>
    </div>
  );
}

export default function StockDetail({ ticker }: { ticker: string }) {
  const query = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();
  const rawTab = query.get("tab") || "overview";
  const tab = tabs.some((t) => t.id === rawTab) ? rawTab : "overview";
  const resource = useApi<StockOverview>(`/api/v1/stocks/${ticker}/overview`);
  const d = resource.data;
  const last = d?.series.at(-1);
  // Remember this stock for "Doanh nghiệp xem gần đây" on the explorer page.
  useEffect(() => {
    if (d?.profile.name) pushRecent({ ticker, name: d.profile.name });
  }, [ticker, d?.profile.name]);
  function setTab(id: string) {
    const p = new URLSearchParams(query);
    p.set("tab", id);
    router.push(`${pathname}?${p}`, { scroll: false });
  }
  return (
    <div className="page-stack">
      <div className="breadcrumb">
        <Link href="/thi-truong">Khám phá cổ phiếu</Link> /{" "}
        {d?.profile.industry && (
          <>
            <Link href={`/thi-truong?sector=${encodeURIComponent(d.profile.sector)}`}>{d.profile.industry}</Link> /{" "}
          </>
        )}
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
                  {d.profile.vn30 && <span className="vn30-tag">VN30</span>}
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
          <KeyMetrics ticker={ticker} />
          <div id="doc-nhanh" className="anchor-target">
            <QuickRead ticker={ticker} overview={d} />
          </div>
          <PerformanceChips ticker={ticker} />
          <div className="notice">
            <ShieldCheck size={18} />
            <span>
              BCTC năm từ bộ dữ liệu nhập ngày {date(d.imported_at)}; giá và rủi
              ro từ SSI theo phiên ghi bên cạnh, không phải báo giá trực tiếp.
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
              <SectionNav onTab={setTab} />
              <QuestionHeading id="tai-chinh" n="01" title="Doanh nghiệp làm ăn thế nào?" sub="Doanh thu, lợi nhuận, ROE, ROA nhiều năm; so với ngành ở tab So sánh ngành" />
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
                  {/* Same numbers as the chart; collapsed to keep the page short. */}
                  <details className="fold">
                    <summary>Xem số liệu từng năm</summary>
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
                  </details>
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
                    <dd>{d.years.join(", ") || "Chưa có BCTC năm trong bộ dữ liệu"}</dd>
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
                  {d.notes.length > 0 && (
                    <details className="fold">
                      <summary>Ghi chú về dữ liệu ({d.notes.length})</summary>
                      <div className="small-note">
                        {d.notes.map((n) => (
                          <p key={n}>{n}</p>
                        ))}
                      </div>
                    </details>
                  )}
                </Panel>
              </div>
              <QuestionHeading id="dinh-gia" n="02" title="Giá hiện tại đắt hay rẻ?" sub="Giá hợp lý ước tính theo ba kịch bản, từ bản đánh giá cơ bản đã lưu" />
              <ValuationSnapshot ticker={ticker} />
              <SSIChart symbol={ticker} />
              <QuestionHeading id="rui-ro" n="03" title="Mua vào có rủi ro gì?" sub="Biến động, sụt giảm, thanh khoản từ giá SSI và các sự kiện doanh nghiệp gần đây" />
              <RiskCard ticker={ticker} />
              <EventTimeline ticker={ticker} />
              <Strengths ticker={ticker} />
            </>
          )}
          {tab === "financials" && (
            <>
              {d.series.length > 0 && (
                <Panel>
                  <SectionTitle title="Kết quả kinh doanh qua các năm" sub="Doanh thu và lợi nhuận sau thuế, tỷ đồng · bảng chi tiết bên dưới" />
                  <FinancialChart rows={d.series} />
                </Panel>
              )}
              <Financials ticker={ticker} />
            </>
          )}{" "}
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
