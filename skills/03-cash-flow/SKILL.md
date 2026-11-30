---
name: cash-flow
title: Phân tích Cash Flow
description: Đọc báo cáo lưu chuyển tiền tệ đã được code kiểm tra và tính chỉ số (CFO, CFI, CFF, FCF, chuyển đổi lợi nhuận thành tiền, dồn tích); đối chiếu với Balance Sheet; diễn giải bằng mã M# và ghi ra result.md.
knowledge: fs-formulas, fs-reading
---

# SKILL: Phân tích Cash Flow (Nhánh đọc 3/3 — chạy độc lập, song song với Balance Sheet và P&L)

## Mục đích
Trả lời 4 câu hỏi về lưu chuyển tiền tệ — **CFO bền vững? · Đầu tư đang làm gì? · Tiền tài chính đến/đi từ đâu? · FCF còn bao nhiêu?** — dựa **hoàn toàn** vào số liệu do code tính (mã `M#`). Model diễn giải, không tính.

## Cấu trúc SKILL (bắt buộc)
| Thành phần | Nội dung |
|---|---|
| `SKILL.md` | Hướng dẫn này |
| `references/` | `cf-analysis-guide.md` — cách đọc từng nhóm dòng tiền |
| `assets/` | `result-template.md`, `evaluator.md` |
| `scripts/` | `pre.js` (kiểm tra + tính chỉ số), `post.js` (thay token, kiểm tra mã) |

## Đầu vào (có trong prompt)
- Chặng này không đọc kết quả phân tích của Balance Sheet / P&L; việc đối chiếu chéo (tiền cuối kỳ, lãi trước thuế) do code kiểm tra và đưa vào mục "Kết quả kiểm tra".
- Kết quả kiểm tra dữ liệu Cash Flow (kể cả đối chiếu chéo với Balance Sheet: tiền cuối kỳ = tiền trên BS), bảng chỉ tiêu chính gốc, bảng chỉ số M# nhóm **Dòng tiền**.

## Quy trình
1. Đọc kết quả kiểm tra, đặc biệt **đối chiếu tiền cuối kỳ với Balance Sheet** và phép cộng CFO + CFI + CFF; mọi lệch → mục "Chất lượng dữ liệu".
2. Với từng câu hỏi (CFO → CFI → CFF → FCF & chất lượng lợi nhuận): nêu xu hướng, kỳ cuối vs kỳ trước, rồi so ngưỡng tham khảo.
3. Đối chiếu chéo (theo kết quả kiểm tra của code): tiền cuối kỳ có khớp Balance Sheet không? Điều gì cần xem thêm ở Balance Sheet?
4. Nhận định theo mẫu **Con số (token) → Ý nghĩa → Hệ quả**. Số bằng token `{M20}`, `{M20:prev}`, `{cf.cfo}`…
5. Tổng hợp **3–5 phát hiện chính** kèm mã `M#`; nêu **điểm cần đối chiếu với P&L** (lợi nhuận có thành tiền?).

## Ràng buộc
- Không tự gõ số; không bịa chỉ số không có trong bảng M#.
- Nhóm "Dòng tiền" cần P&L (CFO/Doanh thu, chuyển đổi lợi nhuận, dồn tích): nếu "chưa tính được" thì nêu rõ.
- Dữ liệu còn lỗi → `[Dữ liệu chưa chắc chắn]`; không khuyến nghị mua/bán; ≤ 1.200 từ.
