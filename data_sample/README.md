# Dữ liệu mẫu

Mẫu nhỏ để đọc cấu trúc dữ liệu mà không cần khóa SSI hay database. Không chứa dữ liệu cá nhân, khóa API hay chuỗi kết nối. Xuất ngày 02/12/2026.

## `ssi_daily_prices_sample.csv`

60 phiên gần nhất (đến 01/12/2026) của VCB, ACB, FPT, HPG, MWG, lấy từ bảng `ml_daily_prices` sau khi đồng bộ qua SSI FastConnect REST v3 (`data/securitiesSummary`, phân trang theo cửa sổ 89 ngày).

| Cột | Ý nghĩa | Đơn vị |
|---|---|---|
| `ticker` | Mã chứng khoán | — |
| `date` | Ngày phiên (giờ Việt Nam) | YYYY-MM-DD |
| `open`, `high`, `low`, `close` | Giá mở, cao, thấp, đóng cửa; đã điều chỉnh cổ tức/chia tách (xem `docs/market-rule-backtests.md`) | VND/cổ phiếu |
| `volume` | Khối lượng khớp | cổ phiếu |
| `source` | Nguồn ghi khi thu thập | — |
| `fetched_at` | Thời điểm thu thập | ISO 8601, UTC+7 |

Chỉ nhận phiên đã đóng: trước 16:00 giờ Việt Nam, phiên của ngày hôm đó bị bỏ qua.

## `vn30_summary.csv`

Bảng tổng hợp 30 mã VN30 (kỳ xem xét 7/2026) đúng như endpoint công khai `GET /api/v1/universes/VN30/summary` của bản demo.

| Cột | Ý nghĩa |
|---|---|
| `rating` | Mã nhãn nội bộ; giao diện hiển thị nhãn mềm: MUA → “Định giá thấp rõ rệt”, KHẢ QUAN → “Thấp hơn ước tính”, NẮM GIỮ → “Gần mức hợp lý”, KÉM KHẢ QUAN → “Cao hơn ước tính”, BÁN → “Định giá cao”, THEO DÕI → “Chưa đủ cơ sở kết luận”. Không phải khuyến nghị mua/bán. |
| `price`, `target_base` | Giá tham chiếu và giá hợp lý kịch bản cơ sở (VND/cổ phiếu) |
| `upside` | Chênh lệch `target_base / price − 1` (tỷ lệ; 0,35 = 35%) |
| `confidence` | Độ tin cậy định giá: CAO / TRUNG BÌNH / THẤP |
| `volatility` | Độ lệch chuẩn lợi suất ngày × √250 (tỷ lệ/năm) |
| `max_drawdown` | Mức giảm sâu nhất từ đỉnh trong 1 năm (tỷ lệ, âm) |
| `return_1m`, `benchmark_1m` | Hiệu suất 1 tháng của mã và của VN-Index |
| `liquidity` | Giá trị khớp trung bình 20 phiên (VND) |
| `session`, `prices_as_of` | Phiên giá dùng cho định giá và cho chỉ số rủi ro |

Công cụ phân tích học thuật, không phải khuyến nghị đầu tư.
