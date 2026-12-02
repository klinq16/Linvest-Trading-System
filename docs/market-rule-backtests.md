# Backtest quy tắc toàn ngành

Trang `/backtest` công bố lượt backtest hoàn tất cho danh mục cổ phiếu thuộc dataset đang hoạt động. Dùng quy tắc `trend-ema29-50-v1` đã có cho ngân hàng, mở rộng sang mọi ngành có trong danh mục; không huấn luyện hoặc gọi model ML, không dùng AI và không backtest ngược bộ khuyến nghị cơ bản/giá mục tiêu.

## Quy tắc và chi phí

Giữ nguyên EMA29/EMA50, MACD, RSI14 trong 50–70, khối lượng lớn hơn trung bình 20 phiên trước, VN-Index trên EMA50 và GTGD trung bình từ 5 tỷ VND. Chỉ phát sinh mua khi các điều kiện mới đồng thời đạt. Thoát theo close xuống EMA50, mức dừng ban đầu 2 ATR14 hoặc 20 phiên giữ. Tín hiệu cuối phiên, khớp mở cửa phiên sau; có phí, thuế bán, trượt giá, lô 100, T+2 và giới hạn thanh khoản. Các kiểm thử chống nhìn trước dữ liệu của engine ngân hàng được giữ nguyên.

Vốn độc lập 100 triệu VND/mã. Mã thanh khoản thấp không được mua nếu chưa đạt điều kiện, vốn chưa dùng giữ ở tiền mặt. Tổng hợp ngành/toàn danh mục cộng các đường vốn có cùng kỳ và vốn ban đầu bằng nhau, không tái cân bằng. Drawdown/CAGR/Sharpe tính lại từ NAV tổng hợp; tỷ lệ thắng có trọng số theo số giao dịch hoàn tất. Đây không phải một danh mục chọn top mã hoặc có vốn được tự chuyển giữa các cổ phiếu.

## Dữ liệu và độ phủ

Collector dùng Vietcap public gap-chart, cùng nguồn đã được dự án tham khảo sử dụng, lưu OHLCV VND/cổ phiếu và khối lượng cổ phiếu. Kiểm tra tên mã, chiều dài các mảng, OHLC hợp lệ, trùng phiên xung đột và SHA-256 file cache. Không dựng nến thiếu. Trước 16:00 giờ Việt Nam, loại toàn bộ nến của ngày hiện tại. Mặc định thu 1.200 phiên, chạy tối đa 4 kết nối và có backoff khi 429. Cache hợp lệ trong cùng ngày được tái sử dụng.

Mặc định so sánh 3 năm theo các phiên VN-Index thực có. Mã đưa vào tổng hợp phải có đủ 200 phiên làm nóng trước đầu kỳ, các chỉ báo cần thiết và giá đến đúng cuối kỳ. Mã thiếu giá, thiếu lịch sử, chỉ báo hoặc phiên cuối vẫn được công bố cùng lý do. Backtest riêng có thể dùng kỳ ngắn hơn nhưng bị loại khỏi tổng hợp cùng kỳ. Mọi bộ lọc mã chỉ lọc danh sách; biểu đồ tổng hợp phụ thuộc ngành đã chọn.

Phân ngành và danh mục theo dataset hiện tại, có thiên lệch sống sót; không có đầy đủ lịch sử hủy niêm yết/thay đổi ngành. Kết quả là mô phỏng ngưỡng cố định, chưa phải kiểm định ngoài mẫu và không bảo đảm lợi nhuận. Không tối ưu ngưỡng sau khi xem kết quả.

### Kiểm tra điều chỉnh cổ tức/chia tách (02/12/2026)

Giá chưa điều chỉnh để lại bước giảm vượt biên độ sàn vào ngày không hưởng quyền. Kiểm tra kỳ 30/11/2023–30/11/2026:

- **VN30, nguồn Vietcap gap-chart (nguồn của backtest) và SSI FastConnect:** không mã nào có bước giảm vượt biên độ sàn của sàn niêm yết tại thời điểm đó. MCH có −12,1% (03/04/2025) và −14,1% (08/04/2025) khi còn trên UPCoM (±15%); hai nguồn khớp nhau. Các đợt cổ tức cổ phiếu trong kỳ (ví dụ FPT 2024) không để lại bước giảm, tức giá đã điều chỉnh.
- **197 mã VN30 và nhóm cùng ngành, nguồn SSI:** không có bước giảm vượt biên độ trên HOSE/HNX. 39 mã UPCoM thanh khoản thấp có bước giảm quá 15%, chưa kết luận được vì giá tham chiếu UPCoM là bình quân, phiên đầu sau thời gian không giao dịch có biên độ ±40% và giữa hai phiên có thể có nhiều ngày không khớp lệnh. Hướng tiếp theo: đối chiếu lịch quyền và loại các bước giảm này khỏi chuỗi lợi suất.

Đối chiếu bối cảnh cùng kỳ: VN-Index +51,0% (theo vốn hóa); VN30 tỷ trọng bằng nhau +85,5%, trung vị +43% (VIC +1.002%, MCH +239%, VHM +193%). Mức tăng tập trung ở nhóm vốn hóa lớn, nên rổ 562 mã tỷ trọng bằng nhau (−2,4%, mua và giữ sau chi phí) không mâu thuẫn với VN-Index.

## Chạy tác vụ

Từ `services/backend`:

```powershell
.venv/Scripts/python.exe -m stock_platform.runtime.cli backtest sync --workers 4 --history 1200
.venv/Scripts/python.exe -m stock_platform.runtime.cli backtest build --years 3
# Hoặc thu dữ liệu rồi tính trong một lượt:
.venv/Scripts/python.exe -m stock_platform.runtime.cli backtest daily --workers 4 --history 1200 --years 3
```

`--force` tải lại cache; số năm hợp lệ 1–5, lịch sử 300–3.000 phiên. Kỳ dài cần đủ dữ liệu nguồn và warm-up trước đầu kỳ. Tác vụ chạy ngoài Vercel; trang web chỉ đọc kết quả đã lưu. Backtest chưa có lịch tự động; giá và định giá VN30 được làm mới hằng ngày bởi workflow `daily-data.yml` (xem `docs/vercel-demo.md`).

Giá và manifest nằm ở `data/backtests/prices` và `data/backtests/sync-manifest.json`. Mỗi lượt tính có hash từ dataset, danh mục, nội dung giá, mã nguồn, quy tắc, chi phí và kỳ so sánh. Lưu manifest, kết quả chi tiết và đường vốn đầy đủ tại `data/backtests/runs/RUN_ID`; không đưa raw data vào Git. Có thể chạy lại sau khi tác vụ bị ngắt để dùng phần cache hợp lệ.

Trên database, dùng bảng `market_snapshots` hiện có, không cần migration mới. Kết quả từng mã và từng ngành lưu dưới khóa theo run; chỉ cập nhật con trỏ `rules:market` sau khi mọi bản ghi hoàn tất. Web có thể ghim `run_id` để tránh trộn các lượt. Dataset thay đổi sẽ ẩn kết quả của dataset cũ. Không đẩy toàn bộ kho nến lên database demo: chỉ lưu thống kê, dữ liệu đánh giá vị thế và đường vốn tổng hợp cần cho web.

## API đọc

- `GET /api/v1/backtests/rules`: tổng quan, ngành, chi phí, độ phủ và NAV.
- `GET /api/v1/backtests/rules/sector?name=...&run_id=...`: kết quả/đường vốn của ngành.
- `GET /api/v1/backtests/rules/stocks?sector=...&q=FPT&scope=all&limit=50&offset=0&run_id=...`: danh sách phân trang; scope là all/eligible/excluded, limit tối đa 100.
- `GET /api/v1/backtests/rules/stocks/FPT?run_id=...`: backtest riêng và kỳ thực có; không trả `position_inputs` nội bộ.
- `GET /api/v1/stocks/FPT/rules`: không còn giới hạn ngân hàng; ưu tiên lượt toàn ngành đã công bố, kiểm tra độ mới và không biến dữ liệu cũ thành tín hiệu mua mới. BCTC chỉ làm bối cảnh, không tham gia backtest kỹ thuật.

## Kiểm tra

109 kiểm thử backend đạt (số tại thời điểm viết mục này; kết quả hiện tại xem [bằng chứng kiểm thử](test-evidence.md)), gồm tổng hợp NAV/tỷ lệ thắng, phân trang/lọc, mã ngoài ngân hàng, mã thiếu giá, giá tương lai/không hợp lệ, SHA cache, dataset isolation và công bố nguyên tử. Frontend typecheck và production build đạt.

Lượt thực tế `e18aab47c5eddbe3`, công bố 02/12/2026 trên database demo: 1.563 mã thuộc 12 nhóm (gồm Chưa phân loại), kỳ 30/11/2023–30/11/2026. Có 562 mã đủ cùng kỳ; 661 thiếu phiên cuối, 63 lịch sử ngắn, 130 nghi giá chưa điều chỉnh quyền (có phiên giảm vượt biên độ sàn), 112 thiếu chỉ báo và 35 không có giá. Không có lỗi tính toán. Kết quả tổng hợp: quy tắc −3,0%, mua và giữ cùng rổ −2,4%, VN-Index +51,0%; bộ quy tắc có 2.413 lượt giao dịch hoàn tất trong tập tổng hợp. Lượt này thay lượt `a7bb1b1715b7f358` (466 mã) vì giá nguồn được thu lại và có thêm bước loại mã nghi giá chưa điều chỉnh; mỗi mã nay lưu thêm chuỗi giá, đường vốn và nhật ký giao dịch cho trang chi tiết; không tối ưu ngưỡng sau khi xem kết quả. Sáu file nguồn của thuật toán được kiểm tra SHA và ghi trong `manifest.json` của run; giá nguồn nằm ở `data/backtests/prices` (không đưa lên git) kèm SHA từng file trong `sync-manifest.json`. Thu lại giá sẽ ghi đè các file này, nên một lượt đã công bố chỉ tái lập được nếu giữ lại bản giá cũ.

Đã kiểm tra API Vercel và Playwright: 50 mã/trang, chuyển trang không trùng, tìm FPT, mở backtest chi tiết, lọc Công nghệ Thông tin, hai đường vốn và giao diện 390px không tràn ngang sau khi biểu đồ resize. Dữ liệu/hiệu quả này chỉ mô tả lượt mô phỏng đã ghi, không bảo đảm ngoài mẫu.
