---
name: investor-report
title: Báo cáo cho Nhà đầu tư
description: Tổng hợp phân tích Balance Sheet, Cash Flow, P&L thành bộ slide chi tiết cho nhà đầu tư (chất lượng lợi nhuận, ROE theo DuPont, dòng tiền, cấu trúc vốn, rủi ro, định giá nếu có giá cổ phiếu); xuất report.json để script dựng PDF và PowerPoint 16:9 theo chuẩn IBCS.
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

## Bố cục đầu ra (script dựng — `lib/fs-deck.js`)
Bộ slide 16:9 theo `documents/Red Modern Financial Annual Report Presentation.pdf`, **màu của web** (burgundy · gold · kem), font Quicksand, biểu đồ IBCS, **không giới hạn số trang**:
Bìa → Hồ sơ công ty (`profile`) → Mục đích báo cáo (`purpose`) → Nội dung → Tóm tắt + KPI + 3 nhóm chỉ số → **P&L** (biểu đồ + bảng khoản mục, biên & tăng trưởng) → **Cash Flow** (cầu nối tiền, CFO/CFI/CFF, FCF) → **Balance Sheet** (cơ cấu tài sản – nguồn vốn, bảng khoản mục, cầu nối vốn chủ) → DuPont → 3 bảng nhóm chỉ số của Analysis → các `sections` chủ đề → Luận điểm đầu tư (`theses`) → Việc cần theo dõi (`actions`) → Rủi ro → Giả định → Phụ lục chỉ số → Trang kết.
Số liệu, bảng, biểu đồ, mức chấm do code dựng; bạn viết **lời** cho từng trang (thông điệp, gạch đầu dòng).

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
- `profile` (1–3 đoạn hồ sơ công ty dưới góc nhìn nhà đầu tư; dùng token cho số),
- `purpose` (tuỳ chọn, đúng 3 `{title, text}` — mục đích của báo cáo; bỏ trống thì dùng mặc định),
- `statements` — lời cho các trang báo cáo do code dựng: `pnl`, `cf`, `bs` mỗi mục `{message, detail, bullets[≤3]}` (`message` = thông điệp trang chính, `detail` = thông điệp trang chi tiết); `equity` và `dupont` `{message, bullets[≤3]}`,
- `theses` (**3–6** luận điểm đầu tư `{title, text, codes[]}` — có cả điểm mạnh lẫn điều kiện làm luận điểm sai),
- `sections` (**2–8** chủ đề bổ sung `{title, message, chart, bullets[≤6]}` — chọn biểu đồ chưa dùng ở trang báo cáo: `growth`, `turnover_days`, `liquidity`…),
- `risks` (`{text, level, codes[]}` — **bắt buộc có**, nêu cả rủi ro dữ liệu), `actions` (**việc cần theo dõi**: `{text, why, priority}`), `assumptions[]`.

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
