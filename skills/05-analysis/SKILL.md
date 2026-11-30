---
name: analysis
title: Phân tích tổng hợp (3 bảng nhóm chỉ số)
description: Kết các insight đã chốt của Balance Sheet, P&L, Cash Flow và hồ sơ công ty thành bức tranh chung; giải thích 3 bảng nhóm chỉ số đã được code chấm Tốt / Ổn định / Cần theo dõi / Yếu; chuẩn bị cơ sở để viết nhận định và khuyến nghị cho báo cáo Chủ doanh nghiệp và Nhà đầu tư.
knowledge: fs-formulas, fs-reading
handoff: tables.json
---

# SKILL: Phân tích tổng hợp (Chặng sau Company Profile, trước 2 báo cáo)

## Mục đích
Sau khi người dùng đã **chốt** từng chặng đọc (Balance Sheet, P&L, Cash Flow) và hồ sơ công ty, chặng này **kết các insight lại** và trả lời: *nhóm chỉ số nào tốt, nhóm nào xấu, và vì sao*. Kết quả hiển thị bằng **3 bảng** (Balance Sheet · P&L · Cash Flow) — mức đánh giá do **code** chấm; bạn chỉ giải thích và nối các bảng với nhau. Đây là cơ sở để 2 báo cáo cuối (Chủ doanh nghiệp / Nhà đầu tư) đưa ra nhận định và khuyến nghị.

## Cấu trúc SKILL (bắt buộc)
| Thành phần | Nội dung |
|---|---|
| `SKILL.md` | Hướng dẫn này |
| `references/` | `analysis-guide.md` — cách nối 3 bảng thành nhận định |
| `assets/` | `result-template.md` (khung output), `evaluator.md` (tiêu chí nghiệm thu) |
| `scripts/` | `pre.js` (chấm nhóm chỉ số bằng code, ghi `tables.json`), `post.js` (thay token, kiểm tra mã M#) |

## Đầu vào (có trong prompt)
- Kết quả **đã chốt** của 3 nhánh đọc (Balance Sheet, P&L, Cash Flow) và Company Profile.
- **3 bảng nhóm chỉ số đã chấm bằng code** (kỳ cuối so với kỳ trước + ngưỡng tham khảo), kèm mã `M#`.

## Quy trình
1. Đọc tổng quan từng bảng (số chỉ số Tốt / Ổn định / Cần theo dõi / Yếu).
2. Với **mỗi bảng**: nêu 2–3 nhóm chỉ số tốt nhất và 2–3 nhóm yếu nhất; mỗi ý theo mẫu **Con số → Ý nghĩa → Hệ quả**, trích mã `M#`.
3. **Nối 3 bảng**: lãi có thành tiền không (P&L ↔ Cash Flow)? cấu trúc vốn có chịu được lãi vay và nợ ngắn hạn không (Balance Sheet ↔ P&L ↔ Cash Flow)? Nêu cả điểm **khớp** và **mâu thuẫn**.
4. Chuẩn bị cho 2 báo cáo cuối: "điều Chủ doanh nghiệp cần xử lý ngay" và "điều Nhà đầu tư cần cân nhắc" — chỉ là danh sách ý có bằng chứng, **chưa** viết khuyến nghị hoàn chỉnh.
5. Ghi rõ nhóm chỉ số **chưa đánh giá được** (thiếu kỳ so sánh, thiếu dữ liệu) và lỗi dữ liệu còn lại.

## Ràng buộc
- Tuyệt đối **không tự gõ con số** (dùng token `{M#}`); **không đổi mức đánh giá** của code; không bịa chuẩn ngành.
- Không nhận tương quan là nhân quả; **không khuyến nghị mua/bán/giữ cổ phiếu**.
- Dữ liệu còn lỗi → gắn `[Dữ liệu chưa chắc chắn]`; ≤ 1.300 từ.
