// "Recently viewed" stocks, kept only in this browser (localStorage), newest first.
const KEY = "linvest-recent-stocks";
const MAX = 6;

export type Recent = { ticker: string; name: string };

export function readRecent(): Recent[] {
  if (typeof window === "undefined") return [];
  try {
    const v = JSON.parse(window.localStorage.getItem(KEY) || "[]");
    return Array.isArray(v) ? v.filter((x) => x && typeof x.ticker === "string").slice(0, MAX) : [];
  } catch {
    return [];
  }
}

export function pushRecent(item: Recent) {
  if (typeof window === "undefined") return;
  const next = [item, ...readRecent().filter((x) => x.ticker !== item.ticker)].slice(0, MAX);
  try {
    window.localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* storage full or disabled: recent list is optional */
  }
}
