"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ArrowUpRight,
  BookOpen,
  Compass,
  ChartNoAxesCombined,
  CircleHelp,
  Database,
  Layers3,
  LayoutDashboard,
  History,
  Star,
} from "lucide-react";
import { type ReactNode } from "react";
import StockSearch from "@/features/stocks/search";
import { BackToTop } from "./back-to-top";
import { BRAND } from "@/lib/brand";
import { DISCLAIMER } from "@/lib/rating";

const links = [
  { href: "/bat-dau", name: "Bắt đầu", icon: Compass },
  { href: "/", name: "Tổng quan", icon: LayoutDashboard },
  { href: "/vn30", name: "Rổ VN30", icon: Star },
  { href: "/thi-truong", name: "Khám phá cổ phiếu", icon: ChartNoAxesCombined },
  { href: "/nganh", name: "Phân tích ngành", icon: Layers3 },
  { href: "/backtest", name: "Backtest quy tắc", icon: History },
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
              // Labels are hidden on tablets (icon-only rail); keep a hint.
              title={name}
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
          <Link href="/bat-dau" className="sidebar-guide-link">
            Cách đọc một mã cổ phiếu <ArrowUpRight size={15} />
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
              href="/bat-dau"
              aria-label="Hướng dẫn và thuật ngữ"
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
        <BackToTop />
        <footer className="app-footer">
          <span translate="no">
            {BRAND.name} · {BRAND.slogan}
          </span>
          <span>
            <strong>{DISCLAIMER}</strong>
            <span className="footer-sources">
              Nguồn: SSI FastConnect (giá, chỉ số) · BCTC năm từ bộ dữ liệu
              nhập · Tin CafeF, VnExpress. Không thực hiện giao dịch.{" "}
              <Link href="/cach-tinh">Cách tính &amp; giới hạn dữ liệu →</Link>
            </span>
          </span>
        </footer>
      </div>
    </>
  );
}
