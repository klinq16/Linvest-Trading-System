"use client";
import { useEffect, useState } from "react";

// Shown under a loading state that has lasted a while: the serverless API may
// be starting, which is normal for the first request after a quiet period.
export function SlowNotice({ afterMs = 8000 }: { afterMs?: number }) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), afterMs);
    return () => clearTimeout(timer);
  }, [afterMs]);
  if (!slow) return null;
  return (
    <p className="slow-notice" role="status">
      Máy chủ đang khởi động hoặc phản hồi chậm, vui lòng chờ thêm vài giây.
    </p>
  );
}

export function RetryButton() {
  return (
    <button type="button" className="button retry-button" onClick={() => window.location.reload()}>
      Thử lại
    </button>
  );
}
