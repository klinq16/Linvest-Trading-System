# Thu toàn danh mục — 29/11/2026

## Kết quả

| Chỉ tiêu | Kết quả |
| --- | ---: |
| Mã trong active dataset / đã hoàn tất | 1.563 / 1.563 |
| Mã có bản ghi tin trong 30 ngày tại Neon | 987 |
| Mã chưa có bài phù hợp trong kho 30 ngày | 576 |
| Bản ghi tin theo mã đang lưu trong cửa sổ | 3.472 |
| Bản ghi khớp nguồn trong hai đoạn chạy | 3.470 |
| Mã lỗi nguồn / chưa xử lý | 0 / 0 |
| Cặp mã/URL trùng / lượt còn trạng thái running | 0 / 0 |

Đã đọc lại PostgreSQL sau khi thu để xác nhận đủ 1.563 bản ghi trạng thái
coverage và danh sách hoàn tất khớp chính xác active dataset. Số bài lưu có
thể cao hơn số khớp nguồn trong lượt này do giữ bài hợp lệ từ các lượt trước.
Một bài liên quan nhiều mã được tính theo từng mã, không phải bài báo độc lập.

## Tiến trình

Chạy `sync-news --all-stocks --workers 4`, cửa sổ 30 ngày. Phiên bị ngắt sau
1.184 mã, tiến trình không còn hoạt động và chưa tạo báo cáo tổng kết.
Đã đối chiếu log rồi chạy tiếp đúng 379 mã còn lại bằng `--tickers`; không
chạy lại cả danh mục. Phần chạy tiếp mất **255,468 giây (4 phút 15 giây)**,
kết thúc **18:23:03 ngày 29/11/2026**, giờ Việt Nam.

Không dùng lượt này như một phép đo liên tục toàn danh mục vì có khoảng gián
đoạn giữa hai đoạn. Báo cáo hợp nhất chứa kết quả của đủ 1.563 mã tại
`data/news-all-stocks-20261129.json`; hai log và báo cáo đoạn chạy tiếp nằm
trong `data/`, không commit nội dung dữ liệu nguồn.

## Vận hành

- Task `Linvest-News` đã bật lại sau khi hoàn tất; phạm vi định kỳ hiện vẫn
  là nhóm ngân hàng. Lượt toàn danh mục này là chạy theo yêu cầu một lần.
- Backend và web local được khởi động lại để xem dữ liệu trên cổng 8100/3000.
- Nguồn giữ độ phủ partial. Không có bài phù hợp không khẳng định doanh nghiệp
  không có sự kiện; truy cập đủ nguồn không có nghĩa đã lấy hết mọi tin.
