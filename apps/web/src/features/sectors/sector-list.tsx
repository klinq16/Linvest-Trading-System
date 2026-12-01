"use client";
import Link from "next/link";
import { useState } from "react";
import { Layers3 } from "lucide-react";
import { useApi } from "@/lib/api/client";
import { PagePurpose, State, Term } from "@/components/ui/common";
import { date, number, percent } from "@/lib/format";

type Heatmap = {
  state: "ready" | "pending";
  period: string;
  as_of?: string;
  note: string;
  sectors: {
    name: string;
    value: number;
    count: number;
    performance: number | null;
    weighted_performance?: number | null;
    contribution?: number | null;
    comparable: number;
  }[];
};
const PERIODS = [
  { id: "1d", name: "1 phiên" },
  { id: "1m", name: "1 tháng" },
  { id: "3m", name: "3 tháng" },
];

export default function SectorList() {
  const [period, setPeriod] = useState("1m");
  const result = useApi<{
    items: { name: string; count: number }[];
    basis: string;
  }>("/api/v1/sectors");
  const market = useApi<Heatmap>(`/api/v1/market/heatmap?period=${period}`);
  const perf = new Map(
    market.data?.state === "ready"
      ? market.data.sectors.map((s) => [s.name, s])
      : [],
  );
  return (
    <div className="page-stack">
      <div className="page-heading">
        <div>
          <div className="breadcrumb">Nghiên cứu / Ngành</div>
          <h1>Từ ngành, đến doanh nghiệp.</h1>
          <PagePurpose>
            Trang này dùng để xem ngành nào đang tăng/giảm và mở danh sách
            doanh nghiệp cùng ngành. So sánh một doanh nghiệp với{" "}
            <Term k="median" /> của ngành giúp con số có ý nghĩa hơn.
          </PagePurpose>
        </div>
        <div className="tabs" role="group" aria-label="Kỳ hiệu suất">
          {PERIODS.map((p) => (
            <button
              key={p.id}
              type="button"
              className={p.id === period ? "selected" : ""}
              aria-pressed={p.id === period}
              onClick={() => setPeriod(p.id)}
            >
              {p.name}
            </button>
          ))}
        </div>
      </div>
      <State loading={result.loading} error={result.error} />
      <div className="industry-grid">
        {result.data?.items.map((s, i) => {
          const m = perf.get(s.name);
          return (
            <Link
              key={s.name}
              href={`/thi-truong?sector=${encodeURIComponent(s.name)}`}
              className="panel industry-card"
            >
              <div
                className="industry-icon"
                style={{
                  background: i % 2 ? "#e5f3ef" : "#edf1ff",
                  color: i % 2 ? "#087c65" : "#315be8",
                }}
              >
                <Layers3 size={22} />
              </div>
              <h2>{s.name}</h2>
              <p>
                <b>{number(s.count)}</b> doanh nghiệp trong danh mục
              </p>
              {m && m.performance != null ? (
                <p>
                  Trung vị giá {PERIODS.find((p) => p.id === period)?.name}:{" "}
                  <b className={m.performance >= 0 ? "positive" : "negative"}>
                    {m.performance >= 0 ? "+" : ""}
                    {percent(m.performance / 100)}
                  </b>{" "}
                  · {number(m.comparable)} mã đủ dữ liệu · vốn hóa{" "}
                  {number(m.value / 1e12, 1)} nghìn tỷ
                  {m.weighted_performance != null && (
                    <>
                      <br />
                      Theo vốn hóa:{" "}
                      <b className={m.weighted_performance >= 0 ? "positive" : "negative"}>
                        {m.weighted_performance >= 0 ? "+" : ""}
                        {percent(m.weighted_performance / 100)}
                      </b>{" "}
                      · đóng góp{" "}
                      {m.contribution != null
                        ? `${m.contribution >= 0 ? "+" : ""}${number(m.contribution, 2)} điểm %`
                        : "—"}{" "}
                      vào thay đổi vốn hóa toàn thị trường
                    </>
                  )}
                </p>
              ) : (
                <p className="footnote">Chưa có hiệu suất cho kỳ này.</p>
              )}
              <span className="text-link">Xem danh sách doanh nghiệp</span>
            </Link>
          );
        })}
      </div>
      <p className="footnote">
        {result.data?.basis}{" "}
        {market.data?.state === "ready"
          ? `Hiệu suất ngành từ snapshot giá SSI phiên ${date(market.data.as_of)}. ${market.data.note}`
          : market.data?.note ||
            "Chưa có snapshot giá SSI; chạy sync-market để có hiệu suất ngành."}
      </p>
    </div>
  );
}
