"use client";
import Link from "next/link";
import { Layers3 } from "lucide-react";
import { useApi } from "@/lib/api/client";
import { Panel, State } from "@/components/ui/common";
import { number } from "@/lib/format";

export default function SectorList() {
  const result = useApi<{
    items: { name: string; count: number }[];
    basis: string;
  }>("/api/v1/sectors");
  return (
    <div className="page-stack">
      <div className="page-heading">
        <div>
          <div className="breadcrumb">Nghiên cứu / Ngành</div>
          <h1>Từ ngành, đến doanh nghiệp.</h1>
          <p>
            Khám phá phân bố doanh nghiệp và mở nhóm cùng ngành để nghiên cứu.
          </p>
        </div>
      </div>
      <State loading={result.loading} error={result.error} />
      <div className="industry-grid">
        {result.data?.items.map((s, i) => (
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
            <span className="text-link">Xem danh sách doanh nghiệp</span>
          </Link>
        ))}
      </div>
      <p className="footnote">
        {result.data?.basis} Hiệu suất ngành cần kết nối dữ liệu giá SSI.
      </p>
    </div>
  );
}
