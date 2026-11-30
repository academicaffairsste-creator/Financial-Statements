---
name: company-profile
title: Thông tin công ty
description: Tiếp nhận thông tin doanh nghiệp (form + file mô tả) và phạm vi dữ liệu 3 báo cáo; ghi ra hồ sơ công ty dạng .md có logic Mục tiêu → Câu hỏi phân tích để các chặng Balance Sheet, Cash Flow, P&L và 2 báo cáo cuối dùng lại.
knowledge: fs-reading
---

# SKILL: Thông tin công ty (Chạy sau 3 nhánh đọc báo cáo)

## Mục đích
Biến thông tin rời rạc người dùng nhập (tên, ngành, mô tả, điều chủ doanh nghiệp / nhà đầu tư muốn biết, dữ liệu đã nạp) thành **một hồ sơ Markdown logic, dùng lại được**. Chặng này **không phân tích số liệu** — chỉ dựng bối cảnh và bộ câu hỏi để các chặng sau trả lời.
Kết quả: `result.md` (script lưu thêm bản `company-profile.md`).

## Cấu trúc SKILL (bắt buộc)
| Thành phần | Nội dung |
|---|---|
| `SKILL.md` | Hướng dẫn này |
| `references/` | `company-framework.md` — cách đi từ thông tin thô đến chuỗi Mục tiêu → Câu hỏi |
| `assets/` | `company-template.md` (khung output bắt buộc), `evaluator.md` (tiêu chí nghiệm thu) |
| `scripts/` | `post.js` — kiểm tra đủ mục, lưu `company-profile.md` |

## Đầu vào (có trong prompt)
- Form thông tin công ty + nội dung file mô tả (nếu có).
- Danh sách 3 báo cáo đã nạp (kỳ, đơn vị, có sửa tay hay không) và **kết quả đã chốt của 3 nhánh đọc** (Balance Sheet, P&L, Cash Flow) — dùng để đặt Mục tiêu / Câu hỏi cho sát dữ liệu thật, không chép lại số.

## Quy trình
1. Đọc hết thông tin; chỉ ghi nhận sự kiện, con số, tên riêng **thật sự có** trong đầu vào.
2. Dựng chuỗi logic theo `references/company-framework.md`: Hồ sơ → Mô hình kinh doanh → Phạm vi dữ liệu → Mục tiêu (G#) cho từng nhóm người đọc → Câu hỏi phân tích (Q#) → báo cáo nào trả lời Q# → Giả định.
3. Điền đúng khung `assets/company-template.md`. Mỗi G# nêu người đọc (Chủ doanh nghiệp / Nhà đầu tư), mỗi Q# nêu báo cáo trả lời (Balance Sheet / Cash Flow / P&L / kết hợp) và **tên chỉ số ứng viên** (không dùng mã M#, các chặng sau mới có mã).
4. Thiếu thông tin → ghi `[Thiếu thông tin]` hoặc `[Giả định]`, **không bịa** (doanh thu, thị phần, đối thủ, kế hoạch…).

## Ràng buộc
- Tiếng Việt; thuật ngữ (ROE, DuPont, FCF…) giữ tiếng Anh.
- Không có con số tài chính nào ở chặng này (số sẽ do code tính ở các chặng sau).
- Không khuyến nghị đầu tư.
