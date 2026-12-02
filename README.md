# FinLens — Financial Statement Analyzer

Ứng dụng web chạy cục bộ (Node.js, `http://localhost:6688`) phân tích **3 báo cáo tài chính** — *Balance Sheet, Cash Flow, P&L* — rồi xuất **2 báo cáo** cho **Chủ doanh nghiệp** và **Nhà đầu tư** (PDF và/hoặc PowerPoint).

```
            ┌─► Balance Sheet ─┐
Input (3 file) ─┼─► P&L ───────────┼─► Company Profile → Analysis ─┬─► Báo cáo Chủ doanh nghiệp
            └─► Cash Flow ─────┘                               └─► Báo cáo Nhà đầu tư

(Mỗi chặng chạy xong dừng ở màn hình **Review** — bạn xem và bấm **Chốt** thì chặng sau mới chạy.)
```

Model (Claude, qua `claude` CLI) lo phần **diễn giải**; **code xác định** lo phần phải chính xác: đọc file, kiểm tra dữ liệu, **tính mọi chỉ số** (công thức lấy từ file Excel mẫu), dựng PDF/PowerPoint. Model không tự gõ số — nó viết token `{M12}` và script thay bằng số thật.

## Yêu cầu

- **Node.js ≥ 18** (đã thử trên Node 24)
- **Claude Code CLI** (`claude`) đã cài và đăng nhập — server gọi `claude -p` để chạy model
- **Microsoft Edge hoặc Google Chrome** (để xuất PDF; không có thì vẫn ra file `.html` để tự In → Lưu PDF)
- Windows / macOS / Linux

## Cài đặt và chạy

```bash
npm install
npm start            # http://localhost:6688
npm test             # chạy bộ test (node --test)
BIE_MOCK=1 npm start # chế độ giả lập: chạy hết luồng, không gọi model, không tốn token
```

| Biến | Tác dụng |
|---|---|
| `PORT` | Đổi cổng (mặc định 6688) |
| `BIE_MOCK=1` | Chế độ giả lập (không gọi model, không ghi MEMORY.md) |
| `CLAUDE_CLI` | Đường dẫn tới `claude` nếu không nằm trong PATH |
| `BIE_BROWSER` | Đường dẫn Edge/Chrome dùng để xuất PDF |

## Cách dùng

1. **Home**: quả cầu tín hiệu, workflow và các lần chạy. Nút mặt trăng/mặt trời ở thanh trên đổi giao diện **tối (tín hiệu đỏ)** / **sáng (ánh vàng nhạt)**.
2. **Analysis** (5 bước):
   1. **Thông tin công ty**: tên, ngành, điều chủ doanh nghiệp / nhà đầu tư muốn biết, giá cổ phiếu (tuỳ chọn để tính P/E, P/B), file mô tả (tuỳ chọn).
   2. **Balance Sheet**, 3. **Cash Flow**, 4. **P&L**: kéo thả file Excel/CSV.
      - File có **nhiều sheet hoặc nhiều bảng** → hiện hộp chọn, bạn chọn **đúng 1** bảng (có gợi ý "Đề xuất", đánh dấu sheet ẩn và "bảng tính sẵn").
      - Code kiểm tra ngay: bảng cân đối có cân không, cộng dồn, ô không phải số, thiếu dòng/kỳ, **đối chiếu chéo** (tiền CF = tiền BS, lãi trước thuế P&L = CF…).
      - Cảnh báo hiện thành danh sách; bấm một cảnh báo để **nhảy tới ô liên quan** và **sửa trực tiếp** trong lưới (sửa số, đổi tên dòng, thêm/xóa dòng, xóa kỳ, đổi đơn vị). Mỗi lần sửa tự lưu và kiểm tra lại.
   5. **Chạy workflow**: kiểm tra tổng, chọn model từng chặng, bật/tắt Evaluator, bấm chạy.
3. **Workflow** chạy Company → Balance Sheet → Cash Flow → P&L rồi **dừng**: hộp thoại hỏi *"Bạn muốn tạo báo cáo cho ai?"* (Chủ doanh nghiệp / Nhà đầu tư) và định dạng (PDF / PowerPoint). Xong một báo cáo, hệ thống hỏi **tạo tiếp báo cáo còn lại**.
4. **Results**: xem `result.md` từng chặng, tải/xem PDF, tải PowerPoint. **Stages & SKILLs**: nạp/sửa SKILL. **Memory**: sửa `CLAUDE.md`, `MEMORY.md`. **History**: các lần chạy.

> Sai dữ liệu vẫn chạy được (có xác nhận); chỉ số liên quan sẽ được gắn `[Dữ liệu chưa chắc chắn]`.

## Công thức (bám file Excel mẫu)

Chi tiết ở [knowledge-base/rulesets/fs-formulas.md](knowledge-base/rulesets/fs-formulas.md); logic ở `lib/fs-calc.js`. Đã đối chiếu từng chữ số với `data/Financial Statements 1.xlsx`:

- **Thanh khoản**: NWC, hệ số thanh toán hiện hành, thanh toán lãi vay · **Hiệu quả**: vòng quay phải thu / tồn kho / tài sản, DSO, DIO (360 ngày; số dư bình quân)
- **Đòn bẩy**: hệ số nợ, vay/tài sản, vay/vốn chủ · **Sinh lời**: biên gộp, EBIT, ROS, ROA, ROE, EPS, thuế suất
- **Dòng tiền**: CFO/Doanh thu, FCF, FCF/CFO, chuyển đổi lợi nhuận thành tiền, dòng tiền cộng dồn · **Tăng trưởng**: doanh số, lãi, tài sản
- **Cơ cấu & chất lượng** (common-size, FSR): phải thu/doanh số, tồn kho/doanh số, tài sản mềm, dồn tích · **DuPont 3 và 5 bước**
- **Định giá** (P/E, P/B) chỉ khi người dùng nhập giá cổ phiếu

## Báo cáo đầu ra

- Chủ doanh nghiệp: tóm tắt điều hành (4–6 thẻ KPI), an toàn tài chính, dòng tiền, vốn lưu động, **hành động ưu tiên**.
- Nhà đầu tư: sinh lời & DuPont, chất lượng lợi nhuận, cấu trúc vốn, **luận điểm + rủi ro**, định giá nếu có.
- **Chủ doanh nghiệp**: mẫu `Image/report template/template 1.jpg` (Navy & Mint, A4).
- **Nhà đầu tư**: bộ slide 16:9 theo bố cục `documents/Red Modern Financial Annual Report Presentation.pdf`, màu của web, font Quicksand, biểu đồ IBCS (cầu nối tiền và vốn chủ thay cho biểu đồ tròn), không giới hạn số trang — bìa, hồ sơ công ty, P&L, Cash Flow, Balance Sheet, DuPont, 3 bảng nhóm chỉ số, luận điểm, rủi ro, phụ lục chỉ số.
- Sau khi tạo nội dung, màn hình **Review & export** cho phép xem trước **2–4 trang** (nút "Open full preview" mở toàn bộ), chọn PDF / PowerPoint rồi bấm **Export**.
- Biểu đồ theo **IBCS** (không trục Y, nhãn trực tiếp, gốc 0, ≤4 phân đoạn) tô theo màu của mẫu. File: `Bao-cao-Chu-doanh-nghiep.(pdf|pptx|html)`, `Bao-cao-Nha-dau-tu.(pdf|pptx|html)` trong `output/<run-id>/06-…` và `07-…`.

## Cấu trúc thư mục

```
server.js                    API + điều phối luồng (Company → BS → CF → P&L → nhánh báo cáo)
lib/
  fs-parse.js                đọc Excel/CSV, dò sheet / Excel Table / khối, nhận diện dòng chuẩn
  fs-validate.js             kiểm tra thiếu/sai/lệch + đối chiếu chéo 3 báo cáo
  fs-calc.js                 công thức, mã M#
  fs-tokens.js               thay token {M#} bằng số thật
  fs-store.js                lưu/nạp dữ liệu 3 báo cáo của một lần chạy
  fs-stage.js  fs-report.js  pre/post dùng chung; dựng HTML, PDF (Edge/Chrome), PowerPoint (pptxgenjs)
  fs-deck.js   bộ slide 16:9 cho báo cáo Nhà đầu tư
  evaluator.js               Evaluator độc lập (cổng kiểm chứng)
  claude-cli.js  updater.js  gọi Claude CLI; tự cập nhật từ GitHub
skills/                      01-balance-sheet · 02-pnl · 03-cash-flow · 04-company · 05-analysis · 06-owner-report · 07-investor-report
  <chặng>/SKILL.md  references/  assets/  scripts/(pre.js, post.js)
knowledge-base/rulesets/     fs-formulas.md · fs-reading.md · fs-ibcs.md
public/                      giao diện (index.html, theme.css, globe.js, hero.js, home.js, analysis.js, app.js …)
data/                        file Excel mẫu
documents/                   Brief_Web_App.docx · SKILL - Custom.docx · IBCS - Standard.docx
Image/                       color-1.jpg (bảng màu) và ảnh mẫu giao diện
tests/                       npm test
output/<run-id>/             00-input/ (fs/, fs-src/) và thư mục từng chặng
CLAUDE.md  MEMORY.md         quy định + bộ nhớ, nạp vào mọi chặng
```

### Giao thức giữa các chặng
- Mỗi chặng ghi `result.md` + file phụ vào `output/<run-id>/<NN-chặng>/`. Chặng sau đọc `result.md` của các chặng trước.
- `pre.js` (trước model): kiểm tra dữ liệu + tính chỉ số → in Markdown đưa vào prompt, ghi `metrics.json`, `data-checks.json`.
- `post.js` (sau model): thay token `{M#}`, kiểm tra mã `M#` có thật; chặng báo cáo dựng PDF/PPTX từ `report.json`.
- Model xuất file phụ bằng khối `<<<FILE: ten-file.json>>> … <<<END FILE>>>`.

## Quản lý SKILL

Mỗi chặng có SKILL riêng (`SKILL.md`, `references/`, `assets/`, `scripts/`). Nạp/sửa ở trang **Stages & SKILLs** (kéo thả `.zip`/`.skill`/thư mục/`SKILL.md`; bản cũ được sao lưu ở `skills/_backup/`). **Thiếu SKILL (không có / rỗng / còn `PLACEHOLDER`) → web không cho chạy chặng đó**, có thanh cảnh báo và nhãn trên workflow.

**Phát cho học viên (để họ tự tạo SKILL):** chép thư mục dự án, thay nội dung từng `skills/<chặng>/SKILL.md` bằng một dòng `PLACEHOLDER`, và hướng dẫn họ nạp SKILL của mình ở trang Stages & SKILLs. Web sẽ báo thiếu SKILL cho tới khi nạp.

## Evaluator (tuỳ chọn)

Bật ở bước 5 của Analysis: một lượt model **độc lập, chỉ đọc** chấm từng chặng theo tiêu chí nghiệm thu trong `skills/<chặng>/assets/evaluator.md` (AC `[C]` = critical). Trượt critical → chạy lại kèm phản hồi (tối đa 2 lần). Tốn thêm token.

## Cài đặt trên máy khác & tự cập nhật

**Cài một dòng lệnh** (Windows PowerShell; cần Git, Node.js 18+, và Claude Code CLI):
```powershell
irm https://raw.githubusercontent.com/fuku-tn/BIE/main/install.ps1 | iex
```
Repo riêng tư: dùng token **chỉ có quyền đọc** (Contents = Read-only, hạn ngắn); token lưu ở `.bie-token` (đã gitignore).
Có commit mới trên `origin/main` → nút **⬆ Có bản mới** ở thanh trên; cập nhật không chạy khi đang có flow, và không ghi đè file bạn đã sửa.
> Lưu ý: URL/tên repo trong `install.ps1`, `update.ps1` vẫn là tên cũ — đổi khi bạn đổi tên repo.

## Xử lý sự cố

| Triệu chứng | Cách xử lý |
|---|---|
| Không thấy bảng số liệu / "không tìm thấy hàng tiêu đề kỳ" | Bảng cần có hàng năm/quý (2019, 2020…) và cột tên chỉ tiêu bên trái; chọn bảng khác trong hộp chọn |
| Chọn nhầm sheet (vd. `Ratio`, `Dupont`) | Đó là bảng tính sẵn — bấm **Đổi bảng**, chọn sheet có số gốc (`BS`, `PnL`, `CF`) |
| Cảnh báo "không tìm thấy dòng …" | Đổi tên dòng tương ứng trong lưới cho đúng tên chuẩn (vd. "Tổng cộng tài sản") hoặc thêm dòng |
| Không xuất được PDF | Cài Edge/Chrome hoặc đặt `BIE_BROWSER`; hoặc mở file `.html` rồi In → Lưu PDF |
| Chặng báo lỗi script | Mở chi tiết lỗi ở Home; xem `pre.log` / `post.log` trong thư mục chặng |
| "Phiên này đang chạy" (409) | Đợi chặng đang chạy xong |
| `Không chạy được claude CLI` | Cài và đăng nhập Claude Code CLI; kiểm tra `claude` chạy được trong terminal |
| Cổng 6688 bị chiếm | `PORT=6689 npm start` (app tự thử cổng kế tiếp) |

## Giới hạn hiện tại

- Mỗi báo cáo là **1 bảng** dạng kỳ nằm ngang (năm/quý) hoặc xoay dọc; chưa đọc báo cáo PDF scan.
- Nhận diện dòng chuẩn dựa trên **tên chỉ tiêu tiếng Việt/Anh phổ biến**; tên lạ → đổi tên trong lưới.
- Số ngày/kỳ = 360 (năm) hoặc 90 (quý) như Excel mẫu; chưa có chuẩn ngành để so sánh.
- Chưa có Z-score, RSST accruals (cần giá thị trường/dữ liệu bổ sung); phần "Non-Financial" của sheet FSR không áp dụng.
- Các lần chạy cũ (luồng Power BI) vẫn nằm trong `output/` nhưng không hiện trong giao diện mới.
