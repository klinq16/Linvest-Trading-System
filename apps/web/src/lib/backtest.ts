// Pure helpers for backtest charts (no React), shared by the market and stock pages.

export type EquityPoint = { time: string; [series: string]: number | string | undefined };

/** Drawdown from the running peak, in percent (0 or negative), per series. */
export function drawdowns(rows: EquityPoint[], keys: string[]): EquityPoint[] {
  const peak: Record<string, number> = {};
  return rows.map((r) => {
    const out: EquityPoint = { time: r.time };
    for (const k of keys) {
      const v = r[k];
      if (typeof v !== "number" || !Number.isFinite(v)) continue;
      peak[k] = Math.max(peak[k] ?? v, v);
      out[k] = (v / peak[k] - 1) * 100;
    }
    return out;
  });
}

/** Keep the last `days` calendar days and rebase each series to 100 at the
 *  first kept point; `days` null keeps the whole series unchanged. */
export function windowed(rows: EquityPoint[], keys: string[], days: number | null): EquityPoint[] {
  if (!rows.length || days == null) return rows;
  const end = Date.parse(rows.at(-1)!.time);
  const kept = rows.filter((r) => end - Date.parse(r.time) <= days * 86_400_000);
  const base = kept[0];
  if (!base) return rows;
  return kept.map((r) => {
    const out: EquityPoint = { time: r.time };
    for (const k of keys) {
      const v = r[k];
      const b = base[k];
      if (typeof v === "number" && typeof b === "number" && b > 0) out[k] = (v / b) * 100;
    }
    return out;
  });
}

/** Deepest drawdown of a series, as a fraction (−0.18 = −18%). */
export function maxDrawdown(rows: EquityPoint[], key: string): number | null {
  let peak = -Infinity;
  let worst: number | null = null;
  for (const r of rows) {
    const v = r[key];
    if (typeof v !== "number" || !Number.isFinite(v)) continue;
    peak = Math.max(peak, v);
    const dd = v / peak - 1;
    worst = worst == null ? dd : Math.min(worst, dd);
  }
  return worst;
}

/** A run id from the URL (?run=…), only when it has the published format. */
export function runParam(value: string | null | undefined): string | null {
  return value && /^[a-f0-9]{16}$/.test(value) ? value : null;
}
