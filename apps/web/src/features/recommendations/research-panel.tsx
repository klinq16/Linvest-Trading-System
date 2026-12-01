"use client";

import { useEffect, useState } from "react";
import { useApi } from "@/lib/api/client";
import { Panel } from "@/components/ui/common";
import ResearchDocument from "./research-document";
import type { ResearchReport } from "./research-types";

const messages: Record<string, string> = {
  not_generated:
    "Bạn có thể tạo báo cáo AI chuyên sâu từ dữ liệu hiện có. Kết quả được lưu; mở lại trang hoặc xuất PDF không gọi AI thêm. Bên dưới là bản nhận xét bằng quy tắc.",
  attempted:
    "Đang diễn giải và kiểm tra bằng chứng. Bạn có thể tiếp tục đọc dữ liệu bên dưới; bước này có thể mất khoảng một phút.",
  invalid_output:
    "Nội dung AI chưa đạt kiểm tra bằng chứng hoặc độ dài. Hệ thống giữ báo cáo bằng quy tắc; không tự gọi lại API.",
  incomplete:
    "AI chưa hoàn tất báo cáo. Hệ thống hiển thị bản bằng quy tắc; không tự gọi lại API.",
  provider_error:
    "Dịch vụ AI chưa trả kết quả. Hệ thống giữ nhận xét bằng quy tắc và biểu đồ dữ liệu thật.",
  interrupted:
    "Lượt tạo trước bị gián đoạn. Nhận xét bằng quy tắc vẫn sẵn sàng; hệ thống không tự gọi lại và tính phí lặp.",
};

export default function ResearchPanel({
  ticker,
  analysisId,
}: {
  ticker: string;
  analysisId: string;
}) {
  const [revision, setRevision] = useState(0);
  const [pending, setPending] = useState(false);
  const [polling, setPolling] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const resource = useApi<ResearchReport>(
    `/api/v1/stocks/${ticker}/research-commentary?revision=${revision}`,
    pending || polling ? 2500 : 0,
  );
  useEffect(() => {
    setPolling(resource.data?.status === "attempted");
  }, [resource.data]);
  async function generate() {
    setPending(true);
    setError(null);
    try {
      const response = await fetch("/api/research-commentary", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ticker, analysis_id: analysisId }),
      });
      const body = await response.json();
      if (!response.ok)
        throw new Error(
          typeof body.detail === "string"
            ? body.detail
            : "Chưa tạo được nhận định chuyên sâu.",
        );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Chưa kết nối được dịch vụ.");
    } finally {
      setPending(false);
      setRevision((v) => v + 1);
    }
  }
  const d = resource.data;
  return (
    <Panel className="deep-panel">
      {!d && (
        <p role={resource.error ? "alert" : "status"}>
          {resource.error || "Đang chuẩn bị hồ sơ phân tích…"}
        </p>
      )}
      {d && (
        <>
          {d.analysis_message && (
            <p className="deep-status">{d.analysis_message}</p>
          )}
          {messages[d.status] && (
            <p className="deep-status" role="status">
              {messages[d.status]}
            </p>
          )}
          {(d.status === "not_generated" || pending || polling) && (
            <div className="deep-generate">
              <button
                className="button primary"
                disabled={pending || polling || d.analysis_status !== "ready"}
                onClick={() => void generate()}
              >
                {pending || polling
                  ? "Đang tạo nhận định…"
                  : "Tạo nhận định chuyên sâu"}
              </button>
              <span className="deep-caption">
                Chỉ tạo khi bấm · Dùng lại cho cùng bản dữ liệu
              </span>
            </div>
          )}
          {error && (
            <p role="alert" className="notice error">
              {error}
            </p>
          )}
          <ResearchDocument report={d} />
        </>
      )}
    </Panel>
  );
}
