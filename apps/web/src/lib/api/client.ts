"use client";
import { useEffect, useState } from "react";

export const API = (
  process.env.NEXT_PUBLIC_API_BASE_URL || "http://127.0.0.1:8000"
).replace(/\/$/, "");

const TIMEOUT_MS = 30000;

class TimeoutError extends Error {
  constructor() {
    super("timeout");
    this.name = "TimeoutError";
  }
}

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
      // Give up after TIMEOUT_MS so a stuck request ends in an error with a
      // retry button instead of an endless spinner.
      const request = new AbortController();
      const stop = () => request.abort();
      abort.signal.addEventListener("abort", stop);
      const timer = setTimeout(() => request.abort(new TimeoutError()), TIMEOUT_MS);
      fetch(API + path, { signal: request.signal, cache: "no-store" })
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
          if (abort.signal.aborted) return;
          const timedOut =
            e instanceof TimeoutError || request.signal.reason instanceof TimeoutError;
          if (e.name === "AbortError" && !timedOut) return;
          setState({
            data: null,
            error: timedOut
              ? "Máy chủ phản hồi quá lâu."
              : e.message || "Không kết nối được API. Kiểm tra backend đang chạy.",
            loading: false,
          });
        })
        .finally(() => {
          clearTimeout(timer);
          abort.signal.removeEventListener("abort", stop);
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
