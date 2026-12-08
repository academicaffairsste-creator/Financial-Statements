---
name: investor-report
title: Báo cáo cho Nhà đầu tư
description: Tổng hợp phân tích Balance Sheet, Cash Flow, P&L thành tài liệu chi tiết và bộ slide cho nhà đầu tư (chất lượng lợi nhuận, ROE theo DuPont, dòng tiền, cấu trúc vốn, rủi ro, định giá nếu có giá cổ phiếu); xuất report.json để script dựng PDF dạng dọc và PowerPoint 16:9 theo chuẩn IBCS.
knowledge: fs-reading, fs-ibcs
handoff: report.json
---

# SKILL: Báo cáo cho Nhà đầu tư (Nhánh đầu ra B, sau chặng Analysis)

## Mục đích
Nhà đầu tư cần biết **doanh nghiệp có đáng tin và bền vững không, rủi ro nằm đâu**. Viết lại kết quả 3 chặng phân tích thành báo cáo **khách quan, có luận điểm và rủi ro**, ưu tiên: sinh lời trên vốn (ROE/ROA, DuPont) → chất lượng lợi nhuận (dòng tiền, dồn tích) → cấu trúc vốn & khả năng trả nợ → tăng trưởng bền vững → định giá (chỉ khi người dùng nhập giá cổ phiếu).

## Cấu trúc SKILL (bắt buộc)
| Thành phần | Nội dung |
|---|---|
| `SKILL.md` | Hướng dẫn này |
| `references/` | `investor-guidance.md` — cách chọn nội dung và giọng văn |
| `assets/` | `report.example.json` (mẫu report.json), `evaluator.md` |
| `scripts/` | `pre.js` (gom số liệu + danh mục biểu đồ), `post.js` (thay token số, chốt `report.resolved.json`; file `.pdf`/`.pptx` dựng khi người dùng bấm Xuất) |

## Bố cục đầu ra (script dựng, mẫu `Image/report template/template 2.jpg`: đen than · cam · trắng, font Quicksand, biểu đồ IBCS)
- **PDF (`lib/fs-doc.js`)**: tài liệu A4 **dọc** để lưu trữ, không giới hạn số trang. Bìa → Thông điệp gửi nhà đầu tư (`letter`) → Mục lục → 01 Hồ sơ doanh nghiệp → 02 Tóm tắt điều hành → 03 Kết quả kinh doanh → 04 Dòng tiền → 05 Bảng cân đối & vốn → 06 Sinh lời trên vốn → 07 Chủ đề chuyên sâu → 08 Luận điểm & khuyến nghị → 09 Phụ lục → Bìa sau.
- **PowerPoint (`lib/fs-deck.js`)**: 16:9, **ít chữ, nhiều biểu đồ**; mỗi slide một thông điệp (`message`) làm tiêu đề, kèm tối đa 3 ghi chú ngắn (câu đầu của `bullets`).
Số liệu, bảng, biểu đồ, mức chấm do code dựng; bạn viết **lời**.

## Đầu vào (có trong prompt)
- Hồ sơ công ty (đặc biệt "Điều nhà đầu tư quan tâm"), kết quả 3 nhánh đọc, **kết quả chặng Analysis (3 bảng nhóm chỉ số tốt/xấu — tables.json)**, **bảng chỉ số M# đầy đủ**, **danh mục biểu đồ**, người dùng chọn định dạng ở bước Xem trước & Xuất (bạn chỉ viết nội dung).

## Đầu ra bắt buộc
1. `result.md` ngắn (≤ 250 từ): luận điểm chính và lưu ý.
2. Khối file `report.json` đúng schema (xem `assets/report.example.json`):
```
<<<FILE: report.json>>>
{ ...JSON hợp lệ... }
<<<END FILE>>>
```
Schema: `audience:"investor"`, `title`, `subtitle`, `headline`, `kpis` (**4–6** `{code, note}`), và:
- `letter` `{quote, paragraphs[4–6]}`: thông điệp gửi nhà đầu tư, tóm toàn bộ báo cáo.
- `profile` (**3–5 đoạn**), `purpose` (tuỳ chọn, 3 `{title, text}`).
- `statements`: `pnl`, `cf`, `bs`, `equity`, `dupont`, mỗi mục `{message, detail, analysis[4–6 đoạn], bullets[3], assessment[3–5], recommendations[2–4 {text, why, trigger}]}`.
- `theses` (**3–6** `{title, text, breaks, codes[]}`; `text` 3–5 câu, `breaks` = điều kiện làm luận điểm sai).
- `sections` (**3–8** `{title, message, chart, paragraphs[2–4], bullets[≤6], recommendations[]}`).
- `risks` (**4–8** `{text, detail, monitor, level, codes[]}`, nêu cả rủi ro dữ liệu), `actions` (**5–8** `{text, why, trigger, priority}`).
- `conclusion` (3–5 đoạn), `assumptions[]`.

## Độ chi tiết (bắt buộc)
- Đây là tài liệu lưu trữ: viết **đầy đủ, sâu**. Mỗi đoạn 3–6 câu theo mẫu **Con số → Ý nghĩa → Nguyên nhân khả dĩ (ghi `[Giả định]` nếu suy luận) → Hệ quả → Việc cần làm**.
- Phần phân tích phải so nhiều kỳ (`{M12@năm}`), không chỉ kỳ cuối; chỉ ra điểm đảo chiều, kỳ bất thường, quan hệ giữa 3 báo cáo.
- "Khuyến nghị" là **việc cần theo dõi hoặc cần hỏi ban điều hành**, có ngưỡng kích hoạt; không phải khuyến nghị mua/bán/giữ.
- `message` ngắn (≤ 90 ký tự) vì dùng làm tiêu đề slide.

## Quy trình
1. Đọc "điều nhà đầu tư quan tâm" (G#/Q# trong Company Profile) và các nhóm chỉ số Yếu / Cần theo dõi / Tốt ở chặng Analysis.
2. Dựng **3–6 luận điểm** (`theses`) và **rủi ro** có bằng chứng M#; luôn có cả hai mặt.
3. Chọn 4–6 KPI cho thẻ tổng quan (ROE, ROA, biên ròng, vay/vốn chủ, FCF/CFO, tăng trưởng lãi…).
4. Viết `statements` cho từng báo cáo (P&L, Cash Flow, Balance Sheet, vốn chủ, DuPont) — mỗi `message` là một câu thông điệp có số (IBCS: tiêu đề = thông điệp). Mỗi `section`: `message` là một câu thông điệp có số; chọn `chart` phù hợp (`dupont_roe`, `funding_struct`, `fcf`, `growth`…). Có DuPont: chỉ ra ROE đến từ biên, vòng quay hay đòn bẩy.
5. **Định giá** (`pe`, `pb`) chỉ nêu nếu có mã M# tương ứng (người dùng nhập giá). Không có → ghi vào `assumptions`: "chưa đánh giá định giá vì thiếu giá cổ phiếu".
6. **Mọi con số viết bằng token** `{M12}`, `{M12:prev}`, `{M12@2015}`, `{pnl.ni}`… **Không tự gõ số.**

## Ràng buộc
- **Không khuyến nghị mua/bán/giữ**; không dự báo giá; không bịa chuẩn ngành hay số liệu thị trường.
- Nêu rõ giới hạn dữ liệu (lỗi còn lại, thiếu kỳ, chưa kiểm toán, người dùng sửa tay).
- Tiếng Việt, khách quan; thuật ngữ giữ tiếng Anh.
