// Chạy TRƯỚC model: gom số liệu 3 báo cáo (code tính) + danh mục biểu đồ → stdout đưa vào prompt.
const path = require('path');
const ROOT = process.env.BIE_ROOT || path.resolve(__dirname, '..', '..', '..');
require(path.join(ROOT, 'lib', 'fs-report.js')).pre('investor', process.argv[2], process.argv[3]);
