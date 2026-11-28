export function number(value: number | null | undefined, digits = 0) {
  return value == null || !Number.isFinite(value)
    ? "—"
    : new Intl.NumberFormat("vi-VN", { maximumFractionDigits: digits }).format(
        value,
      );
}
export function percent(value: number | null | undefined) {
  return value == null
    ? "—"
    : new Intl.NumberFormat("vi-VN", {
        style: "percent",
        maximumFractionDigits: 1,
      }).format(value);
}
export function billion(value: number | null | undefined) {
  return value == null ? "—" : number(value / 1e9, 1);
}
export function date(value: string | null | undefined) {
  if (!value) return "Chưa có";
  const d = new Date(value);
  return isNaN(d.getTime())
    ? "Không rõ ngày"
    : new Intl.DateTimeFormat("vi-VN", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        timeZone: "Asia/Saigon",
      }).format(d);
}
