"use client";
import { useEffect, useId, useState } from "react";
import { useRouter } from "next/navigation";
import { Search } from "lucide-react";
import { useApi } from "@/lib/api/client";
import type { SymbolInfo, SymbolsResponse } from "@/lib/api/types";

export default function StockSearch({
  id,
  value,
  onQueryChange,
  onSearch,
  variant = "header",
}: {
  id: string;
  value?: string;
  onQueryChange?: (value: string) => void;
  onSearch?: (value: string) => void;
  variant?: "header" | "filter";
}) {
  const router = useRouter();
  const uid = useId();
  const [local, setLocal] = useState("");
  const query = value ?? local;
  const [debounced, setDebounced] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(query.trim()), 180);
    return () => clearTimeout(timer);
  }, [query]);
  const r = useApi<SymbolsResponse>(
    debounced
      ? `/api/v1/symbols?q=${encodeURIComponent(debounced)}&page_size=8`
      : null,
  );
  const ready = debounced === query.trim() && !r.loading;
  const items = ready ? (r.data?.items ?? []) : [];
  const visible = open && !!query.trim();
  function change(next: string) {
    setLocal(next);
    onQueryChange?.(next);
    setOpen(true);
    setActive(-1);
  }
  function select(item: SymbolInfo) {
    setOpen(false);
    setActive(-1);
    router.push(`/stock/${encodeURIComponent(item.ticker)}`);
  }
  return (
    <form
      className={`stock-search symbol-autocomplete ${variant === "filter" ? "filter-autocomplete" : ""}`}
      role="search"
      aria-label="Tra cứu cổ phiếu"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) setOpen(false);
      }}
      onSubmit={(e) => {
        e.preventDefault();
        if (active >= 0 && items[active]) {
          select(items[active]);
          return;
        }
        const exact = items.find(
          (s) => s.ticker.toLowerCase() === query.trim().toLowerCase(),
        );
        if (exact) {
          select(exact);
          return;
        }
        setOpen(false);
        if (query.trim()) {
          if (onSearch) onSearch(query.trim());
          else router.push(`/thi-truong?q=${encodeURIComponent(query.trim())}`);
        }
      }}
    >
      <label className="sr-only" htmlFor={id}>
        Tìm mã hoặc tên doanh nghiệp
      </label>
      <div className="stock-search-control">
        <Search size={18} aria-hidden="true" />
        <input
          id={id}
          name="q"
          type="search"
          autoComplete="off"
          spellCheck={false}
          placeholder="Tìm mã hoặc tên doanh nghiệp…"
          value={query}
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={visible}
          aria-controls={`${uid}-results`}
          aria-activedescendant={
            visible && active >= 0 ? `${uid}-${active}` : undefined
          }
          onFocus={() => setOpen(true)}
          onChange={(e) => change(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              setOpen(false);
              setActive(-1);
            } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
              e.preventDefault();
              setOpen(true);
              setActive((v) =>
                items.length
                  ? v < 0
                    ? e.key === "ArrowDown"
                      ? 0
                      : items.length - 1
                    : (v + (e.key === "ArrowDown" ? 1 : -1) + items.length) %
                      items.length
                  : -1,
              );
            }
          }}
        />
        <button type="submit" aria-label="Tìm cổ phiếu">
          <Search size={17} />
        </button>
      </div>
      {visible && (
        <div
          className="symbol-results"
          id={`${uid}-results`}
          role="listbox"
          aria-label="Mã doanh nghiệp gợi ý"
        >
          {!ready ? (
            <div className="symbol-search-state" role="status">
              Đang tìm mã…
            </div>
          ) : r.error ? (
            <div className="symbol-search-state" role="status">
              Chưa tải được gợi ý. Nhấn Enter để tìm kiếm.
            </div>
          ) : items.length ? (
            items.map((item, index) => (
              <button
                key={item.ticker}
                type="button"
                role="option"
                id={`${uid}-${index}`}
                aria-selected={active === index}
                className={active === index ? "active" : ""}
                onMouseEnter={() => setActive(index)}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => select(item)}
              >
                <b>{item.ticker}</b>
                <span>
                  {item.name}
                  <small>
                    {item.exchange} · {item.industry || item.sector}
                  </small>
                </span>
              </button>
            ))
          ) : (
            <div className="symbol-search-state" role="status">
              Không tìm thấy mã phù hợp.
            </div>
          )}
        </div>
      )}
    </form>
  );
}
