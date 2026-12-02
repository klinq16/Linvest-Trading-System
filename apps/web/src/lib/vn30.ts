// Pure helpers for the VN30 analysis page: valuation buckets, filters, sort.
// Buckets group the six stored labels into what a beginner asks first:
// is the price below, near or above the estimated fair value, or unknown?

export type Vn30Row = {
  ticker: string;
  name: string;
  sector: string | null;
  status: string;
  rating: string | null;
  price: number | null;
  session: string | null;
  target_base: number | null;
  target_bear?: number | null;
  target_bull?: number | null;
  upside: number | null;
  confidence: string | null;
  confidence_reason?: string | null;
  total_score?: number | null;
  volatility: number | null;
  max_drawdown: number | null;
  return_1m: number | null;
  benchmark_1m: number | null;
  liquidity: number | null;
  prices_as_of: string | null;
};

export type Bucket = "low" | "fair" | "high" | "none";
export const BUCKETS: { id: Bucket; label: string; short: string; tone: string }[] = [
  { id: "low", label: "Thấp hơn giá hợp lý", short: "Định giá thấp", tone: "deep" },
  { id: "fair", label: "Gần mức hợp lý", short: "Gần hợp lý", tone: "fair" },
  { id: "high", label: "Cao hơn giá hợp lý", short: "Định giá cao", tone: "high" },
  { id: "none", label: "Chưa đủ cơ sở kết luận", short: "Chưa đủ cơ sở", tone: "none" },
];

export const analysed = (r: Vn30Row) => r.status === "ready" || r.status === "stale";

export function bucketOf(r: Vn30Row): Bucket {
  if (!analysed(r) || r.confidence === "THẤP") return "none";
  if (r.rating === "MUA" || r.rating === "KHẢ QUAN") return "low";
  if (r.rating === "NẮM GIỮ") return "fair";
  if (r.rating === "KÉM KHẢ QUAN" || r.rating === "BÁN") return "high";
  return "none";
}

export function countBy<T extends string>(rows: Vn30Row[], key: (r: Vn30Row) => T | null | undefined) {
  const out = new Map<T, number>();
  for (const r of rows) {
    const k = key(r);
    if (k) out.set(k, (out.get(k) ?? 0) + 1);
  }
  return out;
}

export type Filters = {
  q: string;
  sector: string;
  bucket: Bucket | "";
  confidence: string;
};

const fold = (s: string) =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D").toLowerCase();

export function filterRows(rows: Vn30Row[], f: Filters) {
  const q = fold(f.q.trim());
  return rows.filter(
    (r) =>
      (!q || fold(`${r.ticker} ${r.name} ${r.sector ?? ""}`).includes(q)) &&
      (!f.sector || r.sector === f.sector) &&
      (!f.bucket || bucketOf(r) === f.bucket) &&
      (!f.confidence || r.confidence === f.confidence),
  );
}

export type SortKey = "gap" | "score" | "liquidity" | "volatility" | "ticker";
export const SORTS: { id: SortKey; label: string }[] = [
  { id: "gap", label: "Chênh lệch giảm dần" },
  { id: "score", label: "Điểm cơ bản giảm dần" },
  { id: "liquidity", label: "Thanh khoản giảm dần" },
  { id: "volatility", label: "Biến động tăng dần" },
  { id: "ticker", label: "Mã A → Z" },
];

// Missing values sink; low-confidence gaps rank last for the gap sort.
export function sortRows(rows: Vn30Row[], key: SortKey) {
  const val = (r: Vn30Row): number | null => {
    if (key === "gap") return r.confidence === "THẤP" ? null : r.upside;
    if (key === "score") return r.total_score ?? null;
    if (key === "liquidity") return r.liquidity;
    if (key === "volatility") return r.volatility == null ? null : -r.volatility;
    return null;
  };
  return [...rows].sort((a, b) => {
    if (key === "ticker") return a.ticker.localeCompare(b.ticker);
    const x = val(a);
    const y = val(b);
    if (x == null && y == null) return a.ticker.localeCompare(b.ticker);
    if (x == null) return 1;
    if (y == null) return -1;
    return y - x;
  });
}
