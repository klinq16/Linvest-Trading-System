"use client";
export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <section className="panel empty">
      <h1>Chưa tải được màn hình</h1>
      <p>Dữ liệu của bạn không bị thay đổi. Thử mở lại màn hình.</p>
      <button className="button primary" onClick={reset}>
        Thử lại
      </button>
    </section>
  );
}
