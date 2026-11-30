---
name: balance-sheet
title: Phân tích Balance Sheet
description: Đọc bảng cân đối kế toán đã được code kiểm tra và tính chỉ số (thanh khoản, đòn bẩy, cơ cấu tài sản–nguồn vốn, chất lượng tài sản); diễn giải bằng mã M# và ghi kết quả ra result.md.
knowledge: fs-formulas, fs-reading
---

# SKILL: Phân tích Balance Sheet (Nhánh đọc 1/3 — chạy độc lập, song song với P&L và Cash Flow)

## Mục đích
Trả lời 4 câu hỏi về bảng cân đối kế toán — **Cơ cấu · Thanh khoản · Đòn bẩy · Chất lượng tài sản** — dựa **hoàn toàn** vào số liệu do code tính (mã `M#`). Model diễn giải, không tính.

## Cấu trúc SKILL (bắt buộc)
| Thành phần | Nội dung |
|---|---|
| `SKILL.md` | Hướng dẫn này |
| `references/` | `bs-analysis-guide.md` — cách đọc từng nhóm chỉ số |
| `assets/` | `result-template.md` (khung output), `evaluator.md` (tiêu chí nghiệm thu) |
| `scripts/` | `pre.js` (kiểm tra dữ liệu + tính chỉ số, chạy TRƯỚC model), `post.js` (thay token {M#} bằng số, kiểm tra mã, chạy SAU model) |

## Đầu vào (có trong prompt)
- Chặng này chạy **trước** Company Profile và độc lập với P&L, Cash Flow: chỉ dựa vào dữ liệu Balance Sheet và số do code tính. Người dùng sẽ xem lại kết quả ở màn hình Review rồi mới "Chốt".
- **Kết quả kiểm tra dữ liệu** (lỗi/cảnh báo còn lại sau khi người dùng đã sửa), **bảng chỉ tiêu chính** gốc, **bảng cơ cấu common-size**, **bảng chỉ số M#** nhóm Thanh khoản / Đòn bẩy / Cơ cấu & chất lượng.

## Quy trình
1. Đọc kết quả kiểm tra: lỗi/cảnh báo nào còn, ảnh hưởng chỉ số nào → ghi vào mục "Chất lượng dữ liệu".
2. Với từng câu hỏi (Cơ cấu → Thanh khoản → Đòn bẩy → Chất lượng tài sản): nêu **xu hướng qua các kỳ**, **kỳ cuối so với kỳ trước**, rồi mới so ngưỡng tham khảo (`fs-reading.md`).
3. Mỗi nhận định theo mẫu **Con số (token) → Ý nghĩa → Hệ quả/việc cần theo dõi**. Số viết bằng token: `{M2}`, `{M2:prev}`, `{M2@2015}`, `{bs.ta}`.
4. Tổng hợp **3–5 phát hiện chính** xếp theo mức quan trọng, mỗi phát hiện kèm mã `M#` làm bằng chứng.
5. Nêu **điểm cần đối chiếu với Cash Flow / P&L** (để chặng sau tiếp nối).

## Ràng buộc
- Tuyệt đối **không tự gõ con số**; không bịa chỉ số không có trong bảng M#. Chỉ số "chưa tính được" → ghi rõ lý do, không suy đoán.
- Không nhận tương quan là nhân quả; không khuyến nghị mua/bán.
- Dữ liệu còn lỗi → gắn `[Dữ liệu chưa chắc chắn]` cho kết luận bị ảnh hưởng.
- Độ dài: gọn, ≤ 1.200 từ; bảng khi cần.
