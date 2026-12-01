"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowRight, MessageCircle, Tag, TrendingDown } from "lucide-react";
import { BRAND } from "@/lib/brand";
import { DISCLAIMER } from "@/lib/rating";

const STORAGE_KEY = "linvest-intro-seen";

const scenes = [
  {
    icon: MessageCircle,
    title: "Một tin nhắn trong nhóm chat",
    quote: "“Mã này sắp tăng mạnh, vào ngay đi!”",
    text: "Bạn mua theo, vì ai cũng nói vậy. Không ai nhắc doanh nghiệp đó đang lời hay lỗ.",
  },
  {
    icon: Tag,
    title: "Một nhãn “MUA” không lời giải thích",
    quote: "MUA · Mục tiêu 50.000",
    text: "Bảng khuyến nghị chỉ có nhãn và con số. Giá hiện tại đắt hay rẻ so với cùng ngành? Không thấy đâu.",
  },
  {
    icon: TrendingDown,
    title: "Một cú giảm không ai báo trước",
    quote: "−30% trong hai tuần",
    text: "Đến lúc đó bạn mới biết cổ phiếu này vốn dao động rất mạnh và khó bán khi cần.",
  },
];

const questions = [
  ["01", "Doanh nghiệp làm ăn thế nào?", "Doanh thu, lợi nhuận, ROE nhiều năm, đặt cạnh trung vị cùng ngành."],
  ["02", "Giá hiện tại đắt hay rẻ?", "P/E, P/B từ giá SSI và ba kịch bản giá hợp lý, có giải thích."],
  ["03", "Mua vào có rủi ro gì?", "Mức dao động, lần giảm sâu nhất, thanh khoản và bối cảnh thị trường."],
];

// Full-screen story shown on the first visit to the home page.
export function useIntro() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    try {
      if (!window.localStorage.getItem(STORAGE_KEY)) setOpen(true);
    } catch {
      // Storage blocked (private mode): skip the intro rather than nag.
    }
  }, []);
  const close = useCallback(() => {
    setOpen(false);
    try {
      window.localStorage.setItem(STORAGE_KEY, "1");
    } catch {
      /* ignore */
    }
  }, []);
  return { open, close, show: () => setOpen(true) };
}

export default function IntroStory({ onClose }: { onClose: () => void }) {
  const primary = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    primary.current?.focus({ preventScroll: true });
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = overflow;
      document.removeEventListener("keydown", onKey);
      previous?.focus?.();
    };
  }, [onClose]);

  return (
    <div
      className="intro-layer"
      role="dialog"
      aria-modal="true"
      aria-labelledby="intro-title"
    >
      <div className="intro-inner">
        <div className="intro-brand" translate="no">
          <span className="brand-mark" aria-hidden="true">
            {BRAND.initials}
          </span>
          {BRAND.name}
        </div>
        <p className="intro-kicker">Câu chuyện quen thuộc của nhà đầu tư mới</p>
        <h1 id="intro-title">
          Bạn từng mua một cổ phiếu
          <br />
          mà không biết <em>vì sao</em>?
        </h1>
        <ol className="intro-scenes">
          {scenes.map((s, i) => (
            <li key={s.title} style={{ animationDelay: `${0.15 + i * 0.2}s` }}>
              <s.icon size={22} aria-hidden="true" />
              <h2>{s.title}</h2>
              <blockquote>{s.quote}</blockquote>
              <p>{s.text}</p>
            </li>
          ))}
        </ol>
        <div className="intro-answer" style={{ animationDelay: "0.85s" }}>
          <h2>
            {BRAND.name} giúp bạn tự trả lời ba câu hỏi trước khi quyết định
          </h2>
          <div className="intro-questions">
            {questions.map(([n, q, d]) => (
              <div key={n}>
                <span>{n}</span>
                <strong>{q}</strong>
                <p>{d}</p>
              </div>
            ))}
          </div>
          <p className="intro-note">
            Bằng ngôn ngữ đơn giản, luôn ghi nguồn và kỳ dữ liệu. {DISCLAIMER}
          </p>
          <div className="intro-actions">
            <button
              ref={primary}
              type="button"
              className="button primary intro-cta"
              onClick={onClose}
            >
              Khám phá {BRAND.name} <ArrowRight size={18} aria-hidden="true" />
            </button>
            <Link className="intro-secondary" href="/bat-dau" onClick={onClose}>
              Xem hướng dẫn 5 bước
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
