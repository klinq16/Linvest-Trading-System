import Link from "next/link";
export default function NotFound() {
  return (
    <section className="panel empty">
      <h1>Không tìm thấy trang</h1>
      <p>Kiểm tra địa chỉ hoặc tìm mã cổ phiếu trong danh mục.</p>
      <Link className="button primary" href="/thi-truong">
        Mở danh mục cổ phiếu
      </Link>
    </section>
  );
}
