'use strict';
/** Lưu / nạp dữ liệu 3 báo cáo của một lần chạy: output/<run>/00-input/fs/{bs,cf,pnl}.json — dùng chung cho server và scripts của SKILL. */
const fs = require('fs');
const path = require('path');
const F = require('./fs-parse.js');
const V = require('./fs-validate.js');
const C = require('./fs-calc.js');

const KINDS = ['bs', 'cf', 'pnl'];
const KIND_NAME = V.KIND_NAME;
// Nhóm chỉ số mà từng chặng phân tích (chặng Báo cáo dùng tất cả)
const STAGE_GROUPS = {
  bs: ['Thanh khoản', 'Đòn bẩy tài chính', 'Cơ cấu & chất lượng'],
  cf: ['Dòng tiền'],
  pnl: ['Khả năng sinh lời', 'Hiệu quả hoạt động', 'Tăng trưởng', 'DuPont 3 bước', 'DuPont 5 bước', 'Định giá'],
};
const dirOf = (runDir) => path.join(runDir, '00-input', 'fs');
const fileOf = (runDir, kind) => path.join(dirOf(runDir), kind + '.json');
const rdJson = (p) => { try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch { return null; } };

function load(runDir) {
  const out = {};
  for (const k of KINDS) { const st = rdJson(fileOf(runDir, k)); if (st && Array.isArray(st.rows)) { st.kind = k; st.map = F.mapKeys(k, st.rows); out[k] = st; } }
  return out;
}
function save(runDir, kind, st) {
  fs.mkdirSync(dirOf(runDir), { recursive: true });
  const { map, ...rest } = st; fs.writeFileSync(fileOf(runDir, kind), JSON.stringify({ ...rest, kind }, null, 1), 'utf8');
}
function remove(runDir, kind) { fs.rmSync(fileOf(runDir, kind), { force: true }); }

/** Chuẩn hóa dữ liệu người dùng sửa tay (chuỗi → số / null / {raw}). */
function normalizeEdit(st) {
  const periods = (st.periods || []).map((p) => { const t = String(p.label ?? '').trim(); const pp = F.asPeriod(t) || F.asPeriod(Number(t)); return { label: t, year: pp ? pp.year : (Number.isFinite(p.year) ? p.year : undefined) }; });
  const rows = (st.rows || []).map((r) => {
    const label = String(r.label ?? '').replace(/\s+/g, ' ').trim() || '(chưa đặt tên)';
    const values = periods.map((_, c) => { const v = (r.values || [])[c]; if (v == null || (typeof v === 'string' && !v.trim())) return null; if (typeof v === 'object') return v.raw != null ? F.toNum(v.raw) === null || Number.isNaN(F.toNum(v.raw)) ? { raw: String(v.raw) } : F.toNum(v.raw) : null; const n = F.toNum(v); return Number.isNaN(n) ? { raw: String(v) } : n; });
    const has = values.some((v) => v != null);
    return { label, values, heading: !has, level: r.level ?? 1 };
  });
  return { ...st, periods, rows, unit: String(st.unit || '').trim(), edited: true, editedAt: new Date().toISOString() };
}

function validate(runDir) { const s = load(runDir); return { ...V.validateAll(s), stmts: s }; }
function compute(runDir, company) { return C.compute(load(runDir), company); }

/** Bảng chỉ tiêu chính (dòng đã nhận diện) dạng Markdown — để model thấy số gốc, không phải đoán */
function keyTableMd(st, kind) {
  const keys = Object.keys(st.map || {}); const rows = keys.map((k) => ({ k, r: st.rows[st.map[k]] })).sort((a, b) => st.map[a.k] - st.map[b.k]);
  const fmt = (v) => (typeof v === 'number' ? (Math.abs(v) >= 1000 ? Math.round(v).toLocaleString('vi-VN') : String(Math.round(v * 100) / 100)) : '—');
  return [`### ${KIND_NAME[kind]} — các chỉ tiêu chính (đơn vị: ${st.unit || 'chưa rõ'})`, `| Chỉ tiêu | ${st.periods.map((p) => p.label).join(' | ')} |`, `|---|${st.periods.map(() => '---').join('|')}|`,
    ...rows.map(({ r }) => `| ${r.label} | ${r.values.map(fmt).join(' | ')} |`)].join('\n');
}
module.exports = { KINDS, KIND_NAME, STAGE_GROUPS, load, save, remove, normalizeEdit, validate, compute, keyTableMd, dirOf, rdJson };
