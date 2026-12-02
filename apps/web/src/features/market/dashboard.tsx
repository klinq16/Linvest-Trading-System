"use client";
import Link from "next/link";
import { BookOpen } from "lucide-react";
import { useApi } from "@/lib/api/client";
import type { MarketOverview } from "@/lib/api/types";
import { date, number } from "@/lib/format";
import { useSSIIndex } from "@/features/market/ssi-chart";
import MarketComparison from "./comparison";
import SectorHeatmap from "./heatmap";
import IndexStrip from "./index-strip";
import { BreadthCard, SectorPerformance, TopMovers, useHeatmap } from "./market-pulse";
import IntroStory, { useIntro } from "@/features/intro/intro-story";

export default function Dashboard() {
  const market = useSSIIndex();
  const overview = useApi<MarketOverview>("/api/v1/market/overview");
  const heatmap = useHeatmap("1d");
  const intro = useIntro();
  const o = overview.data;
  return (
    <div className="page-stack overview-page">
      {intro.open && <IntroStory onClose={intro.close} />}
      <div className="overview-head">
        <div>
          <h1>Tổng quan thị trường</h1>
          <p>
            Dữ liệu cuối ngày · phiên {date(market.data?.as_of)} ·{" "}
            <span className={`status-dot ${market.data && !market.data.stale ? "green" : "amber"}`} />{" "}
            {market.data ? (market.data.stale ? "SSI cache cũ" : "SSI FastConnect") : "Đang kết nối SSI"}
          </p>
        </div>
        <div className="heading-actions">
          <button type="button" className="button" onClick={intro.show}>
            Xem câu chuyện
          </button>
          <Link className="button primary" href="/bat-dau">
            <BookOpen size={16} aria-hidden="true" /> Bắt đầu từ đâu?
          </Link>
        </div>
      </div>

      <IndexStrip />

      <div className="overview-row">
        <MarketComparison />
        <BreadthCard heatmap={heatmap} />
      </div>

      <div className="overview-row">
        <SectorHeatmap />
        <SectorPerformance />
      </div>

      <TopMovers heatmap={heatmap} />

      <p className="overview-foot">
        Danh mục {number(o?.symbols)} doanh nghiệp (HOSE · HNX · UPCoM), {number(o?.financial_coverage)} mã có BCTC
        {o?.years?.[1] ? `, kỳ mới nhất FY${o.years[1]}` : ""}. Giá và chỉ số từ SSI FastConnect, cập nhật sau mỗi phiên.{" "}
        <Link href="/nguon">Dữ liệu &amp; nguồn</Link>
      </p>
    </div>
  );
}
