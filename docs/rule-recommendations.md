# Khuyến nghị theo quy tắc

Tab Khuyến nghị mặc định hiển thị phân tích cơ bản. Phần mở rộng kỹ thuật dùng bộ quy tắc `trend-ema29-50-v1`, hiện hỗ trợ các ngành có dữ liệu thay vì chỉ ngân hàng. Trang `/backtest` tổng hợp cùng bộ quy tắc trên toàn danh mục; xem [backtest toàn ngành](market-rule-backtests.md). Model ML vẫn là nghiên cứu riêng cho ngân hàng và không chặn hoạt động của quy tắc. Đây là nghiên cứu học thuật, không tự đặt lệnh và chưa chứng minh có lợi thế đầu tư.

## Quy tắc cố định

Tín hiệu mua chỉ xuất hiện khi các điều kiện sau đồng thời đạt và phiên trước chưa đạt:

1. Giá đóng cửa > EMA29.
2. EMA29 > EMA50.
3. MACD(12,26) > đường tín hiệu EMA9.
4. RSI14 Wilder trong [50,70].
5. Khối lượng > trung bình 20 phiên **trước**, không gồm phiên tín hiệu.
6. VN-Index > EMA50 của VN-Index.
7. GTGD trung bình 20 phiên >= 5 tỷ đồng (ước tính close × volume).

Warm-up 200 phiên, EMA khởi tạo bằng SMA. Không dùng xác suất hoặc điểm ML. “7/7 điều kiện” là số kiểm tra đạt, không phải xác suất thành công. Khi điều kiện đã đạt từ trước và vẫn còn đạt, hiển thị Chờ và giải thích không lặp tín hiệu mỗi ngày.

Người đang nắm giữ nhập ngày/giá mua. ATR14 của phiên **trước ngày mua** xác định mức dừng ban đầu `giá mua − 2 × ATR14`; không dùng ATR hiện tại để sửa lại mức dừng. Tín hiệu bán khi close <= EMA50, close <= mức dừng hoặc đủ 20 phiên kể cả phiên mua. Chỉ đánh giá tại phiên đóng cửa mới nhất, không tái hiện các lệnh bán người dùng có thể đã bỏ qua trước đó. Chưa đủ T+2 thì vẫn hiển thị căn cứ bán và cảnh báo chưa đủ thời gian thanh toán.

BCTC FY, ROE/ROA và trung vị nhóm cùng kỳ được trình bày làm bối cảnh, không tham gia tín hiệu/backtest vì chưa có kho ngày công bố/đính chính đủ chuẩn. Trung vị giữ điều kiện ít nhất 5 giá trị, loại chính mã đang xem như API so sánh ngành.

## Chạy và lưu trữ

```powershell
services/backend/.venv/Scripts/python.exe -m stock_platform.runtime.cli ml rules
# Hoặc một mã:
services/backend/.venv/Scripts/python.exe -m stock_platform.runtime.cli ml rules --ticker VCB
```

Chạy sau `ml sync` khi cần giá mới. Task `Linvest-ML` hiện có tự gọi refresh quy tắc trong `ml daily`, kể cả khi không có model active hoặc phiên không đổi. Không phải cài thêm task. Lỗi đồng bộ giữ kết quả cũ và API dừng tín hiệu mới. Cần đồng bộ thành công trước khi coi snapshot là mới.

Snapshot lưu trong `market_snapshots` với khóa `rules:TICKER`, dùng bảng hiện có, không cần migration mới. Hash gồm dữ liệu OHLCV, phiên bản quy tắc và chi phí; chạy lại dữ liệu không đổi bỏ qua tính toán. Snapshot nến dùng tái lập nằm ở `data/ml/rules/HASH/prices.parquet`, ngoài Git. Không gọi SSI hay backtest trong request web.

Hash còn bao gồm mã nguồn tính đặc trưng, logic quy tắc và engine. Thư mục snapshot giữ bản sao các file này cùng manifest chi phí để tái lập và tránh dùng nhầm cache sau khi sửa công thức.

API: `GET /api/v1/stocks/{ticker}/rules`. Tùy chọn `entry_date=YYYY-MM-DD&entry_price=52000` để đánh giá vị thế. Phải nhập đủ cặp, ngày mua có dữ liệu, không sau phiên cuối, giá hữu hạn dương theo VND; lỗi đầu vào trả 400/422. Mã chưa biết 404; thiếu lịch sử trả trạng thái dữ liệu chưa đủ, không còn chặn ngành ngoài ngân hàng. Thiếu/cũ dữ liệu không được biến thành tín hiệu mua/tiếp tục giữ. Mốc cũ >4 ngày lịch là kiểm tra sơ bộ, chưa thay thế lịch nghỉ lễ chính thức. Kết quả toàn ngành được ưu tiên khi có lượt đã công bố; tác vụ ML cũ không công bố lại lượt toàn ngành.

## Backtest

Dùng chung hàm điều kiện vào/ra với giao diện, không dùng phiên bản đối chứng ML chỉ giữ cố định 20 phiên. Tín hiệu được tính tại close, khớp ở open phiên sau. Dừng lỗ cũng là điều kiện theo close, không khẳng định bán được đúng mức dừng trong phiên.

Mỗi mã vốn 100 triệu đồng, một vị thế mỗi lúc, lô 100, thanh toán T+2, lệnh <=10% GTGD TB20 phiên trước. Mua chưa khớp chờ tối đa ba phiên; thoát chưa đủ thanh khoản có thể kéo dài thời gian giữ. Không dùng low/close cuối ngày để quyết định có thể khớp tại open. Một giao dịch chỉ hoàn tất khi bán hết vị thế; các phần khớp bán không tính thành nhiều giao dịch.

So sánh với mua–giữ chính mã sau chi phí và VN-Index chỉ số giá cùng khoảng; báo lợi suất, Sharpe, drawdown, số giao dịch và tỷ lệ thắng. Phí/thuế/trượt giá lấy cùng cấu hình ML hiện tại và ghi trên báo cáo. Vị thế còn mở cuối kỳ định giá theo close, chưa trừ chi phí thoát giả định.

Đây là mô phỏng trên lịch sử với ngưỡng cố định, không phải kiểm chứng ngoài mẫu độc lập. Giữ rõ giới hạn SSI chưa xác minh điều chỉnh cổ tức/chia tách, danh sách ngân hàng hiện tại và thiếu sổ lệnh. Không điều chỉnh ngưỡng sau khi nhìn kết quả để ép có tín hiệu.

## Kiểm tra

`python -m pytest services/backend/tests -q`, `npm run build`; kiểm tra điều kiện và biên RSI/thanh khoản, chuyển trạng thái mua, các lý do bán, purge tương lai của đặc trưng, khớp open sau tín hiệu close, đầu vào vị thế, dữ liệu cũ và API độc lập với ML. Kiểm tra trình duyệt trên VCB, vị thế đang giữ, bảng backtest, phần ML mở rộng và màn hình nhỏ.

Hiện triển khai local trên nhánh Neon thử nghiệm `dev-ml-recommendations`, chưa nghiệm thu production/Vercel Preview. Nhánh có TTL đến 07/12/2026; xem tài liệu ML trước khi chuyển sang môi trường dùng lâu dài.

## Kết quả kiểm tra 30/11/2026

- Đồng bộ thành công nến đóng cửa đến 30/11 cho 28 ngân hàng và VNINDEX. Quy tắc có kết quả cho 27 ngân hàng; PCB chưa đủ 200 phiên. Tác vụ `ml daily` đã cập nhật quy tắc mà không cần kích hoạt model ML, hoàn tất 71,85 giây gồm thu giá và backtest.
- VCB phiên 30/11: close 49.700 VND, đạt 1/7 điều kiện, trạng thái Chờ. Nhập mua 23/11 giá 52.000 VND cho tín hiệu bán có lý do; không hiển thị như lệnh khớp thực tế.
- Backtest VCB 21/09/2021–30/11/2026: quy tắc +1,3%, 23 giao dịch hoàn tất, tỷ lệ thắng 39,1%, drawdown −24,8%; mua–giữ +16,4%, VNINDEX +23,3%. Công bố nguyên kết quả, không tối ưu ngưỡng sau khi xem.
- Build production frontend đạt. 61 kiểm thử backend đạt (số tại thời điểm viết mục này; kết quả hiện tại xem [bằng chứng kiểm thử](test-evidence.md)), gồm 8 kiểm thử quy tắc mới; Ruff module thay đổi và diff whitespace đạt. Ba cảnh báo Alembic legacy đã có từ trước.
- Playwright đã mở bảng điều kiện, backtest thật và nhập vị thế bán; không lỗi JavaScript, không tràn ngang ở 390px. Các API kiểm tra thiếu/sai đầu vào, ngoài phạm vi, dữ liệu cũ và không có model ML đều đạt.
