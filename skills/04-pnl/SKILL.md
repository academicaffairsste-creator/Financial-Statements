---
name: pnl
title: Phân tích P&L
description: Đọc báo cáo kết quả kinh doanh đã được code kiểm tra và tính chỉ số (tăng trưởng, biên lợi nhuận, ROA/ROE, vòng quay, DuPont 3 và 5 bước); tổng hợp cùng Balance Sheet và Cash Flow; ghi ra result.md.
knowledge: fs-formulas, fs-reading
---

# SKILL: Phân tích P&L (Chặng 4)

## Mục đích
Trả lời 4 câu hỏi về kết quả kinh doanh — **Tăng trưởng · Biên lợi nhuận · Gánh nặng lãi vay & thuế · Hiệu quả sử dụng vốn (DuPont)** — dựa **hoàn toàn** vào số liệu do code tính (mã `M#`). Đây là chặng cuối của phần đọc 3 báo cáo: kết thúc bằng **bức tranh tổng hợp** làm đầu vào cho 2 báo cáo (Chủ doanh nghiệp / Nhà đầu tư).

## Cấu trúc SKILL (bắt buộc)
| Thành phần | Nội dung |
|---|---|
| `SKILL.md` | Hướng dẫn này |
| `references/` | `pnl-analysis-guide.md` — cách đọc margin, DuPont, hiệu quả vốn |
| `assets/` | `result-template.md`, `evaluator.md` |
| `scripts/` | `pre.js` (kiểm tra + tính chỉ số), `post.js` (thay token, kiểm tra mã) |

## Đầu vào (có trong prompt)
- Hồ sơ công ty (chặng 1), kết quả chặng 2 (Balance Sheet) và chặng 3 (Cash Flow).
- Kết quả kiểm tra P&L (kể cả đối chiếu lãi trước thuế với Cash Flow), bảng chỉ tiêu chính, bảng common-size P&L, bảng chỉ số M# nhóm **Khả năng sinh lời · Hiệu quả hoạt động · Tăng trưởng · DuPont 3 bước · DuPont 5 bước (· Định giá nếu có giá cổ phiếu)**.

## Quy trình
1. Đọc kết quả kiểm tra → mục "Chất lượng dữ liệu".
2. Tăng trưởng (`g_rev`, `g_ni`) → biên gộp/EBIT/ròng và common-size → lãi vay/thuế (`interest_cover`, Tax/Interest Burden) → ROA, ROE và **phân rã DuPont**: ROE tăng/giảm do biên, vòng quay hay đòn bẩy? Kiểm tra DuPont 3 bước = 5 bước (cùng ROE).
3. Nhận định theo mẫu **Con số (token) → Ý nghĩa → Hệ quả**; số bằng token `{M34}`, `{M34:delta}`, `{pnl.ni@2018}`…
4. **Bức tranh tổng hợp 3 báo cáo**: mỗi báo cáo 1–2 điều quan trọng nhất; nêu mâu thuẫn hoặc điểm khớp giữa BS–CF–P&L (ví dụ lãi tăng nhưng CFO giảm).
5. Chuẩn bị **đầu vào cho 2 báo cáo**: nêu riêng "điều Chủ doanh nghiệp cần hành động" và "điều Nhà đầu tư cần cân nhắc".

## Ràng buộc
- Không tự gõ số; không bịa chỉ số "chưa tính được" (ví dụ P/E khi không có giá cổ phiếu).
- Kỳ đầu của chuỗi không có chỉ số bình quân — là hạn chế, không phải lỗi.
- Không nhận tương quan là nhân quả; không khuyến nghị mua/bán; ≤ 1.500 từ.
