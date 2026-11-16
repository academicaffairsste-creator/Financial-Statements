# Evaluator — Chặng 2 · Balance Sheet

Một lượt model ĐỘC LẬP (chỉ đọc) chấm `result.md`. `[C]` = critical (trượt → FAIL, chạy lại tối đa 2 lần); không có `[C]` = minor.

<!-- AC-BEGIN -->
- AC1 [C] Đủ các mục theo `assets/result-template.md` (chất lượng dữ liệu, cơ cấu, thanh khoản, đòn bẩy, chất lượng tài sản, phát hiện chính).
- AC2 [C] Mọi con số trong kết quả khớp "SỐ LIỆU DO CODE TÍNH" (pre.log); không có số nào không truy được về mã M# hoặc bảng chỉ tiêu gốc.
- AC3 [C] Mỗi phát hiện chính trích ít nhất một mã M# CÓ THẬT thuộc chặng này (nhóm Thanh khoản / Đòn bẩy / Cơ cấu & chất lượng), nội dung khớp ý nghĩa của mã.
- AC4 [C] Lỗi/cảnh báo dữ liệu còn lại (nếu có) được nêu ở mục 1 và các kết luận bị ảnh hưởng gắn nhãn [Dữ liệu chưa chắc chắn]; không im lặng bỏ qua.
- AC5 [C] Không bịa chỉ số "chưa tính được"; không nhận tương quan là nhân quả; không khuyến nghị mua/bán.
- AC6 Mỗi nhận định theo mẫu Con số → Ý nghĩa → Hệ quả; có so sánh theo thời gian trước khi so ngưỡng.
- AC7 Có mục "Cần đối chiếu ở Cash Flow / P&L" và liên hệ Q# ở hồ sơ công ty nếu có.
<!-- AC-END -->
