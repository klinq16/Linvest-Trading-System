# Khuyến nghị ML thử nghiệm

Tab Khuyến nghị hiện mặc định dùng [bộ quy tắc độc lập](rule-recommendations.md). Nghiên cứu ML trong tài liệu này được giữ ở phần mở rộng trên cùng tab; tiêu chí ML không chặn khuyến nghị theo quy tắc.

## Phạm vi và cách đọc

Model chung cho ngân hàng trong dataset đang hoạt động. Mỗi mẫu là một mã tại một phiên; mục tiêu là lợi nhuận sau chi phí của giao dịch mua mở cửa phiên sau, bán mở cửa sau 20 phiên nắm giữ có dương hay không. Model không đặt lệnh thực tế. BCTC và tin tức chưa tham gia model do chưa có lịch sử công bố đủ chuẩn. Danh sách ngân hàng hiện tại có thiên lệch sống sót.

Cơ sở điều chỉnh giá SSI vẫn `unverified`. Kết quả luôn ghi rõ thử nghiệm học thuật. Chưa coi backtest là bằng chứng hiệu quả đầu tư, kể cả khi model vượt benchmark trong một giai đoạn.

## Cài và chạy từ thư mục project

```powershell
services/backend/.venv/Scripts/python.exe -m pip install -e 'services/backend[ml]'
services/backend/.venv/Scripts/python.exe -m alembic -c services/backend/alembic.ini upgrade head
services/backend/.venv/Scripts/python.exe -m stock_platform.runtime.cli ml sync --full
services/backend/.venv/Scripts/python.exe -m stock_platform.runtime.cli ml train
services/backend/.venv/Scripts/python.exe -m stock_platform.runtime.cli ml evaluate VERSION
services/backend/.venv/Scripts/python.exe -m stock_platform.runtime.cli ml promote VERSION
services/backend/.venv/Scripts/python.exe -m stock_platform.runtime.cli ml predict
```

`sync --full` yêu cầu 2.192 ngày lịch, cập nhật thường lấy 30 ngày chồng lấn hoặc dài hơn để bù khoảng tắt máy. Có `--limit N` để thử thu một phần; không coi kết quả giới hạn là toàn bộ độ phủ. Khóa duy nhất theo mã/phiên, ghi lại giá trị cũ khi SSI sửa OHLCV. Mỗi lượt có nhật ký và giờ Việt Nam; chỉ ghi tên exception khi lỗi, không ghi payload/token/chuỗi kết nối.

Mã đủ lịch sử cần có dữ liệu đến phiên VN-Index gần nhất, bắt đầu ít nhất 4 năm trước và tối thiểu 850 phiên. Phải có ít nhất 10 ngân hàng; vẫn có thể bị từ chối nếu chưa đủ cửa sổ huấn luyện/kiểm định hoặc thiếu hai lớp nhãn.

Model artifact, snapshot nến bất biến, dự đoán holdout và báo cáo nằm trong `data/ml/models/VERSION`, ngoài Git. Registry và kết quả phục vụ nằm trong Neon; sao lưu thư mục artifact ở máy chạy model để tiếp tục dự đoán hoặc quay lại phiên bản cũ. Không nhận file pickle/model từ người dùng. Artifact được kiểm tra đường dẫn và checksum trước khi tải.

## Huấn luyện và kiểm chứng

- Đặc trưng: các tỷ lệ EMA29/50, RSI14 Wilder, MACD chuẩn hóa theo giá, lợi suất 5/10/20/60 phiên, ATR/giá, biến động, drawdown, thanh khoản và VN-Index. Warm-up 200 phiên. Không điền giá cho ngày thiếu, không dùng mã làm đặc trưng.
- Logistic Regression C=1 và CatBoost 250 vòng/depth=4/lr=0,04, seed 20261130. Trong cửa sổ 24 tháng, 3 tháng cuối dành cho sigmoid calibration; tách theo ngày và purge theo ngày nhãn kết thúc.
- Giữ riêng 12 tháng cuối có nhãn hoàn tất; phần trước đó dùng walk-forward 24 tháng train / 6 tháng validation, bước 6 tháng. Tất cả mã cùng ngày ở cùng phần. Chuẩn hóa/imputation chỉ fit trên phần train.
- Chọn model bằng Brier validation; hòa chọn logistic. Thử ngưỡng 0,55/0,60/0,65, chọn Sharpe validation cao nhất khi có ít nhất 30 lượt thoát. Không chọn lại bằng holdout.
- Chỉ cho promote khi có ngưỡng đủ giao dịch, Brier validation tốt hơn baseline và sai lệch calibration trung bình <= 0,10. Đây là điều kiện phục vụ thử nghiệm, không phải chứng nhận lợi thế đầu tư. Holdout và benchmark được công bố cả khi kết quả xấu.
- Artifact evaluation chỉ học development. Artifact serving được refit bằng cùng công thức trên toàn bộ nhãn đã hoàn tất sau khi báo cáo holdout; không dùng nó để viết lại kết quả holdout.
- Vốn 1 tỷ chia đều theo mã, mỗi mã một vị thế, không tái phân bổ giữa mã. Tín hiệu cuối ngày, mở cửa hôm sau, thoát sau 20 phiên thực nắm giữ, lô 100, tiền bán T+2, GTGD lệnh <=10% trung bình 20 phiên trước.
- Giả định phí 0,125% mỗi chiều, thuế bán 0,1%, trượt giá 0,1% mỗi chiều; so thêm chi phí ×2, mua–giữ, quy tắc xu hướng và VN-Index chỉ số giá. Không trộn kết quả cổ tức khi cơ sở giá chưa xác minh.
- Đối chứng quy tắc vào khi giá > EMA29 > EMA50, MACD trên tín hiệu, RSI trong 50–70, khối lượng cao hơn 20 phiên trước và VN-Index trên EMA50. Dùng cùng quy tắc thoát 20 phiên để so riêng cách chọn điểm vào với model; chưa phải bộ chiến lược có dừng lỗ ATR.
- Thiếu giá mở cửa/thanh khoản không khớp, lệnh chờ ba phiên rồi hủy. OHLC ngày chưa đủ mô phỏng sổ lệnh/trần sàn chính xác: engine không dùng close/low cuối ngày để quyết định bán tại mở cửa. Vị thế cuối kỳ chưa bán định giá theo close, giữ rõ số vị thế mở và chưa trừ chi phí thoát giả định.
- Số mẫu ngày chồng lấn không phải số quan sát độc lập. Feature influence dùng thay từng giá trị bằng trung vị train; không phải SHAP hay quan hệ nhân quả.

## Tác vụ và triển khai

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/install-ml-task.ps1
```

Task `Linvest-ML` chạy 17:00 giờ Việt Nam, StartWhenAvailable và không cho chạy chồng. `scripts/run-ml.ps1` gọi `ml daily`, log `data/logs/ml-YYYYMMDD.log`. PostgreSQL advisory lock dùng kết nối direct; migration dùng `DATABASE_URL_UNPOOLED`/`DIRECT_DATABASE_URL`, API dùng pooled. Task cần chạy bằng tài khoản Windows có quyền đọc env và artifact; phiên bản task mặc định là tài khoản hiện tại, không tự cấu hình lưu mật khẩu hay chạy khi đăng xuất.

`daily` sync, kiểm tra phiên mới, train ứng viên đầu tháng và dự đoán bằng model đang active. Không tự promote ứng viên. Ngày không có phiên mới không tạo dự đoán trùng. Lỗi đồng bộ không xóa dự đoán cũ; API đánh dấu kết quả cũ và dừng tín hiệu mới. Mốc hơn 4 ngày lịch chỉ là kiểm tra cũ sơ bộ, chưa phải bộ lịch nghỉ lễ đầy đủ.

Tỷ lệ chi phí có thể đổi bằng `ML_FEE_RATE`, `ML_SELL_TAX`, `ML_SLIPPAGE` (số thập phân, mẫu trong `services/backend/.env.example`). Đổi giả định cần huấn luyện phiên bản mới. Vị thế mô phỏng trên trang được tái tạo từ dự đoán thực sự đã lưu kể từ lúc kích hoạt phiên bản, không tạo tín hiệu lịch sử giả bằng model vừa huấn luyện.

Frontend Vercel đọc FastAPI riêng qua API origin đã có; FastAPI không import sklearn/CatBoost hoặc tải artifact. Chỉ máy chạy collector/train cần extra `[ml]`. Laptop tắt thì web tiếp tục đọc kết quả lưu Neon. Để chạy không phụ thuộc laptop, dùng cùng CLI/env/artifact trên host chạy job định kỳ.

API đọc: `/api/v1/stocks/{ticker}/recommendation`, `/api/v1/models/{version}/evaluation`. Tab Khuyến nghị ghi nguồn thời gian, phiên bản, trạng thái và báo cáo. Mã ngoài ngân hàng có trạng thái unsupported; mã không tồn tại 404; chưa có model trả trạng thái dữ liệu chưa đủ. API không công bố đường dẫn artifact.

## Kiểm thử

```powershell
services/backend/.venv/Scripts/python.exe -m pytest services/backend/tests -q
npm run build
```

Bao gồm tính đặc trưng/nhãn, chống leakage theo ngày, warm-up/gap, phí/T+2, không dùng low tương lai để khớp open, độ phủ, dữ liệu sửa/thu lại, trạng thái API, bảo vệ đường dẫn model và migration upgrade/downgrade. Kết quả dữ liệu thật và phạm vi nghiệm thu ghi riêng khi chạy.

## Kết quả local ngày 30/11/2026

- Migration 0004 chạy trên nhánh Neon `dev-ml-recommendations`; `neon diff` xác nhận chỉ bổ sung các bảng/index ML, không thay schema BCTC/tin tức. Production chưa áp dụng migration hoặc deploy. Nhánh dev có TTL đến 07/12/2026 theo policy hiện tại; muốn dùng dài hạn phải chuyển migration và tác vụ sang nhánh bền vững trước mốc này. `.neon` và env local hiện trỏ nhánh thử nghiệm; các tiến trình mới trong workspace sẽ đọc nhánh đó.
- Lưu 41.450 nến cho 28 ngân hàng và VNINDEX; khoảng 30/11/2020–27/11/2026. PCB chỉ có 74 phiên, chưa đủ điều kiện; 27 ngân hàng đạt độ phủ. Bốn lỗi SSI tạm thời trong lượt đầu đã thu lại thành công; không tạo nến trùng.
- Lượt tải đầu 396,16 giây, chạy bù/cập nhật phục hồi 83,93 giây. Lượt daily khi kho đã đủ hoàn tất 30,49 giây. Dữ liệu trong ngày 30/11 chưa dùng vì thời điểm kiểm tra trước 16:00.
- Phiên bản đầy đủ cuối `ml-20261130-155545-4b7892`, huấn luyện/evaluate 20,54 giây; Logistic Regression được chọn bằng validation, ngưỡng 0,65. Snapshot, mã nguồn và các báo cáo cũ được giữ riêng, không ghi đè.
- Validation: Brier Logistic 0,249366, CatBoost 0,251023, baseline 0,248073. Không model nào tốt hơn baseline theo tiêu chí đã chốt. Vì vậy **không kích hoạt khuyến nghị**, không chuyển sang phiên bản trước chỉ vì kết quả thuận lợi hơn. `ml predict` trả `no_active_model`, không tạo tín hiệu giả.
- Holdout 29/10/2025–28/10/2026: 6.541 mẫu, Brier 0,259317 so baseline 0,250985, AUC 0,56009. Backtest model +3,79%, Sharpe 0,75, drawdown −3,57%, 60 giao dịch hoàn tất; VNINDEX +4,79%; chi phí ×2 còn +2,45%. Kết quả chưa chứng minh hiệu quả dự đoán hoặc lợi thế đầu tư.
- Production build đạt. 53 kiểm thử backend đạt (số tại thời điểm viết mục này; kết quả hiện tại xem [bằng chứng kiểm thử](test-evidence.md)), kiểm tra Ruff các module mới và compileall đạt. Có ba cảnh báo cấu hình Alembic legacy `path_separator`, không phải lỗi migration.
- Playwright kiểm tra VCB, mở báo cáo thật, trạng thái chưa kích hoạt và FPT ngoài phạm vi. Viewport 1440px và 390px, không lỗi JavaScript/tràn ngang. API được xác nhận không import sklearn/CatBoost, không phục vụ artifact từ request.
- Đã đăng ký task Windows `Linvest-ML` lúc 17:00; khởi chạy bằng Task Scheduler thành công, `LastTaskResult=0`. Lượt chạy lại 31,59 giây, trạng thái `no_new_session`, không tạo dự đoán trùng. Task dùng env workspace hiện tại, nên đang là tác vụ thử nghiệm trên nhánh dev. Không gọi đây là nghiệm thu production/Vercel Preview.
