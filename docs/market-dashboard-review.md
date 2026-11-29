# Gợi ý mã, bản đồ nhiệt và ba chỉ số — 29/11/2026

Triển khai trong `project/`, dùng dữ liệu SSI thật và Neon hiện có.

## Chức năng

- Tìm mã: ô trên header và trang khám phá cùng dùng gợi ý có debounce 180ms,
  tối đa 8 kết quả, khớp mã/tên không dấu; mã chính xác/prefix được ưu tiên.
  Gõ `v` hiện VCB, VIC, VHM, VNM, VPB, VIB, VRE…; chọn mở thẳng hồ sơ.
- Heatmap: 11 ngành, bấm ngành xem mã, bấm mã mở hồ sơ; tooltip, breadcrumb,
  bảng hiệu suất và chọn 1 phiên/1 tháng/3 tháng. Diện tích theo giá × listedShare;
  màu ngành theo trung vị hiệu suất, ô thiếu kỳ có màu xám.
- Chỉ số: ba ô nhỏ có lịch sử thật; chọn VN/HNX/UPCoM đổi biểu đồ chi tiết và
  thống kê độ rộng/GTGD theo chỉ số đang chọn. Khung 7/30/90/180/365 ngày từ
  phiên cuối; tooltip và trục ngày/giá trị. Không dùng chuỗi minh họa.

## Dữ liệu

Migration 0003 đã chạy hai lần trên nhánh Neon `market-dashboard-20261129`
trước production. Thu snapshot cho 1.563 mã: 1.411 mã có giá trong khoảng
thu, 912 mã có giá cùng phiên 27/11/2026 và listedShare phù hợp để vẽ.
152 mã không lấy được lịch sử trong lượt đầu; đã bổ sung xử lý phản hồi
No Content của SSI như lịch sử rỗng cho các lượt sau. 651 mã không đủ điều kiện
không được tô màu/định trọng số bằng dữ liệu giả.

Phát hiện SSI phân trang năm có phiên chồng lặp/thiếu. Đã chia truy vấn thành
các khoảng tối đa 90 ngày, hợp nhất/khử trùng theo ngày; kiểm tra lại biểu đồ
1 tháng HNX/UPCoM có 22 phiên 28/10–27/11/2026. Không lấp khoảng trống bằng
nội suy. Vốn hóa là ước tính theo cổ phiếu niêm yết hiện tại; basis giá chưa
xác minh điều chỉnh quyền, không coi hiệu suất này là total return.

## Kiểm chứng

- 31 test backend đạt: xếp hạng gợi ý, mã chỉ số/cache/query tách biệt,
  cửa sổ hiệu suất, trung vị/diện tích, loại mã thiếu cap/khác phiên, dataset
  cũ, khoảng lịch sử nhỏ liên tục, No Content và toàn bộ test hiện có.
- TypeScript và production build đạt, gồm lần build lại sau các chỉnh sửa cuối.
- Playwright kiểm tra gõ `v` → ArrowDown → Enter mở VCB, Escape đóng gợi ý;
  ô tìm trên trang khám phá chọn được VCB bằng chuột.
- Chọn HNX/UPCoM đổi tiêu đề, giá và chuỗi; đổi 1 tháng → 1 tuần đổi dữ liệu.
- Hover heatmap hiện số liệu; đổi kỳ, bấm ngành ngân hàng hiện 28 mã; chọn
  VCB mở hồ sơ. Đã xem ảnh chụp cả khu vực chỉ số và heatmap.
- 390px/1440px không tràn ngang toàn trang; heatmap cuộn trong vùng riêng
  trên mobile. Console nghiệm thu không có lỗi JavaScript.

Task `Linvest-Market` đã cài, trạng thái Ready, chạy hàng ngày 16:30; chưa
nghiệm thu một lần tự kích hoạt đúng giờ. Web local được mở để xem thử;
chưa kiểm tra deployment công khai.
