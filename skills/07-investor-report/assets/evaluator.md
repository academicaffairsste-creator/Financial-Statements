# Evaluator — Chặng 6 · Báo cáo Nhà đầu tư

Một lượt model ĐỘC LẬP (chỉ đọc) chấm `report.json` + `result.md`. `[C]` = critical (trượt → FAIL, chạy lại tối đa 2 lần); không có `[C]` = minor.

<!-- AC-BEGIN -->
- AC1 [C] `report.json` hợp lệ và đủ trường: headline, 4–6 kpis (mã M# có thật), letter, profile, statements (pnl, cf, bs, dupont có message và analysis), 3–6 theses, 3–8 sections, risks, actions, conclusion, assumptions.
- AC2 [C] Mọi con số trong văn bản viết bằng token {M#}/{bs.*}/{pnl.*}/{cf.*}; không có con số tài chính gõ tay.
- AC3 [C] Nội dung bám đúng người đọc là Nhà đầu tư: sinh lời trên vốn (DuPont), chất lượng lợi nhuận, cấu trúc vốn, rủi ro — có cả luận điểm và rủi ro; KHÔNG khuyến nghị mua/bán/giữ, không dự báo giá.
- AC4 [C] Phát hiện khớp kết luận của chặng Analysis và 3 nhánh đọc (không mâu thuẫn); rủi ro lớn ở các chặng trước không bị bỏ sót.
- AC5 [C] Không bịa định giá/chuẩn ngành: P/E, P/B chỉ nêu khi có mã M# tương ứng; thiếu giá cổ phiếu thì ghi rõ trong assumptions.
- AC6 Mỗi section và mỗi mục statements có `message` là câu thông điệp có số; chỉ rõ ROE đến từ biên/vòng quay/đòn bẩy khi có DuPont; nêu điều kiện làm luận điểm sai.
- AC7 Giới hạn dữ liệu (lỗi còn lại, thiếu kỳ, người dùng sửa tay) được nêu trong `assumptions`.
- AC8 [C] Đủ chi tiết: mỗi mục statements pnl/cf/bs có ≥ 4 đoạn analysis (mỗi đoạn ≥ 3 câu), có assessment và recommendations kèm ngưỡng; letter ≥ 4 đoạn; ≥ 4 risks có detail; ≥ 5 actions.
<!-- AC-END -->
