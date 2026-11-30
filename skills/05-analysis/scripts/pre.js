// Chạy TRƯỚC model: gom 3 báo cáo, chấm nhóm chỉ số bằng code → tables.json + Markdown đưa vào prompt.
const path = require('path');
const ROOT = process.env.BIE_ROOT || path.resolve(__dirname, '..', '..', '..');
require(path.join(ROOT, 'lib', 'fs-stage.js')).preAnalysis(process.argv[2], process.argv[3]);
