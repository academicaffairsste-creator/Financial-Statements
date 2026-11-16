# Công thức Financial Statement (nguồn: file Excel mẫu `data/Financial Statements 1.xlsx`)

Mọi công thức dưới đây do **script** (`lib/fs-calc.js`) tính — model chỉ trích mã `M#` hoặc token `{M12}`; **không tự tính lại**. Công thức đã được đối chiếu từng chữ số với các sheet `Ratio`, `Dupont`, `FS`, `FSR` của file Excel mẫu.

## Quy ước tính toán
- **Số dư bình quân (bq)** = (số dư kỳ này + số dư kỳ trước) / 2 → kỳ đầu tiên của chuỗi **không tính được** (để trống, không điền 0).
- **Số ngày trong kỳ** = 360 (dữ liệu năm), như Excel mẫu. Dữ liệu quý: 90 ngày.
- **Dấu của chi phí**: trên báo cáo, chi phí thường mang dấu âm (Giá vốn −4.820.085). Công thức dùng `|giá trị|` khi cần. Ô trống = không có dữ liệu (không thay bằng 0).
- **EBIT** = Lãi trước thuế + |Chi phí lãi vay|.
- **Doanh thu** dùng trong tỷ suất = *Doanh số thuần* (PnL: "3. Doanh số thuần"), trừ khi công thức ghi "Doanh số" (gộp).

## 1. Thanh khoản (sheet Ratio)
| Mã | Chỉ số | Công thức | Tốt khi |
|---|---|---|---|
| nwc | Vốn lưu động ròng (NWC) | Tài sản ngắn hạn − Nợ ngắn hạn | Cao hơn (>0) |
| current_ratio | Hệ số thanh toán hiện hành | Tài sản ngắn hạn / Nợ ngắn hạn | Cao hơn; <1 là cảnh báo |
| interest_cover | Hệ số thanh toán lãi vay | (Lãi trước thuế + \|Lãi vay\|) / \|Lãi vay\| | Cao hơn; <1,5 rất mỏng |

## 2. Hiệu quả hoạt động
| Mã | Chỉ số | Công thức | Tốt khi |
|---|---|---|---|
| ar_turn | Vòng quay phải thu | Doanh số thuần / Phải thu bq | Cao hơn |
| dso | Kỳ thu tiền bình quân (ngày) | 360 / Vòng quay phải thu | Thấp hơn |
| inv_turn | Vòng quay hàng tồn kho | \|Giá vốn\| / Hàng tồn kho bq | Cao hơn |
| dio | Số ngày 1 vòng quay tồn kho | 360 / Vòng quay tồn kho | Thấp hơn |
| asset_turn | Vòng quay tổng tài sản | Doanh số thuần / Tổng tài sản bq | Cao hơn |

## 3. Đòn bẩy tài chính
| Mã | Chỉ số | Công thức | Tốt khi |
|---|---|---|---|
| debt_ratio | Hệ số nợ | Nợ phải trả / Tổng nguồn vốn | Thấp hơn (tuỳ ngành) |
| debt_to_assets | Vay / Tổng tài sản | (Vay ngắn hạn + Vay dài hạn) / Tổng tài sản | Thấp hơn |
| debt_to_equity | Vay / Vốn chủ sở hữu | (Vay ngắn hạn + Vay dài hạn) / Vốn chủ sở hữu | Thấp hơn |

## 4. Khả năng sinh lời
| Mã | Chỉ số | Công thức |
|---|---|---|
| gross_margin | Tỷ suất lợi nhuận gộp | Lãi gộp / Doanh số thuần |
| op_margin | Biên EBIT | EBIT / Doanh số thuần |
| ros | ROS | Lãi sau thuế / Doanh số thuần |
| roa | ROA | Lãi sau thuế / Tổng tài sản bq |
| roe | ROE | Lãi sau thuế / Vốn chủ sở hữu bq |
| eps | EPS | Lấy từ P&L ("Lãi cơ bản trên cổ phiếu") |
| tax_rate | Thuế suất thực tế | \|Chi phí thuế TNDN\| / Lãi trước thuế |

## 5. Dòng tiền (Cash Flow)
| Mã | Chỉ số | Công thức |
|---|---|---|
| cfo_to_rev | CFO / Doanh thu thuần | CFO / Doanh số thuần |
| fcf | Dòng tiền tự do (FCF) | CFO − \|Tiền mua TSCĐ + Tiền thu thanh lý TSCĐ\| |
| fcf_rate | Tỷ suất dòng tiền tự do | FCF / CFO |
| cash_conversion | Chuyển đổi lợi nhuận thành tiền | CFO / Lãi sau thuế |
| cum_cfo / cum_cfi / cum_cff | Cộng dồn lưu chuyển tiền | Tổng lũy kế từng loại hoạt động qua các kỳ |

## 6. Tăng trưởng
`g_rev`, `g_ni`, `g_ta` = (kỳ này / kỳ trước) − 1 cho Doanh số thuần, Lãi sau thuế, Tổng tài sản.

## 7. Cơ cấu & chất lượng (sheet FS, FSR)
- Common-size Balance Sheet = từng khoản mục / Tổng tài sản. Common-size P&L = từng khoản mục / Doanh số thuần.
- `ca_ta` = TS ngắn hạn / Tổng TS; `ppe_ta` = TSCĐ / Tổng TS; `soft_assets` = (Tổng TS − Tiền − TSCĐ) / Tổng TS.
- `ar_sales` = Phải thu / Doanh số (gộp); `inv_sales` = Tồn kho / Doanh số.
- `accruals` = (Lãi sau thuế − CFO) / Tổng tài sản — dồn tích cao (dương) là dấu hiệu lợi nhuận kém chất lượng.

## 8. DuPont
- **3 bước**: ROE = Biên LN ròng (LN sau thuế / Doanh số thuần) × Vòng quay tài sản (Doanh số thuần / TS bq) × Đòn bẩy (TS bq / VCSH bq).
- **5 bước**: ROE = Gánh nặng thuế (LN sau thuế / LN trước thuế) × Gánh nặng lãi vay (LN trước thuế / EBIT) × Biên EBIT (EBIT / Doanh số thuần) × Vòng quay tài sản × Đòn bẩy.
- Hai cách phải cho **cùng một ROE**; lệch nghĩa là dữ liệu thiếu/sai.

## 9. Định giá (chỉ khi người dùng nhập giá cổ phiếu / số cổ phiếu)
`pe` = Giá / EPS; `pb` = (Giá × Số cổ phiếu) / Vốn chủ sở hữu — chỉ áp cho kỳ cuối. Không có giá → **không tính, không bịa**.

## 10. Kiểm tra tính hợp lệ (code chạy trước model)
- BS: Tổng tài sản = TS ngắn hạn + TS dài hạn; Tổng tài sản = Tổng nguồn vốn = Nợ phải trả + VCSH; Nợ phải trả = Nợ ngắn hạn + Nợ dài hạn.
- P&L: Doanh số thuần = Doanh số − Giảm trừ; Lãi gộp = Doanh số thuần − |Giá vốn|; Lãi sau thuế = Lãi trước thuế − |Thuế|.
- CF: CFO + CFI + CFF = Lưu chuyển thuần; Tiền đầu kỳ + Lưu chuyển thuần (+ tỷ giá) = Tiền cuối kỳ; Tiền đầu kỳ = Tiền cuối kỳ trước.
- Chéo: Tiền cuối kỳ (CF) = Tiền và tương đương tiền (BS); Lãi trước thuế (P&L) = Lãi trước thuế (đầu CF).
- Dung sai làm tròn: max(3 đơn vị, 0,05% giá trị).
