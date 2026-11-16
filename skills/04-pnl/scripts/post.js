// Chạy SAU model: thay token {M#} bằng số thật, kiểm tra mã M# có tồn tại.
const path = require('path');
const ROOT = process.env.BIE_ROOT || path.resolve(__dirname, '..', '..', '..');
require(path.join(ROOT, 'lib', 'fs-stage.js')).post('pnl', process.argv[2], process.argv[3]);
