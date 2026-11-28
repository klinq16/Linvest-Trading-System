"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  ArrowUpRight,
  BookOpen,
  ChartNoAxesCombined,
  CircleHelp,
  Database,
  Layers3,
  LayoutDashboard,
  Search,
} from "lucide-react";
import { useState, type ReactNode } from "react";
import { BRAND } from "@/lib/brand";

function StockSearch({ id }: { id: string }) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  return (
    <form
      className="stock-search"
      role="search"
      aria-label="Tra cứu cổ phiếu"
      onSubmit={(event) => {
        event.preventDefault();
        if (query.trim())
          router.push(`/thi-truong?q=${encodeURIComponent(query.trim())}`);
      }}
    >
      <label className="sr-only" htmlFor={id}>
        Tìm cổ phiếu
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
          onChange={(event) => setQuery(event.target.value)}
        />
        <button type="submit" aria-label="Tìm cổ phiếu">
          <Search size={17} aria-hidden="true" />
        </button>
      </div>
    </form>
  );
}

const links = [
  { href: "/", name: "Tổng quan", icon: LayoutDashboard },
  { href: "/thi-truong", name: "Khám phá cổ phiếu", icon: ChartNoAxesCombined },
  { href: "/nganh", name: "Phân tích ngành", icon: Layers3 },
  { href: "/nguon", name: "Dữ liệu & nguồn", icon: Database },
];
export default function Shell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  if (pathname.startsWith("/report/"))
    return (
      <>
        <a className="skip-link no-print" href="#report-main">
          Đi đến báo cáo
        </a>
        <main id="report-main" style={{ padding: 0, maxWidth: "none" }}>
          {children}
        </main>
      </>
    );
  return (
    <>
      <a className="skip-link" href="#main">
        Đi đến nội dung
      </a>
      <aside className="sidebar">
        <Link
          href="/"
          className="brand"
          aria-label={`${BRAND.name}, trang chủ`}
          translate="no"
        >
          <span className="brand-mark" aria-hidden="true">
            {BRAND.initials}
          </span>
          <span>
            {BRAND.name}
            <span className="brand-sub">{BRAND.slogan}</span>
          </span>
        </Link>
        <div className="nav-caption">Không gian nghiên cứu</div>
        <nav aria-label="Điều hướng chính">
          {links.map(({ href, name, icon: Icon }) => (
            <Link
              key={href}
              href={href}
              className={`nav-item ${pathname === href ? "active" : ""}`}
              aria-current={pathname === href ? "page" : undefined}
            >
              <Icon size={19} aria-hidden="true" />
              {name}
              {pathname === href && <span className="nav-marker" />}
            </Link>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <BookOpen size={23} />
          <h3>
            Hiểu doanh nghiệp.
            <br />
            Trước khi quyết định.
          </h3>
          <p>BCTC, chỉ số và bối cảnh ngành trong cùng một góc nhìn.</p>
          <Link href="/nguon">
            Tìm hiểu nguồn dữ liệu <ArrowUpRight size={15} />
          </Link>
        </div>
        <div className="sidebar-foot">Dành cho nghiên cứu độc lập</div>
      </aside>
      <div className="workspace">
        <header className="topbar">
          <span className="topbar-title">Nghiên cứu cổ phiếu Việt Nam</span>
          <div className="header-stock-search">
            <StockSearch id="header-stock-search" />
          </div>
          <div className="topbar-right">
            <Link
              className="help-button"
              href="/nguon"
              aria-label="Thông tin nguồn dữ liệu"
            >
              <CircleHelp size={20} aria-hidden="true" />
            </Link>
            <span className="avatar" aria-label="Phiên nghiên cứu cá nhân">
              {BRAND.initials}
            </span>
          </div>
        </header>
        <main id="main" tabIndex={-1}>
          {children}
        </main>
        <footer className="app-footer">
          <span translate="no">
            {BRAND.name} · {BRAND.slogan}
          </span>
          <span>Công cụ nghiên cứu, không thực hiện giao dịch.</span>
        </footer>
      </div>
    </>
  );
}
