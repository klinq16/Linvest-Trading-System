"use client";
import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, Download, Printer } from "lucide-react";
import { API } from "@/lib/api/client";
import { date } from "@/lib/format";
import ReportDocument from "./document";
import type { Report } from "./types";
import "./report.css";

declare global {
  interface Window {
    __REPORT_READY__?: boolean;
  }
}
async function readResponse(response: Response): Promise<Report> {
  const body = await response.json();
  if (!response.ok)
    throw new Error(
      typeof body.detail === "string"
        ? body.detail
        : "Kiểm tra các bội số: điền đủ ba mức theo thứ tự tăng dần.",
    );
  return body;
}
export default function ReportPage({ ticker }: { ticker: string }) {
  const search = useSearchParams();
  const snapshot = search.get("snapshot");
  const renderOnly = search.get("render") === "1";
  const [data, setData] = useState<Report | null>(null);
  const [busy, setBusy] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState("");
  const errorRef = useRef<HTMLParagraphElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (!data || !formRef.current) return;
    for (const [name, value] of Object.entries(data.options)) {
      const field = formRef.current.elements.namedItem(name);
      if (
        field instanceof HTMLInputElement ||
        field instanceof HTMLSelectElement
      )
        field.value = value == null ? "" : String(value);
    }
  }, [data]);
  useEffect(() => {
    if (!snapshot) return;
    const controller = new AbortController();
    setBusy(true);
    setError("");
    fetch(`${API}/api/v1/reports/${encodeURIComponent(snapshot)}`, {
      signal: controller.signal,
    })
      .then(readResponse)
      .then((result) => {
        if (result.profile.ticker !== ticker)
          throw new Error("Bản chụp thuộc mã khác. Hãy tạo báo cáo mới.");
        setData(result);
      })
      .catch((e) => {
        if (e.name !== "AbortError") setError(e.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setBusy(false);
      });
    return () => controller.abort();
  }, [snapshot, ticker]);
  useEffect(() => {
    window.__REPORT_READY__ = false;
    let active = true;
    if (data && !busy)
      document.fonts.ready.then(() =>
        requestAnimationFrame(() =>
          requestAnimationFrame(() => {
            if (active) window.__REPORT_READY__ = true;
          }),
        ),
      );
    return () => {
      active = false;
      window.__REPORT_READY__ = false;
    };
  }, [data, busy]);
  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const options: Record<string, number | null> = {
      years: Number(fields.get("years")),
      chart_days: Number(fields.get("chart_days")),
    };
    for (const kind of ["pe", "pb"])
      for (const scenario of ["bear", "base", "bull"]) {
        const key = `${kind}_${scenario}`,
          value = fields.get(key)?.toString().trim();
        options[key] = value ? Number(value) : null;
      }
    setBusy(true);
    setError("");
    try {
      const result = await readResponse(
        await fetch(`${API}/api/v1/stocks/${ticker}/report`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(options),
        }),
      );
      setData(result);
      window.history.replaceState(
        null,
        "",
        `/report/${ticker}?snapshot=${result.id}`,
      );
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Không tạo được báo cáo. Hãy thử lại.",
      );
      requestAnimationFrame(() => errorRef.current?.focus());
    } finally {
      setBusy(false);
    }
  }
  async function download() {
    if (!data) return;
    setDownloading(true);
    setError("");
    try {
      const response = await fetch(`${API}/api/v1/reports/${data.id}/pdf`);
      if (!response.ok) {
        const body = await response.json();
        throw new Error(
          body.detail || "Chưa xuất được PDF. Hãy dùng In / Lưu PDF.",
        );
      }
      const url = URL.createObjectURL(await response.blob());
      const a = document.createElement("a");
      a.href = url;
      a.download = `${ticker}_research.pdf`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Tải thất bại. Hãy thử lại.");
    } finally {
      setDownloading(false);
    }
  }
  return (
    <div className={`report-workspace ${renderOnly ? "render-only" : ""}`}>
      {!renderOnly && (
        <div className="report-toolbar no-print">
          <Link href={`/stock/${ticker}`}>
            <ArrowLeft size={16} aria-hidden="true" /> Về {ticker}
          </Link>
          <span>Xưởng báo cáo</span>
          <div className="actions">
            <button
              className="button"
              disabled={!data || busy}
              onClick={() => window.print()}
            >
              <Printer size={16} aria-hidden="true" />
              In / Lưu PDF
            </button>
            <button
              className="button primary"
              disabled={!data || busy || downloading}
              onClick={download}
            >
              <Download size={16} aria-hidden="true" />
              {downloading ? "Đang xuất PDF…" : "Tải PDF"}
            </button>
          </div>
        </div>
      )}
      {!renderOnly && (
        <form
          ref={formRef}
          className="report-options no-print"
          onSubmit={create}
        >
          <div>
            <div className="report-eyebrow">TÙY CHỈNH NGHIÊN CỨU</div>
            <h2>Báo cáo {ticker}</h2>
            <p>
              Chọn số kỳ và thêm giả định nếu bạn muốn thử định giá. Mỗi lần tạo
              lưu một bản chụp riêng.
            </p>
            <label>
              Số kỳ tài chính
              <select name="years" defaultValue="5" autoComplete="off">
                {[3, 4, 5, 6].map((n) => (
                  <option key={n} value={n}>
                    {n} năm gần nhất
                  </option>
                ))}
              </select>
            </label>
            <label className="report-chart-option">
              Khoảng thời gian biểu đồ
              <select name="chart_days" defaultValue="90" autoComplete="off">
                <option value="30">1 tháng</option>
                <option value="90">3 tháng</option>
                <option value="180">6 tháng</option>
                <option value="365">1 năm</option>
                <option value="0">Toàn bộ lịch sử đã thu thập</option>
              </select>
            </label>
          </div>
          <div>
            <details className="scenario-advanced">
              <summary>Tùy chọn nâng cao · tự nhập bội số P/E, P/B</summary>
            <fieldset>
              <legend>Bội số tùy chọn · bi quan ≤ cơ sở ≤ lạc quan</legend>
              <p>
                Để trống để dùng bội số ngành từ bản đánh giá cơ bản (trung vị
                và tứ phân vị nhóm cùng ngành). Giá trị lệch xa ngành sẽ được
                cảnh báo trong báo cáo.
              </p>
              {["pe", "pb"].map((kind) => (
                <div className="scenario-fields" key={kind}>
                  <strong>{kind === "pe" ? "P/E" : "P/B"}</strong>
                  {["bear", "base", "bull"].map((scenario, i) => (
                    <label key={scenario}>
                      <span>{["Bi quan", "Cơ sở", "Lạc quan"][i]}</span>
                      <input
                        type="number"
                        name={`${kind}_${scenario}`}
                        min="0.01"
                        max={kind === "pe" ? 100 : 20}
                        step="0.01"
                        inputMode="decimal"
                        autoComplete="off"
                      />
                    </label>
                  ))}
                </div>
              ))}
            </fieldset>
            </details>
            <button className="button primary" disabled={busy} type="submit">
              {busy
                ? "Đang tổng hợp dữ liệu…"
                : data
                  ? "Tạo bản báo cáo mới"
                  : "Tạo báo cáo"}
            </button>
          </div>
        </form>
      )}
      <div className="report-status no-print" aria-live="polite">
        {busy && <p>Đang lấy BCTC, lịch sử giá SSI và kho tin…</p>}
        {error && (
          <p role="alert" tabIndex={-1} ref={errorRef} className="report-error">
            {error}
          </p>
        )}
        {data && (
          <p>
            Bản chụp tạo {date(data.created_at)} · Có thể tải đến{" "}
            {date(data.expires_at)}. Thay đổi tùy chọn được áp dụng khi bạn tạo
            bản mới.
          </p>
        )}
        {data && (data.version ?? 1) < 2 && !renderOnly && (
          <p className="notice">
            Bản báo cáo này chưa gồm khuyến nghị và biểu đồ nến mới. Chọn “Tạo
            bản báo cáo mới” để cập nhật nội dung.
          </p>
        )}
      </div>
      {data ? (
        <ReportDocument data={data} />
      ) : (
        !busy &&
        !renderOnly && (
          <div className="report-intro">
            <span>Hồ sơ nghiên cứu đầu tư</span>
            <h1>
              Một hồ sơ.
              <br />
              Nhiều góc nhìn.
            </h1>
            <p>
              Ba câu hỏi · Đánh giá cơ bản · Rủi ro · Tài chính · Ngành · Định
              giá · Tin tức · Nguồn dữ liệu
            </p>
            <p>Chọn “Tạo báo cáo” để xem dữ liệu thực của {ticker}.</p>
          </div>
        )
      )}
    </div>
  );
}
