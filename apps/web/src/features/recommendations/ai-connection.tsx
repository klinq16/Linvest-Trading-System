"use client";

import { useEffect, useState, type FormEvent } from "react";
import { API, useApi } from "@/lib/api/client";
import { Badge, Panel, SectionTitle, State } from "@/components/ui/common";
import "./ai-connection.css";

type Provider = "openai" | "gemini";
type Status = {
  enabled: boolean;
  provider: Provider;
  configured: boolean;
  local_setup_enabled: boolean;
  providers: Record<Provider, { has_key: boolean; model: string }>;
};
const NAMES = { openai: "OpenAI", gemini: "Gemini" };

export default function AIConnection() {
  const [revision, setRevision] = useState(0);
  const resource = useApi<Status>(
    `/api/v1/integrations/ai/status?revision=${revision}`,
  );
  const [provider, setProvider] = useState<Provider>("openai");
  const [models, setModels] = useState({ openai: "", gemini: "" });
  const [keys, setKeys] = useState({ openai: "", gemini: "" });
  const [enabled, setEnabled] = useState(false);
  const [pending, setPending] = useState<"save" | "test" | "clear" | null>(
    null,
  );
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!resource.data) return;
    setProvider(
      resource.data.provider in NAMES ? resource.data.provider : "openai",
    );
    setEnabled(resource.data.enabled);
    setModels({
      openai: resource.data.providers.openai.model,
      gemini: resource.data.providers.gemini.model,
    });
  }, [resource.data]);

  const hasKey = !!resource.data?.providers[provider].has_key;
  function changed() {
    setMessage(null);
    setError(null);
  }
  async function action(kind: "save" | "test" | "clear") {
    setPending(kind);
    changed();
    try {
      const response = await fetch(
        API + `/api/v1/integrations/ai/${kind === "test" ? "test" : "config"}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            provider,
            model: models[provider].trim(),
            enabled: kind === "clear" ? false : enabled,
            api_key: kind === "clear" ? null : keys[provider] || null,
            clear_api_key: kind === "clear",
          }),
        },
      );
      const body = await response.json();
      if (!response.ok)
        throw new Error(
          typeof body.detail === "string"
            ? body.detail
            : "Chưa cập nhật được cấu hình AI.",
        );
      setMessage(
        kind === "clear"
          ? `Đã xóa key ${NAMES[provider]} và tắt AI.`
          : body.note,
      );
      if (kind !== "test") setRevision((v) => v + 1);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Chưa kết nối được backend.");
    } finally {
      setKeys({ openai: "", gemini: "" });
      setPending(null);
    }
  }
  function save(event: FormEvent) {
    event.preventDefault();
    void action("save");
  }

  return (
    <Panel className="ai-config-panel">
      <SectionTitle
        title="Kết nối AI"
        sub="Cấu hình chung của chủ ứng dụng · OpenAI hoặc Gemini"
      />
      <State loading={resource.loading} error={resource.error} />
      {resource.data && (
        <>
          <div className="ai-config-status">
            <Badge
              tone={
                resource.data.enabled && resource.data.configured
                  ? "green"
                  : "neutral"
              }
            >
              {!resource.data.enabled
                ? "AI đang tắt"
                : resource.data.configured
                  ? "AI đã bật"
                  : "AI chưa sẵn sàng"}
            </Badge>
            <span>
              {NAMES[resource.data.provider] || "Chưa chọn nhà cung cấp"} ·{" "}
              {resource.data.providers[resource.data.provider]?.model || "Chưa có model"} ·{" "}
              {resource.data.providers[resource.data.provider]?.has_key
                ? "Đã có API key"
                : "Chưa có API key"}
            </span>
          </div>
          {resource.data.local_setup_enabled ? (
            <form onSubmit={save} className="ai-config-form">
              <fieldset disabled={!!pending}>
                <div className="ai-config-fields">
                  <label htmlFor="ai-provider">
                    Nhà cung cấp
                    <select
                      id="ai-provider"
                      value={provider}
                      onChange={(e) => {
                        setProvider(e.target.value as Provider);
                        changed();
                      }}
                    >
                      <option value="openai">OpenAI</option>
                      <option value="gemini">Gemini</option>
                    </select>
                  </label>
                  <label htmlFor="ai-model">
                    Tên model
                    <input
                      id="ai-model"
                      value={models[provider]}
                      onChange={(e) => {
                        setModels((v) => ({
                          ...v,
                          [provider]: e.target.value,
                        }));
                        changed();
                      }}
                      placeholder="Tên model trong tài khoản của bạn"
                      maxLength={200}
                      autoComplete="off"
                      spellCheck={false}
                      required={enabled}
                    />
                  </label>
                  <label htmlFor="ai-key" className="ai-config-key">
                    API key {NAMES[provider]}
                    <input
                      id="ai-key"
                      type="password"
                      value={keys[provider]}
                      onChange={(e) => {
                        setKeys((v) => ({ ...v, [provider]: e.target.value }));
                        changed();
                      }}
                      placeholder={
                        hasKey
                          ? "Đã lưu key; để trống để giữ nguyên"
                          : `Nhập API key ${NAMES[provider]}`
                      }
                      maxLength={512}
                      autoComplete="off"
                      spellCheck={false}
                      required={enabled && !hasKey}
                    />
                    <small>
                      {hasKey
                        ? "Đã có key trên backend. Key đã lưu không được trả về trình duyệt."
                        : "Chưa có key cho nhà cung cấp này."}
                    </small>
                  </label>
                </div>
                <label className="ai-config-toggle">
                  <input
                    type="checkbox"
                    checked={enabled}
                    onChange={(e) => {
                      setEnabled(e.target.checked);
                      changed();
                    }}
                  />
                  Bật AI diễn giải cho các lần cập nhật phân tích tiếp theo
                </label>
                <div className="ai-config-actions">
                  <button type="submit" className="button primary">
                    {pending === "save" ? "Đang lưu…" : "Lưu cấu hình AI"}
                  </button>
                  <button
                    type="button"
                    className="button"
                    onClick={() => void action("test")}
                  >
                    {pending === "test"
                      ? "Đang kiểm tra…"
                      : "Kiểm tra kết nối AI"}
                  </button>
                  {hasKey && (
                    <button
                      type="button"
                      className="button"
                      onClick={() => void action("clear")}
                    >
                      {pending === "clear"
                        ? "Đang xóa…"
                        : `Xóa key ${NAMES[provider]}`}
                    </button>
                  )}
                </div>
              </fieldset>
              <p className="footnote">
                Lưu cấu hình không sinh nhận định. Kiểm tra kết nối chỉ xác thực
                key và thông tin model, không gọi sinh văn bản. Chọn model sinh
                văn bản mà tài khoản của bạn có quyền sử dụng.
              </p>
              <p className="footnote">
                Bạn cũng có thể điền trực tiếp trong file{" "}
                <code>services/backend/.env</code>. Khi sửa file bằng tay, khởi
                động lại backend để nạp thay đổi. Bản nhận định đã lưu không tự
                thay đổi khi bạn đổi cấu hình.
              </p>
            </form>
          ) : (
            <p className="research-explanation">
              Trang này chỉ hiển thị trạng thái. Chủ ứng dụng cấu hình key/model
              trong biến môi trường của backend rồi triển khai lại. File .env
              trên máy không tự đồng bộ lên bản web. Khi chưa có API key, hệ thống
              dùng nhận xét bằng quy tắc.
            </p>
          )}
        </>
      )}
      <State error={error} />
      {message && (
        <p className="notice" role="status">
          {message}
        </p>
      )}
    </Panel>
  );
}
