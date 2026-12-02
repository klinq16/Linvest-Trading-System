"use client";
import { BookOpen, ChevronDown, Search } from "lucide-react";
import { useMemo, useState } from "react";
import {
  GLOSSARY_CATEGORIES,
  filterGlossary,
  type GlossaryCategory,
} from "@/lib/glossary";

// Searchable, filterable glossary; each term opens to its plain-language
// explanation and, where there is one, the formula Linvest uses.
export default function GlossaryBrowser() {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<GlossaryCategory | "all">("all");
  const [open, setOpen] = useState<Set<string>>(new Set(["pe", "pb"]));
  const items = useMemo(() => filterGlossary(query, category), [query, category]);

  function toggle(key: string) {
    setOpen((o) => {
      const next = new Set(o);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  return (
    <section className="start-card glossary-browser" aria-labelledby="tu-dien">
      <div className="start-card-head">
        <span className="start-icon" aria-hidden="true">
          <BookOpen size={22} />
        </span>
        <div>
          <h2 id="tu-dien">Từ điển tài chính</h2>
          <p>Hiểu các chỉ số và thuật ngữ dùng trong Linvest.</p>
        </div>
      </div>
      <label className="glossary-search">
        <Search size={17} aria-hidden="true" />
        <span className="sr-only">Tìm thuật ngữ</span>
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Tìm thuật ngữ, ví dụ: ROE, P/E, MACD…"
        />
      </label>
      <div className="glossary-filters" role="group" aria-label="Lọc theo nhóm">
        {[{ id: "all" as const, label: "Tất cả" }, ...GLOSSARY_CATEGORIES].map((c) => (
          <button
            key={c.id}
            type="button"
            aria-pressed={category === c.id}
            onClick={() => setCategory(c.id)}
          >
            {c.label}
          </button>
        ))}
      </div>
      <p className="glossary-count" role="status">
        {items.length} thuật ngữ
      </p>
      {items.length ? (
        <ul className="glossary-grid">
          {items.map(([key, e]) => {
            const isOpen = open.has(key);
            return (
              <li key={key} id={`thuat-ngu-${key}`} className={isOpen ? "is-open" : ""}>
                <button
                  type="button"
                  className="glossary-toggle"
                  aria-expanded={isOpen}
                  aria-controls={`giai-thich-${key}`}
                  onClick={() => toggle(key)}
                >
                  <span>
                    <b>{e.term}</b>
                    <small>{e.en}</small>
                  </span>
                  <ChevronDown size={18} aria-hidden="true" />
                </button>
                {isOpen && (
                  <div id={`giai-thich-${key}`} className="glossary-body">
                    <p>{e.text}</p>
                    {e.formula && (
                      <div className="glossary-formula">
                        <span>Công thức</span>
                        <code>{e.formula}</code>
                      </div>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="empty-note">
          Không tìm thấy thuật ngữ “{query}”. Thử viết không dấu, tên viết tắt (ROE, P/E) hoặc chọn “Tất cả”.
        </p>
      )}
    </section>
  );
}
