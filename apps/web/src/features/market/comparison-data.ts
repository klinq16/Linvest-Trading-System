export type IndexBar = { time: string; close: number };
export type ComparisonPoint = { time: string } & Record<
  string,
  string | number
>;

/** One shared session/baseline for every index; never fill missing prices. */
export function normalizeIndices(
  series: Record<string, IndexBar[]>,
  days: number,
) {
  const keys = Object.keys(series);
  if (!keys.length) return [] as ComparisonPoint[];
  const maps = keys.map(
    (key) =>
      new Map(
        series[key]
          .filter(
            (bar) =>
              /^\d{4}-\d{2}-\d{2}$/.test(bar.time) &&
              Number.isFinite(bar.close) &&
              bar.close > 0,
          )
          .map((bar) => [bar.time, bar.close]),
      ),
  );
  const common = [...maps[0].keys()]
    .filter((day) => maps.every((map) => map.has(day)))
    .sort();
  if (!common.length) return [] as ComparisonPoint[];
  const cutoff = new Date(`${common.at(-1)}T00:00:00Z`);
  cutoff.setUTCDate(cutoff.getUTCDate() - days);
  const dates = common.filter(
    (day) => day >= cutoff.toISOString().slice(0, 10),
  );
  return dates.map((day) => {
    const point: ComparisonPoint = { time: day };
    keys.forEach((key, i) => {
      point[key] = (maps[i].get(day)! / maps[i].get(dates[0])!) * 100;
    });
    return point;
  });
}
