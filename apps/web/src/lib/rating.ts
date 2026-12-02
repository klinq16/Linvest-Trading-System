// Stored analyses keep the original rating codes (MUA, KHẢ QUAN, ...) so saved
// snapshots, narratives and tests stay valid. The UI shows a valuation-position
// summary instead of a trading instruction.
export const RATING_DISPLAY: Record<string, string> = {
  MUA: "Định giá thấp rõ rệt",
  "KHẢ QUAN": "Thấp hơn ước tính",
  "NẮM GIỮ": "Gần mức hợp lý",
  "KÉM KHẢ QUAN": "Cao hơn ước tính",
  BÁN: "Định giá cao",
  "THEO DÕI": "Chưa đủ cơ sở kết luận",
};

// Colour tone of each valuation-position label (see --val-* tokens). Order is
// cheapest → most expensive; "none" is "not enough basis".
export type RatingTone = "deep" | "below" | "fair" | "above" | "high" | "none";
export const RATING_TONE: Record<string, RatingTone> = {
  MUA: "deep",
  "KHẢ QUAN": "below",
  "NẮM GIỮ": "fair",
  "KÉM KHẢ QUAN": "above",
  BÁN: "high",
  "THEO DÕI": "none",
};
export const RATING_ORDER = ["MUA", "KHẢ QUAN", "NẮM GIỮ", "KÉM KHẢ QUAN", "BÁN", "THEO DÕI"];

export function ratingTone(code?: string | null): RatingTone {
  return (code && RATING_TONE[code]) || "none";
}

// Counts per label in display order, skipping labels with no stock.
export function ratingCounts(codes: (string | null | undefined)[]) {
  const counts = new Map<string, number>();
  for (const c of codes) {
    const key = c && RATING_TONE[c] ? c : "THEO DÕI";
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return RATING_ORDER.filter((c) => counts.has(c)).map((code) => ({
    code,
    count: counts.get(code)!,
  }));
}

export const RATING_HINT =
  "Tóm tắt vị trí giá hiện tại so với giá hợp lý ước tính và điểm thành phần; không phải khuyến nghị mua/bán.";

export const DISCLAIMER =
  "Công cụ phân tích học thuật, không phải khuyến nghị đầu tư.";

// Gaps this large usually come from an assumption (target multiple, ROE, cost of
// equity) rather than a reliable opportunity; beginners should read them so.
export const LARGE_GAP = 0.4;
export const LARGE_GAP_NOTE =
  "Chênh lệch trên 40% thường phản ánh giả định (bội số mục tiêu, ROE, chi phí vốn) hơn là cơ hội chắc chắn; xem mục Giả định trước khi dựa vào con số này.";

export function isLargeGap(upside?: number | null) {
  return upside != null && Math.abs(upside) > LARGE_GAP;
}

export function ratingLabel(code?: string | null) {
  if (!code) return RATING_DISPLAY["THEO DÕI"];
  return RATING_DISPLAY[code] ?? code;
}

// Replace stored codes inside free text (narratives) with display labels.
// Longest codes first so "KHẢ QUAN" never matches inside "KÉM KHẢ QUAN".
const CODES = Object.keys(RATING_DISPLAY).sort((a, b) => b.length - a.length);
const PATTERN = new RegExp(
  `(?<![\\p{L}\\p{N}])(${CODES.map((c) => c.replace(/ /g, "\\s+")).join("|")})(?![\\p{L}\\p{N}])`,
  "gu",
);

export function relabelText(text: string) {
  return text.replace(PATTERN, (match) => {
    const code = CODES.find((c) => c === match.replace(/\s+/g, " "));
    return code ? RATING_DISPLAY[code] : match;
  });
}
