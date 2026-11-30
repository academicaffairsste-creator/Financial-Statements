# Evaluator — Nhánh đọc · P&L

Một lượt model ĐỘC LẬP (chỉ đọc) chấm `result.md`. `[C]` = critical (trượt → FAIL, chạy lại tối đa 2 lần); không có `[C]` = minor.

<!-- AC-BEGIN -->
- AC1 [C] Đủ các mục theo `assets/result-template.md` (dữ liệu, tăng trưởng, biên, lãi vay & thuế, DuPont, điểm cần đối chiếu, phát hiện chính).
- AC2 [C] Mọi con số khớp "SỐ LIỆU DO CODE TÍNH" (pre.log); không có số nào không truy được về mã M# hoặc bảng chỉ tiêu gốc.
- AC3 [C] Mỗi phát hiện chính trích ít nhất một mã M# CÓ THẬT (Khả năng sinh lời / Hiệu quả / Tăng trưởng / DuPont), nội dung khớp ý nghĩa của mã.
- AC4 [C] Phần DuPont chỉ ra ROE đến từ biên, vòng quay hay đòn bẩy bằng số cụ thể; nêu việc DuPont 3 bước và 5 bước có khớp hay không.
- AC5 [C] Có mục "Điểm cần đối chiếu ở Balance Sheet / Cash Flow" cụ thể; không đoán số của báo cáo khác.
- AC6 [C] Không bịa chỉ số "chưa tính được" (vd. P/E khi không có giá); không nhận tương quan là nhân quả; không khuyến nghị mua/bán.
<!-- AC-END -->
