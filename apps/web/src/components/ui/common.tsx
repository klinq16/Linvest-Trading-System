import { AlertCircle, Database, LoaderCircle } from "lucide-react";
import type { ReactNode } from "react";
import { lookup } from "@/lib/glossary";
import { RetryButton, SlowNotice } from "./state-extras";

export function Panel({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return <section className={`panel ${className}`}>{children}</section>;
}
export function SectionTitle({
  title,
  sub,
  action,
}: {
  title: string;
  sub?: string;
  action?: ReactNode;
}) {
  return (
    <div className="section-title">
      <div>
        <h2>{title}</h2>
        {sub && <p>{sub}</p>}
      </div>
      {action}
    </div>
  );
}
export function State({
  loading,
  error,
}: {
  loading?: boolean;
  error?: string | null;
}) {
  // "Not found" is an answer, not a connection problem: no retry advice.
  if (error && /không tìm thấy|not found/i.test(error))
    return (
      <div className="notice error" role="alert">
        <AlertCircle size={18} />
        <span>{error} Kiểm tra lại mã chứng khoán hoặc tìm theo tên doanh nghiệp.</span>
      </div>
    );
  if (error)
    return (
      <div className="notice error" role="alert">
        <AlertCircle size={18} />
        <span>{error} Kiểm tra kết nối và thử tải lại trang.</span>
        <RetryButton />
      </div>
    );
  if (loading)
    return (
      <div className="loading-block">
        <div className="loading" role="status">
          <LoaderCircle className="spinner" size={20} /> Đang tải dữ liệu…
        </div>
        <SlowNotice />
        <div aria-hidden="true">
          <Skeleton rows={3} />
        </div>
      </div>
    );
  return null;
}
// Placeholder rows shown while a slow API call (cold start) is in flight.
export function Skeleton({ rows = 6, label = "Đang tải dữ liệu…" }: { rows?: number; label?: string }) {
  return (
    <div className="skeleton" role="status" aria-label={label}>
      {Array.from({ length: rows }, (_, i) => (
        <span key={i} className="skeleton-line" style={{ width: `${92 - (i % 3) * 14}%` }} />
      ))}
    </div>
  );
}
export function Empty({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <div className="empty">
      <Database size={28} aria-hidden="true" />
      <h3>{title}</h3>
      <p>{children}</p>
    </div>
  );
}
export function Badge({
  children,
  tone = "neutral",
}: {
  children: ReactNode;
  tone?: "neutral" | "blue" | "green" | "amber";
}) {
  return <span className={`badge ${tone}`}>{children}</span>;
}

// Inline glossary term: hover or keyboard focus shows a one-sentence definition.
export function Term({ k, children }: { k: string; children?: ReactNode }) {
  const entry = lookup(k);
  if (!entry) return <>{children}</>;
  return (
    <span className="term" tabIndex={0}>
      {children ?? entry.term}
      <span role="tooltip" className="term-tip">
        <strong>{entry.term}</strong> {entry.text}
      </span>
    </span>
  );
}

// One-line purpose statement shown under a page title.
export function PagePurpose({ children }: { children: ReactNode }) {
  return <p className="page-purpose">{children}</p>;
}

// Up/down value with arrow, colour and a spoken label, so the direction never
// depends on colour alone. `value` is a fraction (0.0123 = 1,23%) unless
// `points` is set, in which case it is already in percent units.
export function Change({
  value,
  points = false,
  digits = 2,
  pill = false,
}: {
  value: number | null | undefined;
  points?: boolean;
  digits?: number;
  pill?: boolean;
}) {
  if (value == null || !Number.isFinite(value))
    return <span className="change flat">—</span>;
  const pct = points ? value : value * 100;
  const dir = pct > 0.005 ? "up" : pct < -0.005 ? "down" : "flat";
  const text = new Intl.NumberFormat("vi-VN", {
    maximumFractionDigits: digits,
    minimumFractionDigits: Math.min(digits, 1),
  }).format(Math.abs(pct));
  const arrow = dir === "up" ? "▲" : dir === "down" ? "▼" : "■";
  const word = dir === "up" ? "tăng" : dir === "down" ? "giảm" : "đứng giá";
  return (
    <span
      className={`change ${dir}${pill ? " pill" : ""}`}
      aria-label={`${word} ${text}%`}
    >
      <span aria-hidden="true">
        {arrow} {dir === "down" ? "−" : dir === "up" ? "+" : ""}
        {text}%
      </span>
    </span>
  );
}
