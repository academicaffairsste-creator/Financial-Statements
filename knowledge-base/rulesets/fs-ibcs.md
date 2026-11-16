# Chuẩn trực quan IBCS cho biểu đồ trong báo cáo (rút gọn từ `documents/IBCS - Standard.docx`)

Nguyên tắc gốc: **nội dung cùng bản chất → trình bày giống hệt nhau; khác bản chất → không trình bày giống nhau.** Mục tiêu: người đọc nhận ra mẫu hình nhanh, không bị "rác thị giác".

## Quy ước chung
- Chuỗi thời gian nằm **trục ngang, trái → phải** (quá khứ bên trái). Danh mục phi thời gian nằm trục dọc, sắp **giảm dần**.
- **Tắt trục Y**, lưới, bóng, 3D, gradient, viền khung. Dùng **nhãn giá trị trực tiếp**. Đường gốc 0 dày 1px.
- Thực tế (AC) = khối đặc đậm; Kế hoạch (PL) = viền rỗng; Dự báo (FC) = gạch chéo; Năm trước (PY) = xám nhạt. Cùng kịch bản → cùng kiểu tô ở mọi biểu đồ.
- **Xanh `#38A169` chỉ cho độ lệch thuận lợi, đỏ `#E53E3E` chỉ cho bất lợi** (đảo logic với chỉ số chi phí/rủi ro như hệ số nợ, DSO). Các màu còn lại: thang màu thương hiệu/xám, nhấn mạnh duy nhất đối tượng cần chú ý.
- Số: dấu trừ cho số âm; dấu + chỉ cho độ lệch; ghi **đơn vị ở phụ đề**, không lặp ở từng nhãn. Các biểu đồ cùng đơn vị đặt cạnh nhau dùng chung thang đo.

## Chọn loại biểu đồ
| Mục đích | Biểu đồ | Quy tắc |
|---|---|---|
| Giá trị theo thời gian (ít kỳ) | Cột đứng | Gap 20–50%, nhãn đỉnh cột, không trục Y |
| Xu hướng dài / tỷ lệ | Đường | Đoạn thẳng, **không làm mượt**, không marker; tên chuỗi gắn ở đầu mút; ≤ 3 đường |
| Cơ cấu theo thời gian | Cột xếp chồng 100% | ≤ 4 phân đoạn, gộp "Khác"; % ghi trong đoạn; thứ tự cố định |
| So sánh danh mục | Thanh ngang | Sắp giảm dần, nhãn tên căn trái |
| Dòng tiền ± | Cột nhóm | Không xếp chồng khi có giá trị âm |
| Cấu trúc một tổng thể đơn giản | Tròn/vành khuyên | ≤ 4 miếng, bắt đầu 12 giờ, giảm dần (hạn chế dùng) |

## Thẻ KPI & bảng
- 4–6 thẻ KPI mỗi trang tóm tắt; mỗi thẻ: tên + kỳ, **giá trị lớn**, độ lệch so với kỳ trước (xanh/đỏ theo "tốt/xấu").
- Bảng: chữ căn trái, **số căn phải**, chữ số thẳng hàng; không kẻ khung đầy đủ, không tô xen kẽ; dòng tổng in đậm có đường kẻ.

## Tiêu đề biểu đồ = thông điệp
Mỗi biểu đồ/trang có một câu thông điệp ("Hệ số thanh toán dưới 1,0 trong 2 kỳ liên tiếp"), không chỉ là nhãn mô tả ("Biểu đồ hệ số thanh toán").
