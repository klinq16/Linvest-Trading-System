# Thiết kế bản đầu: Linvest — không gian nghiên cứu cổ phiếu

Thương hiệu: **Linvest**. Slogan: **KNOWLEDGE & LOGIC INVEST**. Logo chữ L, tiếp tục dùng Be Vietnam Pro và màu Signal #315be8. Desktop đặt ô tìm kiếm có nhãn ngay dưới logo bên trái, nền #f2f6ff và viền #a9bee9; tablet/mobile đưa cùng ô tìm kiếm sang đầu thanh nội dung, căn trái để đủ chiều rộng. Giữ phần còn lại gọn, ưu tiên khả năng đọc dữ liệu.

Giao diện lấy cảm hứng từ bàn làm việc phân tích: thanh điều hướng hẹp, khoảng trống đủ đọc, một vùng đồ thị lớn và dữ liệu có thể truy vết. Không dùng hero quảng cáo hay các thẻ KPI trang trí thay dữ liệu.

## Token

| Tên | Màu | Vai trò |
|---|---|---|
| Paper | #f3f6fa | Nền ứng dụng |
| Ink | #172b42 | Nội dung và điều hướng |
| Signal | #315be8 | Hành động và đường biểu đồ |
| Surface | #ffffff | Vùng dữ liệu |
| Positive | #087c65 | Tăng; luôn kèm dấu/nhãn |
| Negative | #c44253 | Giảm; luôn kèm dấu/nhãn |

Font Be Vietnam Pro đóng gói local, số tabular. Chữ chính 16px, nhãn 14px, metadata 12–13px. Hình học gọn: radius 10px cho panel, 6px cho control; không tạo một grid card giống nhau cho mọi nội dung.

```text
desktop: [logo / tìm mã] [trạng thái nguồn                     ]
                     [tiêu đề + bộ lọc                          ]
                     [đồ thị / bảng chính rộng    ][ngữ cảnh    ]
                     [bảng dữ liệu hoặc tài chính chi tiết      ]
mobile:  [thương hiệu / menu ngang] [tìm mã]
         [tiêu đề] [đồ thị] [ngữ cảnh] [bảng cuộn trong vùng]
```

Đã đối chiếu với brief: bỏ hero với con số lớn mang tính quảng cáo; landing ưu tiên nguồn thị trường, ngành và tra cứu. Khi chưa có SSI, vùng biểu đồ hiển thị trạng thái chưa kết nối và dữ liệu tài chính thực, không tạo đường VN-Index minh họa. Dashboard không đánh đồng dữ liệu năm với giá live.

Review sau triển khai theo web-design-guidelines: semantic, label, focus, keyboard, reduced motion, mobile overflow, định dạng Intl và trạng thái lỗi/thiếu dữ liệu. Giá trị AI chưa phát triển không được trình bày như nhận định thật.
