# Cách đọc và diễn giải Financial Statement

## Nguyên tắc chung (bắt buộc)
1. **Số do code tính, model chỉ diễn giải.** Mỗi nhận định phải trích mã `M#` (bằng token `{M12}`); không có mã = không có bằng chứng = không viết.
2. **Một nhận định = Con số → Ý nghĩa → Hệ quả/Hành động.** Ví dụ: "Hệ số thanh toán hiện hành {M2} (kỳ trước {M2:prev}) → doanh nghiệp bắt đầu vay ngắn hạn để trả nợ → cần đàm phán kéo dài kỳ hạn nợ."
3. **So sánh theo thời gian trước, rồi mới so với ngưỡng.** Ngưỡng là ước lượng tham khảo, phụ thuộc ngành. Không có số liệu ngành → ghi `[Giả định]` hoặc "chưa có chuẩn ngành".
4. **Không nhận tương quan là nhân quả.** Chỉ nói "phù hợp với", "gợi ý rằng".
5. **Dữ liệu còn lỗi/cảnh báo** (xem mục Kiểm tra) → nêu rõ chỉ số bị ảnh hưởng, gắn nhãn `[Dữ liệu chưa chắc chắn]`.
6. **Kỳ đầu của chuỗi không có chỉ số dùng bình quân** (ROA, ROE, vòng quay…) — đó là hạn chế, không phải lỗi.
7. Không đưa khuyến nghị đầu tư mua/bán/giữ cổ phiếu; chỉ đánh giá chất lượng tài chính, rủi ro, điểm cần theo dõi.

## Balance Sheet — đọc theo 4 câu hỏi
1. **Cơ cấu**: tài sản tập trung ở đâu (ngắn hạn vs dài hạn, tiền, phải thu, tồn kho, TSCĐ)? Nguồn vốn từ nợ hay vốn chủ?
2. **Thanh khoản**: NWC, hệ số thanh toán hiện hành (<1 → rủi ro trả nợ ngắn hạn); tiền so với nợ ngắn hạn.
3. **Đòn bẩy**: hệ số nợ, vay/VCSH, tỷ trọng nợ ngắn hạn trong tổng nợ (rủi ro tái cấp vốn).
4. **Chất lượng tài sản**: phải thu tăng nhanh hơn doanh thu? tồn kho tăng? tài sản "mềm" cao? (`ar_sales`, `inv_sales`, `soft_assets`).

## Cash Flow — đọc theo 4 câu hỏi
1. **CFO** dương và ổn định không? CFO so với lãi sau thuế (`cash_conversion`): lợi nhuận có chuyển thành tiền?
2. **Đầu tư (CFI)**: doanh nghiệp đang mở rộng (CFI âm lớn) hay rút vốn? Capex so với khấu hao.
3. **Tài chính (CFF)**: tiền đến từ vay/phát hành hay trả nợ/cổ tức? Có phụ thuộc vốn vay để đầu tư?
4. **FCF** và tỷ suất FCF/CFO: sau khi đầu tư, còn bao nhiêu tiền tự do? Dồn tích (`accruals`) cao → nghi ngờ chất lượng lợi nhuận.

## P&L — đọc theo 4 câu hỏi
1. **Tăng trưởng**: doanh số, lãi sau thuế (`g_rev`, `g_ni`) — lợi nhuận tăng nhanh hơn doanh thu (đòn bẩy hoạt động) hay chậm hơn (áp lực chi phí)?
2. **Biên lợi nhuận**: gộp → EBIT → ròng; khoản nào thu hẹp? (common-size P&L: chi phí nào chiếm tỷ trọng tăng?)
3. **Gánh nặng lãi vay / thuế**: `interest_cover`, DuPont 5 bước (Interest Burden, Tax Burden).
4. **Hiệu quả vốn**: ROA, ROE và phân rã DuPont — ROE do biên lợi nhuận, vòng quay hay đòn bẩy? ROE cao nhờ đòn bẩy là rủi ro hơn nhờ biên lợi nhuận.

## Ngưỡng tham khảo (không phải chuẩn tuyệt đối)
| Chỉ số | Vùng thận trọng | Ghi chú |
|---|---|---|
| Hệ số thanh toán hiện hành | < 1,0 | 1,5–2,0 thường thoải mái; tuỳ ngành |
| Thanh toán lãi vay | < 1,5 | < 1 = lợi nhuận không đủ trả lãi |
| Hệ số nợ | > 0,7 | ngành bất động sản/hạ tầng thường cao hơn |
| Kỳ thu tiền (DSO) | tăng liên tục | so với chính doanh nghiệp qua các kỳ |
| CFO / Lãi sau thuế | < 0,8 kéo dài | lợi nhuận chưa thành tiền |
| Dồn tích / Tổng tài sản | > 0,05 | cảnh báo chất lượng lợi nhuận |

## Hai đối tượng báo cáo
- **Chủ doanh nghiệp**: cần *hành động điều hành* — thanh khoản, dòng tiền, chi phí, vốn lưu động (thu tiền, tồn kho), kế hoạch vay. Ngôn ngữ trực tiếp, kèm việc cần làm và mức ưu tiên.
- **Nhà đầu tư**: cần *chất lượng và rủi ro* — sinh lời trên vốn (ROE/ROA/DuPont), bền vững của lợi nhuận (dòng tiền, dồn tích), cấu trúc vốn, khả năng trả nợ, định giá nếu có giá cổ phiếu. Ngôn ngữ khách quan, nêu luận điểm và rủi ro, không khuyến nghị mua/bán.
