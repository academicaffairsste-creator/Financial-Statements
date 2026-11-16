# Hướng dẫn đọc Cash Flow

## 1. CFO — hoạt động kinh doanh
- CFO dương liên tục là nền tảng. CFO âm trong khi lãi dương → lợi nhuận chưa thành tiền (xem phải thu, tồn kho tăng).
- `cash_conversion` (CFO/Lãi sau thuế) < 0,8 kéo dài và `accruals` dương cao → nghi ngờ chất lượng lợi nhuận.
- `cfo_to_rev`: mỗi đồng doanh thu tạo bao nhiêu tiền hoạt động.

## 2. CFI — hoạt động đầu tư
- CFI âm lớn = đang mở rộng (mua TSCĐ, đầu tư). Hợp lý nếu CFO đủ tài trợ; đáng lo nếu phải vay để đầu tư.
- CFI dương = thu hồi/thanh lý tài sản — hỏi: bán tài sản để trả nợ?

## 3. CFF — hoạt động tài chính
- CFF dương: huy động vay/vốn. CFF âm: trả nợ, cổ tức. Kết hợp với CFO: doanh nghiệp tự tài trợ hay phụ thuộc vốn ngoài?
- Cộng dồn (`cum_cfo`, `cum_cfi`, `cum_cff`) cho thấy "lịch sử cấp vốn": tổng tiền kinh doanh tạo ra so với tổng tiền đầu tư và tổng tiền huy động.

## 4. FCF
- `fcf` = CFO − |Capex ròng|; `fcf_rate` = FCF/CFO: bao nhiêu phần tiền hoạt động còn lại sau đầu tư duy trì.
- FCF âm kéo dài ở doanh nghiệp tăng trưởng có thể chấp nhận được nếu CFO đang cải thiện và đầu tư sinh lời — phải nêu điều kiện.

## 5. Đối chiếu
- Tiền cuối kỳ phải khớp Balance Sheet (code đã kiểm tra) — nêu kết quả.
- Điểm cần P&L xác nhận: lợi nhuận có thành tiền, chi phí lãi vay đã trả so với chi phí lãi vay ghi nhận.
