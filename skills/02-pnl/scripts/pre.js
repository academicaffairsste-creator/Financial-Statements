// Chạy TRƯỚC model (server tự gọi): kiểm tra dữ liệu + tính chỉ số bằng code → stdout đưa vào prompt.
const path = require('path');
const ROOT = process.env.BIE_ROOT || path.resolve(__dirname, '..', '..', '..');
require(path.join(ROOT, 'lib', 'fs-stage.js')).pre('pnl', process.argv[2], process.argv[3]);
