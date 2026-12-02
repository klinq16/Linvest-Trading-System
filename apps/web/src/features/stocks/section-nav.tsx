"use client";
import { useEffect, useState } from "react";

// Sticky in-page contents for the overview tab. The first four entries are
// sections on this page (the current one is highlighted while scrolling);
// "Kỹ thuật" and "Tin tức" open their own tabs.
const SECTIONS = [
  { id: "doc-nhanh", label: "Đọc nhanh" },
  { id: "tai-chinh", label: "Tài chính" },
  { id: "dinh-gia", label: "Định giá" },
  { id: "rui-ro", label: "Rủi ro" },
];

export default function SectionNav({ onTab }: { onTab: (id: string) => void }) {
  const [active, setActive] = useState(SECTIONS[0].id);
  useEffect(() => {
    const nodes = SECTIONS.map((s) => document.getElementById(s.id)).filter(
      (n): n is HTMLElement => !!n,
    );
    if (!nodes.length) return;
    // A section counts as current once its heading passes the upper third.
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible[0]) setActive(visible[0].target.id);
      },
      { rootMargin: "-56px 0px -60% 0px", threshold: 0 },
    );
    nodes.forEach((n) => observer.observe(n));
    return () => observer.disconnect();
  }, []);

  function go(id: string) {
    const node = document.getElementById(id);
    if (!node) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    node.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
    setActive(id);
  }

  return (
    <nav className="section-nav no-print" aria-label="Mục lục trang cổ phiếu">
      {SECTIONS.map((s) => (
        <a
          key={s.id}
          href={`#${s.id}`}
          aria-current={active === s.id ? "location" : undefined}
          onClick={(e) => {
            e.preventDefault();
            go(s.id);
          }}
        >
          {s.label}
        </a>
      ))}
      <button type="button" onClick={() => onTab("technical")}>
        Kỹ thuật ↗
      </button>
      <button type="button" onClick={() => onTab("news")}>
        Tin tức ↗
      </button>
    </nav>
  );
}
