# Đối chiếu báo cáo mẫu và bản triển khai

Ngày: 29/11/2026. Mẫu tham khảo: `../../sample_report.pdf`, 7 trang ảnh; đã đọc đủ 7 trang. Chỉ tham khảo cấu trúc tính năng, không nhập số liệu hay khuyến nghị trong mẫu vào sản phẩm.

| Nội dung trong mẫu | Bản dùng thử đã bổ sung | Nguồn / giới hạn |
| --- | --- | --- |
| Trang 1: hồ sơ, giá, luận điểm, điểm tổng hợp, biểu đồ tương quan | Trang báo cáo riêng, giá đóng cửa, ROE/ROA, P/E/P/B tham khảo, điểm đọc từ dữ liệu, biểu đồ cổ phiếu và VN-Index | BCTC arminer + SSI; chưa chấm điểm tổng hợp hoặc sinh khuyến nghị |
| Trang 2: vĩ mô Việt Nam | Ghi rõ chưa có nguồn tích hợp trong giới hạn báo cáo | Không sao chép số CPI/GDP/lãi suất từ mẫu |
| Trang 3: quốc tế/FRED, ngành, scatter P/B–ROE | Thống kê cùng ngành, trung bình/trung vị, bảng doanh nghiệp đối chiếu cùng kỳ | Ít nhất 5 mẫu hợp lệ, loại chính mã đang xem; chưa có FRED hoặc định giá lịch sử toàn ngành |
| Trang 4: KQKD, CĐKT, tỷ số nhiều năm | Chọn 3–6 năm, các chỉ tiêu tổng hợp, trích yếu ba báo cáo và tỷ số có công thức | Ưu tiên chỉ tiêu đã ánh xạ, không tự bù năm thiếu; báo cáo đầy đủ trong Excel/trang BCTC |
| Trang 5: định giá đa phương pháp và ba kịch bản | Nhập ba mức P/E hoặc P/B; kiểm tra thứ tự, tính từng phương pháp và bình quân trọng số bằng nhau | EPS năm báo cáo; BVPS lấy vốn cuối FY / CP niêm yết hiện tại, có ghi khác thời điểm; không coi là giá mục tiêu đã kiểm chứng |
| Trang 5: kỹ thuật | SMA20/50/200, RSI14 Wilder, MACD12/26/9, ATR14, Bollinger20 ±2σ, khối lượng so với trung bình 20 phiên | Chỉ nến ngày; thiếu lịch sử thì hiện thiếu, basis điều chỉnh SSI chưa xác minh; chưa có Ichimoku hoặc backtest |
| Trang 5: tin tức, sentiment | Tin được lưu trong 30 ngày, tối đa 10 bài, nguồn và ngày, trạng thái độ phủ | CafeF/VnExpress RSS qua kho tin hiện có; chưa chấm sentiment; không có bài không có nghĩa không có tin |
| Trang 6: ánh xạ và kiểm tra PASS/WARN/SKIP | Mã gốc, giá trị gốc, định nghĩa tỷ số, kiểm tra cân đối tài sản–nợ–vốn từng năm, độ mới giá, số kỳ, benchmark, độ phủ tin | Không sửa số nguồn để làm kiểm tra PASS; chưa có publication vintage thì SKIP |
| Trang 7: nhật ký nguồn | Nguồn, as-of, thời điểm thu thập, dataset, giới hạn | Không đánh đồng ngày nhập với ngày công bố BCTC |
| Tải PDF | Tải PDF trực tiếp hoặc In/Lưu PDF bằng trình duyệt; trang A4 và số trang | Bản chụp cố định, link 24 giờ, không gọi lại SSI khi tải PDF |

## Dùng thử

1. Mở `/stock/VCB`, chọn **Báo cáo PDF**, hoặc vào `/report/VCB`.
2. Chọn số kỳ. Có thể để trống định giá; nếu nhập một phương pháp phải điền đủ ba mức tăng dần.
3. Chọn **Tạo báo cáo**. Báo cáo giữ nguyên số liệu tại lúc tạo và có URL riêng.
4. **Tải PDF** dùng dịch vụ Chromium riêng; **In / Lưu PDF** dùng hộp thoại in của trình duyệt.

Đã thử VCB với 5 năm FY2021–2025, 271 phiên SSI, 262 ngày chung với VN-Index và nhóm so sánh 27 ngân hàng. Bội số P/B trong bản demo chỉ là đầu vào thử chức năng.

## Tổ chức mã

- `apps/web/src/features/reports`: trang tùy chỉnh, tài liệu, biểu đồ SVG và CSS in; route mỏng ở `app/report/[ticker]`.
- `apps/web/src/features/technicals`: chỉ báo dùng chung cho báo cáo và tab Kỹ thuật.
- `services/backend/src/stock_platform/modules/reports`: dựng dữ liệu, kịch bản và lưu/đọc bản chụp; Excel giữ module riêng.
- `services/backend/src/stock_platform/modules/technicals`: công thức độc lập, kiểm thử không gọi API.
- `services/backend/src/stock_platform/api/reports.py`: API tạo/đọc báo cáo, kỹ thuật, xuất PDF.
- `apps/pdf-renderer`: dịch vụ Node/Chromium riêng, không mang browser vào process FastAPI hoặc bundle Next.js.
- `data/reports`: bản chụp/PDF, Git bỏ qua; dọn file quá 24 giờ khi tạo báo cáo tiếp theo, tối đa 1.000 file mỗi lượt.

## Chưa triển khai từ mẫu

Vĩ mô nội địa/quốc tế tự động, valuation Gordon/DCF, dữ liệu P/B toàn ngành để scatter, Ichimoku, backtest, điểm 7 chiều, sentiment và nhận định mua/bán bằng LLM. Không dùng nội dung cố định để giả lập các phần này.

## Kiểm tra

- Backend: 20 tests pass (số tại thời điểm viết mục này; kết quả hiện tại xem [bằng chứng kiểm thử](test-evidence.md)), Ruff F pass; có kiểm tra RSI theo chuỗi giá tham chiếu, warmup, EMA/ATR/Bollinger, ngày chung benchmark, giả định định giá, lỗi SSI, zero/null, bản chụp và thời hạn.
- Renderer: kiểm tra URL chỉ cho phép đúng report snapshot tại origin cấu hình; Node syntax check pass.
- Web: production build pass; Playwright kiểm tra trang ở desktop và chiều rộng 390px, không tràn ngang toàn trang. Bảng tài chính cuộn riêng trên mobile.
- Xuất PDF thật, đọc lại bằng PyMuPDF, kiểm tra A4, văn bản tiếng Việt, số trang, nội dung và xem ảnh trang mẫu. Docker chưa chạy được trên máy hiện tại.
