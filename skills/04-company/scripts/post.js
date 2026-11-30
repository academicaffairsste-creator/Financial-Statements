// Chạy SAU model: kiểm tra hồ sơ công ty có đủ các mục bắt buộc, lưu bản company-profile.md để các chặng sau dùng lại.
const fs = require('fs');
const path = require('path');
const stageDir = process.argv[3];
const f = path.join(stageDir, 'result.md');
const text = fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : '';
if (!text.trim()) { console.error('result.md trống — model không trả nội dung.'); process.exit(3); }
const need = [/tổng quan|hồ sơ/i, /mô hình|hoạt động|kinh doanh/i, /câu hỏi/i, /giả định|thiếu thông tin/i];
const miss = need.map((re, i) => (re.test(text) ? null : ['Tổng quan', 'Mô hình kinh doanh', 'Câu hỏi phân tích', 'Giả định'][i])).filter(Boolean);
fs.writeFileSync(path.join(stageDir, 'company-profile.md'), text, 'utf8');
if (miss.length) { fs.appendFileSync(f, '\n\n> ⚠ Kiểm tra tự động: có thể thiếu mục: ' + miss.join(', ') + '.\n'); console.log('Thiếu mục: ' + miss.join(', ')); }
else console.log('Hồ sơ công ty đủ các mục bắt buộc; đã lưu company-profile.md');
