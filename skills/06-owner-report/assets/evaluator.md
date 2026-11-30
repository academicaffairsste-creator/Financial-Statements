# Evaluator — Chặng 5 · Báo cáo Chủ doanh nghiệp

Một lượt model ĐỘC LẬP (chỉ đọc) chấm `report.json` + `result.md`. `[C]` = critical (trượt → FAIL, chạy lại tối đa 2 lần); không có `[C]` = minor.

<!-- AC-BEGIN -->
- AC1 [C] `report.json` hợp lệ và đủ trường: headline, 4–6 kpis (mã M# có thật), 3–6 sections, actions, risks, assumptions.
- AC2 [C] Mọi con số trong văn bản viết bằng token {M#}/{bs.*}/{pnl.*}/{cf.*}; không có con số tài chính gõ tay.
- AC3 [C] Nội dung bám đúng người đọc là Chủ doanh nghiệp: hành động điều hành cụ thể (thanh khoản, dòng tiền, vốn lưu động, chi phí), mỗi hành động có lý do bằng số và mức ưu tiên; không dùng ngôn ngữ định giá/khuyến nghị đầu tư.
- AC4 [C] Phát hiện trong báo cáo khớp kết luận của chặng Analysis và 3 nhánh đọc (không mâu thuẫn); rủi ro lớn đã nêu ở các chặng trước không bị bỏ sót.
- AC5 [C] Trả lời được điều chủ doanh nghiệp muốn biết (ở hồ sơ công ty) hoặc nêu rõ vì sao chưa trả lời được.
- AC6 Mỗi section có `message` là câu thông điệp (không phải nhãn mô tả), biểu đồ chọn đúng với nội dung, ≤ 4 gạch đầu dòng.
- AC7 Giả định/giới hạn dữ liệu (lỗi còn lại, thiếu kỳ, người dùng sửa tay) được nêu trong `assumptions`.
<!-- AC-END -->
