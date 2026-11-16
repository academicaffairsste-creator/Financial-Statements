# MEMORY.md — Bộ nhớ của FinLens

File này được nạp vào mọi chặng. Web app tự ghi thêm một dòng nhật ký mỗi khi một báo cáo (Chủ doanh nghiệp / Nhà đầu tư) tạo xong; bạn có thể sửa/xóa/ghi chú thêm.

## Ghi chú cố định
- Domain: phân tích **Financial Statement** (Balance Sheet, Cash Flow, P&L) → 2 báo cáo cho **Chủ doanh nghiệp** và **Nhà đầu tư** (PDF / PowerPoint).
- Công thức chuẩn lấy từ `data/Financial Statements 1.xlsx` (sheet Ratio, Dupont, FS, FSR): số dư bình quân = (kỳ này + kỳ trước)/2; 360 ngày/năm; EBIT = Lãi trước thuế + |Chi phí lãi vay|; FCF = CFO − |Tiền mua TSCĐ + Tiền thu thanh lý TSCĐ|. Chi tiết: `knowledge-base/rulesets/fs-formulas.md`.
- File mẫu 1–3 giống hệt nhau về số liệu (CK Tân Việt, 2007–2019, đơn vị triệu VNĐ). Sheet có số gốc: `BS`, `PnL`, `CF`; các sheet `Ratio`, `Dupont`, `FSR`, `FS`, `y_Statements` là bảng tính sẵn/ẩn — không chọn làm dữ liệu gốc.
- Lỗi dữ liệu có thật trong file mẫu: **Cash Flow 2018, dòng "Ảnh hưởng của chênh lệch tỷ giá" = 88.440** làm tiền đầu kỳ + lưu chuyển thuần ≠ tiền cuối kỳ (đúng phải bằng 0). Dùng để thử tính năng cảnh báo + sửa trực tiếp.
- Hai đối tượng báo cáo: Chủ doanh nghiệp = hành động điều hành; Nhà đầu tư = chất lượng, rủi ro, định giá — **không khuyến nghị mua/bán**.
- Màu thương hiệu (Image/color-1.jpg): Champagne Beige `#F2E5C6`, Sand Gold `#F2D9A0`, Burgundy `#75162D`, Dark Maroon `#560B18`, Deep Wine `#3B010B`. Giao diện tối: tín hiệu đỏ; sáng: ánh vàng nhạt.
- Chế độ thử không tốn token: `BIE_MOCK=1 npm start`.

## Nhật ký các lần chạy
