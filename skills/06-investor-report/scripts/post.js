// Chạy SAU model: thay token số trong report.json → dựng report.html, PDF và PowerPoint theo định dạng người dùng chọn.
const path = require('path');
const ROOT = process.env.BIE_ROOT || path.resolve(__dirname, '..', '..', '..');
require(path.join(ROOT, 'lib', 'fs-report.js')).post('investor', process.argv[2], process.argv[3]).catch((e) => { console.error(e.stack || e.message); process.exit(5); });
