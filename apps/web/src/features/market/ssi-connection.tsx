"use client";
import { useState, type FormEvent } from "react";
import { KeyRound } from "lucide-react";
import { API, useApi } from "@/lib/api/client";
import { Badge, SectionTitle, State } from "@/components/ui/common";
import { date } from "@/lib/format";

type SSIStatus = {
  configured: boolean;
  state: string;
  last_success: string | null;
  error: string | null;
  local_setup_enabled: boolean;
  mode: string;
};
export default function SSIConnection() {
  const [revision, setRevision] = useState(0);
  const [key, setKey] = useState("");
  const [secret, setSecret] = useState("");
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const resource = useApi<SSIStatus>(
    `/api/v1/integrations/ssi/status?revision=${revision}`,
    30000,
  );
  async function submit(e: FormEvent) {
    e.preventDefault();
    setPending(true);
    setError(null);
    setMessage(null);
    try {
      const r = await fetch(API + "/api/v1/integrations/ssi/config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ api_key: key, api_secret: secret }),
      });
      const body = await r.json();
      if (!r.ok)
        throw new Error(
          typeof body.detail === "string"
            ? body.detail
            : "Không lưu được cấu hình SSI.",
        );
      setMessage("Đã xác thực SSI và lưu key trên backend local.");
      setRevision((v) => v + 1);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Không kết nối được backend.");
    } finally {
      setKey("");
      setSecret("");
      setPending(false);
    }
  }
  return (
    <>
      <KeyRound className="source-icon" aria-hidden="true" />
      <SectionTitle
        title="Kết nối SSI"
        sub="Cấu hình của chủ ứng dụng, không phải key LLM của người xem"
      />
      <State loading={resource.loading} error={resource.error} />
      {resource.data && (
        <>
          <Badge tone={resource.data.state === "connected" ? "green" : "amber"}>
            {resource.data.state === "connected"
              ? "Đã kết nối SSI"
              : resource.data.configured
                ? "Đã có key, cần kiểm tra"
                : "Chưa cấu hình key"}
          </Badge>
          <p className="source-description">
            Dữ liệu qua REST, làm mới định kỳ. Lần lấy thành công:{" "}
            {date(resource.data.last_success)}. Ngày giao dịch được ghi riêng
            trên biểu đồ.
          </p>
          {resource.data.error && (
            <div className="notice error" role="alert">
              {resource.data.error}
            </div>
          )}
          {resource.data.local_setup_enabled ? (
            <form onSubmit={submit} className="ssi-form">
              <label htmlFor="ssi-key">
                SSI API key
                <input
                  id="ssi-key"
                  name="ssi-api-key"
                  type="password"
                  autoComplete="off"
                  spellCheck={false}
                  maxLength={512}
                  required
                  placeholder="API key của SSI…"
                  value={key}
                  onChange={(e) => setKey(e.target.value)}
                />
              </label>
              <label htmlFor="ssi-secret">
                SSI API secret
                <input
                  id="ssi-secret"
                  name="ssi-api-secret"
                  type="password"
                  autoComplete="off"
                  spellCheck={false}
                  maxLength={512}
                  required
                  placeholder="API secret tương ứng…"
                  value={secret}
                  onChange={(e) => setSecret(e.target.value)}
                />
              </label>
              <button
                className="button primary"
                type="submit"
                disabled={pending}
              >
                {pending ? "Đang kiểm tra…" : "Lưu và kiểm tra SSI"}
              </button>
              <p className="footnote">
                Để trống nếu không muốn thay key hiện tại. Không lưu key trong
                browser; chỉ lưu vào file .env được Git bỏ qua trên backend
                local.
              </p>
            </form>
          ) : (
            <p className="source-description">
              Trang deploy không cho thay key chung. Chủ ứng dụng cấu hình
              SSI_API_KEY và SSI_API_SECRET trong secret môi trường của backend.
            </p>
          )}
          <button
            className="button"
            type="button"
            disabled={pending}
            onClick={async () => {
              setPending(true);
              setError(null);
              try {
                const r = await fetch(API + "/api/v1/market/ssi");
                const b = await r.json();
                if (!r.ok) throw new Error(b.detail || "SSI chưa sẵn sàng.");
                setMessage("Đã lấy dữ liệu VN-Index từ SSI.");
                setRevision((v) => v + 1);
              } catch (e) {
                setError(e instanceof Error ? e.message : "Lỗi kết nối.");
              } finally {
                setPending(false);
              }
            }}
          >
            Kiểm tra kết nối hiện tại
          </button>
        </>
      )}
      <State error={error} />
      {message && (
        <p className="notice" role="status">
          {message}
        </p>
      )}
    </>
  );
}
