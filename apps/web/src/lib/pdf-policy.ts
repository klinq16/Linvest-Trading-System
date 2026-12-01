import { timingSafeEqual } from "node:crypto";

export function authorized(value: string | null, secret: string): boolean {
  if (!secret || !value) return false;
  const expected = Buffer.from(`Bearer ${secret}`);
  const actual = Buffer.from(value);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

export function reportURL(value: unknown, origin: string): URL {
  if (typeof value !== "string") throw new Error("Invalid report URL");
  const url = new URL(value);
  if (
    url.origin !== new URL(origin).origin ||
    url.username ||
    url.password ||
    url.hash ||
    !/^\/report\/[A-Z0-9]{2,12}$/.test(url.pathname) ||
    !/^[a-f0-9]{32}$/.test(url.searchParams.get("snapshot") || "") ||
    url.searchParams.get("render") !== "1" ||
    url.searchParams.getAll("snapshot").length !== 1 ||
    url.searchParams.getAll("render").length !== 1 ||
    [...url.searchParams.keys()].some(
      (k) => !["snapshot", "render"].includes(k),
    )
  )
    throw new Error("Invalid report URL");
  return url;
}
