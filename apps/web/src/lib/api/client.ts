"use client";
import { useEffect, useState } from "react";

export const API = (
  process.env.NEXT_PUBLIC_API_BASE_URL || "http://127.0.0.1:8000"
).replace(/\/$/, "");

export function useApi<T>(path: string | null, refreshMs = 0) {
  const [state, setState] = useState<{
    data: T | null;
    error: string | null;
    loading: boolean;
  }>({ data: null, error: null, loading: !!path });
  useEffect(() => {
    if (!path) return;
    const abort = new AbortController();
    let inFlight = false;
    const load = () => {
      if (inFlight || abort.signal.aborted) return;
      inFlight = true;
      setState((previous) => ({
        ...previous,
        error: null,
        loading: !previous.data,
      }));
      fetch(API + path, { signal: abort.signal, cache: "no-store" })
        .then(async (r) => {
          if (!r.ok) {
            const body = await r.json().catch(() => null);
            throw new Error(
              typeof body?.detail === "string"
                ? body.detail
                : `Không tải được dữ liệu (${r.status}).`,
            );
          }
          return r.json() as Promise<T>;
        })
        .then((data) => {
          if (!abort.signal.aborted)
            setState({ data, error: null, loading: false });
        })
        .catch((e: Error) => {
          if (e.name !== "AbortError")
            setState({
              data: null,
              error:
                e.message ||
                "Không kết nối được API. Kiểm tra backend đang chạy.",
              loading: false,
            });
        })
        .finally(() => {
          inFlight = false;
        });
    };
    setState({ data: null, error: null, loading: true });
    load();
    const interval = refreshMs
      ? setInterval(() => {
          if (document.visibilityState === "visible") load();
        }, refreshMs)
      : undefined;
    return () => {
      abort.abort();
      if (interval) clearInterval(interval);
    };
  }, [path, refreshMs]);
  return state;
}
