# Đo bộ thu tin song song trên 100 mã

Đã chạy tiếp [toàn bộ 1.563 mã](news-all-stocks-20261129.md); lượt đó có gián
đoạn nên không thay thế phép đo đối chứng liên tục 100 mã bên dưới.

## Kết quả ngày 29/11/2026

| Chỉ tiêu | 1 luồng | 4 luồng |
| --- | ---: | ---: |
| Thời gian thực | 292,574 giây (4 phút 53 giây) | 75,993 giây (1 phút 16 giây) |
| Tốc độ | 20,508 mã/phút | 78,955 mã/phút |
| Mã hoàn tất / mã lỗi nguồn | 100 / 0 | 100 / 0 |
| Bản ghi khớp theo mã | 270 | 270 |
| Mã không có bài phù hợp | 38 | 38 |
| Thêm mới / cập nhật | 0 / 270 | 0 / 270 |

4 luồng nhanh hơn **3,85 lần**, giảm khoảng **74% thời gian** so với 1 luồng.
Cả hai cấu hình đều dùng RSS chung; đây là mức tăng tốc đo riêng khi tăng số
worker, không phải so với bộ thu cũ tải lại RSS cho từng mã. Dữ liệu đã có từ
lượt kiểm tra nên hai lượt này đo đường cập nhật, không phải tải vào database
trống. Phạm vi là 100 mã đa ngành trong active dataset, không phải VN100.

Lượt tuần tự: 17:52:30–17:57:23; lượt song song: 17:57:24–17:58:40 ngày
29/11/2026, giờ Việt Nam. Danh sách mã, thời gian và kết quả từng mã được lưu
trong [news-benchmark-100.json](news-benchmark-100.json).

## Cách triển khai

- ThreadPoolExecutor giới hạn 1–8 mã đồng thời, mặc định 4. Mỗi worker có HTTP
  client và SQLAlchemy session riêng, không chia sẻ session giữa các thread.
- RSS CafeF/VnExpress tải một lần cho cả đợt; các worker chỉ đọc bản chụp chung.
  Một đợt 100 mã giảm từ 200 lượt đọc RSS xuống 2 lượt.
- Giữ khóa toàn batch để không chồng lịch. Log tiến độ từng mã và heartbeat
  sau 30 giây nếu chưa có mã hoàn tất; lỗi một mã không dừng các mã còn lại.
- CLI thêm `--all-stocks`, `--limit`, `--workers`, `--benchmark-file`.
  `--limit` chọn cùng nhóm khi chạy lại, chưa phải cơ chế tiếp tục nhóm sau.

## Phương pháp

Chạy từ `project/`, Python của backend, ghi dữ liệu thật vào Neon hiện có:

```powershell
services/backend/.venv/Scripts/python.exe -u -m stock_platform.runtime.cli sync-news --all-stocks --limit 100 --workers 1 --benchmark-file data/news-benchmark-100-sequential.json
services/backend/.venv/Scripts/python.exe -u -m stock_platform.runtime.cli sync-news --all-stocks --limit 100 --workers 4 --benchmark-file data/news-benchmark-100-parallel.json
```

Hai lượt dùng cùng dataset và 100 mã chọn luân phiên theo ngành, seed
20261129; không phải rổ VN100. Cùng cửa sổ 30 ngày, cùng nguồn và cùng cơ chế
ghi/upsert. Lượt đối chứng chạy trước, lượt song song chạy sau. Lịch tự động
được tạm tắt khi đo để tránh tranh khóa, sau đó bật lại.

Đồng hồ `perf_counter` tính từ đầu batch, gồm đọc danh mục, lấy khóa, tải RSS,
đọc bài và ghi Neon. Tổng thời gian của từng worker không được coi là thời
gian thực của lượt tuần tự; so sánh dựa trên hai lượt chạy thật.

## Kiểm chứng và giới hạn

- 26 kiểm thử backend đạt (số tại thời điểm viết mục này; kết quả hiện tại xem [bằng chứng kiểm thử](test-evidence.md)); có test giới hạn số thread, các worker thực sự
  chồng thời gian, RSS dùng chung, mã lỗi không chặn mã khác, mẫu tái lập và
  báo cáo đo không chứa nội dung exception nhạy cảm.
- Khi đo ban đầu phát hiện FIT nhận nhầm tham số `fit=crop` trong URL ảnh RSS.
  Đã sửa nhận diện chỉ dùng văn bản hiển thị, thêm regression test, sao lưu và
  xóa 60 bản ghi sai vừa tạo (59 FIT và 1 HOM từ URL bài). Lượt đo ban đầu được giữ riêng trong `data/`,
  không dùng làm kết quả cuối cùng. Hai lệnh trên chạy sau bản sửa.
- Hiệu năng phụ thuộc mạng, nguồn, số bài trên từng mã và trạng thái cache của
  nguồn. Mẫu có mã không có bài; không ngoại suy trực tiếp cho toàn danh mục
  hoặc nhóm 100 mã có nhiều tin nhất. Một phép đo mỗi cấu hình chưa đủ để xác
  định mức tăng tốc ổn định qua nhiều ngày.
- Giữ độ phủ partial: nguồn truy cập thành công không đồng nghĩa tìm đủ mọi tin.
