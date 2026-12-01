# Báo cáo nhận định chuyên sâu

Tab **Nhận định AI** đọc bản phân tích cơ bản đã lưu, tạo bộ bằng chứng có phiên bản và hiển thị báo cáo theo tám mục. Chỉ nút **Tạo nhận định chuyên sâu** mới gọi AI; đọc trang, tải lại và xuất PDF không gọi AI. Báo cáo tạo xong được lưu trong `research_commentaries`, gắn với ID bản phân tích. Bản phân tích, điểm, giá mục tiêu và xếp hạng không bị thay đổi.

## Dữ liệu và giới hạn

- Tối đa năm năm BCTC; vẫn giữ bảng cân đối kỳ trước khi tính ROE/ROA bình quân. Ngân hàng dùng NIM/LDR xấp xỉ và CIR; không áp dụng CFO/LNST hay nợ vay/VCSH như doanh nghiệp sản xuất.
- Chứng khoán và bảo hiểm chỉ dùng các chỉ tiêu thực sự có. Không tự suy ra dư nợ margin, danh mục tự doanh, dự phòng, bồi thường hoặc tỷ lệ an toàn vốn. Bất động sản không tự xác nhận pháp lý hay tiến độ dự án.
- So sánh bội số chỉ khi có ít nhất năm mã cùng nhóm đã lưu, cùng phiên giá và cùng kỳ lợi nhuận/vốn chủ sở hữu. Thiếu điều kiện thì công bố thiếu so sánh, không nới nhóm để có biểu đồ.
- Mọi biểu đồ được dựng bằng SVG từ dữ liệu trong bộ bằng chứng. Khoảng trống không được biến thành số không. Chỉ số và kịch bản định giá là các phép tính của hệ thống, không do AI tính.
- AI trả JSON với tám mục, các đoạn văn và tham chiếu bằng chứng. Placeholder được thay bằng dữ kiện đã kiểm tra; kỳ và nhãn gốc được viết nguyên văn chỉ khi có bằng chứng tương ứng. Kiểm tra loại bỏ số/nhãn chưa được hỗ trợ, tham chiếu sai, HTML/Markdown và nội dung không hoàn tất. Giới hạn độ dài 900–1.400 từ tính bằng khoảng trắng; có thể bỏ nguyên đoạn giải thích phụ hoặc câu giữa không có số liệu để đáp ứng độ dài, không cắt câu hay bỏ phần rủi ro/giới hạn bắt buộc.
- Kiểm tra bằng chứng không bảo đảm mọi diễn giải ngữ nghĩa đều chính xác. Người đọc có thể mở **Dữ kiện đối chiếu** cho từng đoạn và xem nguồn/kỳ của báo cáo.

## Cấu hình

Backend giữ key OpenAI hiện có và các biến sau:

```env
LLM_ENABLED=1
LLM_PROVIDER=openai
OPENAI_MODEL=gpt-6-luna
OPENAI_REASONING_EFFORT=none
RESEARCH_GENERATION_TOKEN=<chuoi-ngau-nhien-giu-kin>
RESEARCH_MAX_OUTPUT_TOKENS=6000
RESEARCH_TIMEOUT_SECONDS=90
RESEARCH_DAILY_LIMIT=20
```

Web chỉ cần `RESEARCH_GENERATION_TOKEN` giống backend và `NEXT_PUBLIC_API_BASE_URL` hiện có. Token không có tiền tố `NEXT_PUBLIC_`. Trên Vercel, đặt biến riêng ở cả hai project và redeploy; không upload file `.env`. Route tạo của web và FastAPI function được cấu hình tối đa 120 giây. Timeout tới OpenAI là 90 giây, không retry tự động.

## API và vận hành

- `GET /api/v1/stocks/{ticker}/research-commentary`: trả báo cáo đã lưu của phiên bản hiện tại hoặc bản quy tắc/dữ liệu biểu đồ với `not_generated`. Không sinh AI, không tiêu lượt.
- `POST /api/research-commentary` trên web nhận `{ticker, analysis_id}` và gọi backend bằng token server. Origin phải khớp ứng dụng. Không nhận prompt, URL, model hoặc dữ liệu tài chính từ trình duyệt.
- `POST /api/v1/stocks/{ticker}/research-commentary` trên backend nhận `{analysis_id}`, yêu cầu Bearer token riêng. Chỉ bản mới nhất trong dataset active còn đủ mới được tạo. ID đổi trả 409 để người dùng tải lại. Chưa cấu hình trả 503, hết lượt ngày trả 429.
- Khóa duy nhất gồm ID phân tích, hash bằng chứng, prompt và model. Việc claim lượt và ngân sách ngày nằm trong cùng transaction. Request trùng trả cùng kết quả; không giữ kết nối database trong lúc chờ OpenAI.
- Ngân sách tính theo ngày Việt Nam, áp dụng chung trên các instance serverless và cả tác vụ mẫu. Các lượt tạo thất bại vẫn tính một lần thử. Kết quả đã lưu không tiêu thêm lượt; không tự gọi lại bản bị lỗi/gián đoạn.
- Mỗi lần nâng phiên bản prompt/bằng chứng tạo artifact mới khi được yêu cầu, giữ artifact cũ để đối chiếu. Raw output chỉ lưu nội bộ cho kiểm toán, bị loại khỏi response công khai và bản chụp PDF.
- Tạo bằng CLI: `python -m stock_platform.runtime.cli recommendations narrate --ticker VCB --format detailed`. Lệnh chỉ đọc dữ liệu đã lưu; không cần khóa collector SSI/ML.
- Chủ ứng dụng có thể thêm `--revalidate-failed` để kiểm tra lại raw output đã lưu sau khi sửa bộ kiểm tra: không gọi AI, không tiêu thêm lượt, tạo artifact mới và giữ bản bị từ chối. Nếu cần gọi AI mới một cách chủ động, dùng `--retry-failed`: lượt này tạo artifact mới, tiêu ngân sách ngày và vẫn được khóa chống gọi trùng. Hai thao tác này không có endpoint công khai; bản thành công không bị tạo lại.

Migration `0007` thêm báo cáo có phiên bản và bộ đếm ngân sách ngày. Bản PDF mới có `version: 3`, chụp nội dung/biểu đồ của đúng báo cáo chuyên sâu hiện có; nếu chưa có thì chụp bản quy tắc. Không sinh AI trong luồng PDF. Snapshot và PDF cũ không tự thay đổi.

Khởi tạo mẫu cho VCB, FPT, HPG, VHM, SSI và BVH sau khi đồng bộ giá và xây dựng bản phân tích đủ mới. Không chạy tạo cho toàn bộ thị trường khi deploy. Khi muốn tạm ngừng sinh mới, đặt `LLM_ENABLED=0`; các bản đã lưu vẫn đọc được.
