import { AlertCircle, Database, LoaderCircle } from "lucide-react";
import type { ReactNode } from "react";
import { lookup } from "@/lib/glossary";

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
  if (error)
    return (
      <div className="notice error" role="alert">
        <AlertCircle size={18} />
        <span>{error} Kiểm tra kết nối và thử tải lại trang.</span>
      </div>
    );
  if (loading)
    return (
      <div className="loading" role="status">
        <LoaderCircle className="spinner" size={20} /> Đang tải dữ liệu…
      </div>
    );
  return null;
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
