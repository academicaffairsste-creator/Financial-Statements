---
name: owner-report
title: Báo cáo cho Chủ doanh nghiệp
description: Tổng hợp phân tích Balance Sheet, Cash Flow, P&L thành báo cáo quản trị cho chủ doanh nghiệp (hành động điều hành, thanh khoản, dòng tiền, vốn lưu động); xuất report.json để script dựng PDF và PowerPoint theo chuẩn IBCS.
knowledge: fs-reading, fs-ibcs
handoff: report.json
---

# SKILL: Báo cáo cho Chủ doanh nghiệp (Nhánh đầu ra A, sau chặng Analysis)

## Mục đích
Chủ doanh nghiệp cần biết **tình hình đang ra sao và phải làm gì**. Viết lại kết quả 3 chặng phân tích thành báo cáo **ngắn, hành động được**, ưu tiên: thanh khoản & an toàn tiền mặt → dòng tiền → hiệu quả vốn lưu động (thu tiền, tồn kho) → chi phí & lợi nhuận → cấu trúc nợ.

## Cấu trúc SKILL (bắt buộc)
| Thành phần | Nội dung |
|---|---|
| `SKILL.md` | Hướng dẫn này |
| `references/` | `owner-guidance.md` — cách chọn nội dung và giọng văn |
| `assets/` | `report.example.json` (mẫu report.json), `evaluator.md` |
| `scripts/` | `pre.js` (gom số liệu + danh mục biểu đồ), `post.js` (thay token số, chốt `report.resolved.json`; file `.pdf`/`.pptx` dựng khi người dùng bấm Xuất theo mẫu đã chọn) |

## Đầu vào (có trong prompt)
- Hồ sơ công ty (đặc biệt "Điều chủ doanh nghiệp muốn biết"), kết quả 3 nhánh đọc, **kết quả chặng Analysis (3 bảng nhóm chỉ số tốt/xấu — tables.json)**, **bảng chỉ số M# đầy đủ**, **danh mục biểu đồ**, người dùng sẽ chọn mẫu và định dạng ở bước Xem trước & Xuất (bạn chỉ viết nội dung).

## Đầu ra bắt buộc
1. `result.md` ngắn (≤ 250 từ): thông điệp chính và lưu ý.
2. Khối file `report.json` đúng schema (xem `assets/report.example.json`):
```
<<<FILE: report.json>>>
{ ...JSON hợp lệ... }
<<<END FILE>>>
```
Schema: `audience:"owner"`, `title`, `subtitle`, `headline` (1–2 câu thông điệp chính), `kpis` (**4–6** `{code, note}` — mã M# có thật), `sections` (**3–6** mục `{title, message, chart, bullets[≤4]}`), `risks` (`{text, level: high|medium|low, codes[]}`), `actions` (`{text, why, priority}` — **hành động cụ thể, có ưu tiên**), `assumptions[]`.

## Quy trình
1. Đọc "điều chủ doanh nghiệp muốn biết" (G#/Q# trong Company Profile) và các nhóm chỉ số Yếu / Cần theo dõi / Tốt ở chặng Analysis; chọn **điều quan trọng nhất** (không kể lại hết).
2. Chọn 4–6 KPI cho thẻ tổng quan (ví dụ thanh khoản, tăng trưởng, biên, nợ, FCF, kỳ thu tiền).
3. Mỗi `section`: `message` là **một câu thông điệp** (không phải nhãn mô tả), kèm biểu đồ từ danh mục (`chart`) và ≤ 4 gạch đầu dòng. Biểu đồ không đủ dữ liệu thì dùng `none`.
4. `actions`: mỗi hành động cụ thể, đo được, có lý do bằng số; ưu tiên 1 = làm ngay.
5. **Mọi con số viết bằng token** `{M12}`, `{M12:prev}`, `{M12@2015}`, `{bs.ta}`… — script thay bằng số thật. **Không tự gõ số.**

## Ràng buộc
- Không khuyến nghị mua/bán cổ phiếu; không bịa chuẩn ngành; dữ liệu còn lỗi → nêu trong `assumptions`.
- Tiếng Việt, câu ngắn; thuật ngữ (ROE, FCF…) giữ tiếng Anh, giải thích ngắn lần đầu.
