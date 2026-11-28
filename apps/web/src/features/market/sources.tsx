"use client";
import { Database, FileCheck2, Radio } from "lucide-react";
import { useApi } from "@/lib/api/client";
import type { DataStatus } from "@/lib/api/types";
import SSIConnection from "@/features/market/ssi-connection";
import { date, number } from "@/lib/format";
import { Badge, Panel, SectionTitle, State } from "@/components/ui/common";
export default function Sources() {
  const r = useApi<DataStatus>("/api/v1/data/status");
  return (
    <div className="page-stack">
      <div className="page-heading">
        <div>
          <div className="breadcrumb">Minh bạch / Nguồn dữ liệu</div>
          <h1>Biết số liệu đến từ đâu.</h1>
          <p>
            Nguồn, kỳ, phiên bản và các giới hạn của bộ dữ liệu đang sử dụng.
          </p>
        </div>
      </div>
      <State loading={r.loading} error={r.error} />
      {r.data && (
        <>
          <div className="source-grid">
            <Panel>
              <Database className="source-icon" />
              <SectionTitle title="Báo cáo tài chính" />
              <Badge tone={r.data.ready ? "green" : "amber"}>
                {r.data.ready ? "Đã nhập kho riêng" : "Chưa nhập dữ liệu"}
              </Badge>
              <dl className="profile-facts">
                <dt>Nguồn</dt>
                <dd>vn-annual-report-miner</dd>
                <dt>Catalog tỷ số</dt>
                <dd>{number(r.data.manifest?.ratio_catalog_count)}</dd>
                <dt>Bản ghi mã / năm</dt>
                <dd>{number(r.data.manifest?.rows)}</dd>
                <dt>Ngày nhập</dt>
                <dd>{date(r.data.imported_at)}</dd>
              </dl>
            </Panel>
            <Panel>
              <SSIConnection />
            </Panel>
            <Panel>
              <FileCheck2 className="source-icon" />
              <SectionTitle title="Khả năng truy vết" />
              <p className="source-description">
                Mỗi lần nhập có checksum, phiên bản công thức và kiểm tra xung
                đột. Dữ liệu gốc không có ngày công bố BCTC, nên không dùng làm
                backtest cơ bản point-in-time.
              </p>
            </Panel>
          </div>
          <Panel>
            <SectionTitle title="Ghi chú bộ dữ liệu" />
            {r.data.manifest?.notes.map((n) => (
              <p className="source-description" key={n}>
                {n}
              </p>
            ))}
            <p className="source-description">
              Đã loại {number(r.data.manifest?.excluded_conflicts)} giá trị xung
              đột nguồn trước khi tính tỷ số. Kết quả tỷ số là dữ liệu nhập từ
              arminer, chưa audit mọi công thức cho mọi loại doanh nghiệp.
            </p>
            <div className="dataset-id">
              <span>Dataset ID</span>
              <code>{r.data.dataset_id || "Chưa có"}</code>
            </div>
          </Panel>
        </>
      )}
    </div>
  );
}
