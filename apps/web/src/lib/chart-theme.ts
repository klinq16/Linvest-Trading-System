// One palette and axis style for every chart. VN-Index is always a calm
// slate "context" line; the stock or strategy under study is the strong blue.
export const CHART = {
  stock: "#315be8",
  vnindex: "#6b7a90",
  hnx: "#8b46de",
  upcom: "#10859b",
  rule: "#315be8",
  hold: "#c07a1a",
  secondary: "#9db3f5",
  up: "#05734d",
  down: "#b3263b",
  candleUp: "#169b70",
  candleDown: "#df525e",
  grid: "#e7edf4",
  tick: "#5f6f84",
  reference: "#a8b7cd",
  fontSize: 11,
} as const;

export const INDEX_COLOR: Record<string, string> = {
  VNINDEX: CHART.vnindex,
  "VN-Index": CHART.vnindex,
  HNXINDEX: CHART.hnx,
  "HNX-Index": CHART.hnx,
  HNXUPCOMINDEX: CHART.upcom,
  UPCOMINDEX: CHART.upcom,
  "UPCoM-Index": CHART.upcom,
};

// Shared recharts axis props.
export const axisProps = {
  tick: { fill: CHART.tick, fontSize: CHART.fontSize },
  tickLine: false,
  axisLine: false,
} as const;

const vn = (digits: number) =>
  new Intl.NumberFormat("vi-VN", { maximumFractionDigits: digits });

// dd/mm, or mm/yyyy when the series spans more than a year.
export function axisDate(spanDays: number) {
  return (value: string) => {
    const [y, m, d] = String(value).slice(0, 10).split("-");
    if (!y || !m) return String(value);
    return spanDays > 370 ? `${m}/${y}` : `${d}/${m}`;
  };
}

export function spanDays(first?: string, last?: string) {
  if (!first || !last) return 0;
  return (Date.parse(last) - Date.parse(first)) / 86_400_000;
}

// Compact Vietnamese tick labels: 1,2 tỷ · 350 tr · 12,5 N.
export function axisNumber(value: number) {
  const a = Math.abs(value);
  if (a >= 1e9) return `${vn(1).format(value / 1e9)} tỷ`;
  if (a >= 1e6) return `${vn(1).format(value / 1e6)} tr`;
  if (a >= 1e4) return `${vn(1).format(value / 1e3)} N`;
  return vn(a < 10 ? 2 : 0).format(value);
}
