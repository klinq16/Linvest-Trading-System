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
import { useApi } from "@/lib/api/client";
import type { MarketOverview, SymbolsResponse } from "@/lib/api/types";
import { date, number } from "@/lib/format";
import { Badge, Panel, SectionTitle, State } from "@/components/ui/common";
import { useSSIIndex } from "@/features/market/ssi-chart";
import MarketIndices from "./indices";
import MarketComparison from "./comparison";
import SectorHeatmap from "./heatmap";
import IntroStory, { useIntro } from "@/features/intro/intro-story";

export default function Dashboard() {
  const market = useSSIIndex();
  const { data, error, loading } = useApi<MarketOverview>(
    "/api/v1/market/overview",
  );
  const list = useApi<SymbolsResponse>("/api/v1/symbols?page_size=6");
  const intro = useIntro();
  return (
    <div className="page-stack">
      {intro.open && <IntroStory onClose={intro.close} />}
      <div className="page-heading">
        <div>
          <div className="breadcrumb">
            Không gian nghiên cứu / Thị trường Việt Nam
          </div>
          <h1>Nghiên cứu cổ phiếu cùng Linvest.</h1>
          <p>
            Mỗi cổ phiếu được đọc qua ba câu hỏi: doanh nghiệp làm ăn thế nào,
            giá đắt hay rẻ, và mua vào có rủi ro gì.
          </p>
          <div className="pipeline" aria-label="Luồng phân tích">
            <span>Thị trường</span>→<span>Ngành</span>→<span>Doanh nghiệp</span>
            →<span>Định giá</span>→<span>Rủi ro</span>→<span>Báo cáo</span>
          </div>
        </div>
        <div className="heading-actions">
          <button type="button" className="button" onClick={intro.show}>
            Xem câu chuyện
          </button>
          <Link className="button primary" href="/bat-dau">
            <Database size={16} /> Bắt đầu từ đâu?
          </Link>
        </div>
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
      <MarketIndices />
      <MarketComparison />
      <SectorHeatmap />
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
