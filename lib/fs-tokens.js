'use strict';
/**
 * Thay "token số" trong văn bản của model bằng số do CODE tính — model không tự gõ số.
 *   {M12}            giá trị kỳ cuối của chỉ số M12        → "12,3% (M12)"
 *   {M12@2015}       giá trị kỳ 2015
 *   {M12:prev}       giá trị kỳ liền trước kỳ cuối;  {M12:delta} chênh lệch;  {M12:deltapct} % thay đổi;  {M12:first} kỳ đầu
 *   {bs.ta} {pnl.ni@2018} {cf.cfo}   số gốc của dòng chuẩn trong báo cáo (kèm đơn vị tiền)
 * Token không giải được → "[không có số liệu]" và được ghi vào danh sách cảnh báo.
 */
const { fmtVal } = require('./fs-calc.js');

const RE = /\{\s*((?:M\d+)|(?:(?:bs|pnl|cf)\.[a-z_]+))\s*(?:@\s*([^:}\s]+))?\s*(?::\s*(prev|delta|deltapct|first))?\s*\}/gi;

function fmtMoney(v, unit) {
  if (v == null) return null;
  const s = Math.abs(v) >= 100 ? Math.round(v).toLocaleString('vi-VN') : v.toLocaleString('vi-VN', { maximumFractionDigits: 2 });
  return s + (unit ? ' ' + unit : '');
}

function resolve(text, calc) {
  const bad = []; const used = new Set(); const periods = calc.periods;
  const byCode = {}; for (const r of calc.ratios) byCode[r.code.toUpperCase()] = r;
  const lastIdx = (arr) => { for (let i = arr.length - 1; i >= 0; i--) if (arr[i] != null) return i; return -1; };
  const out = String(text || '').replace(RE, (m, id, at, mode) => {
    const token = m;
    let arr, fmt = 'money', code = '';
    if (/^M\d+$/i.test(id)) { const r = byCode[id.toUpperCase()]; if (!r || !r.available) { bad.push(token); return '[không có số liệu]'; } arr = r.values; fmt = r.fmt; code = r.code; used.add(r.code); }
    else { const [k, key] = id.toLowerCase().split('.'); arr = calc.base[k] && calc.base[k][key]; if (!arr) { bad.push(token); return '[không có số liệu]'; } }
    let i;
    if (at) { i = periods.findIndex((p) => String(p) === String(at)); if (i < 0) { bad.push(token); return '[không có số liệu]'; } }
    else if (mode === 'first') i = arr.findIndex((v) => v != null);
    else i = lastIdx(arr);
    if (i < 0 || arr[i] == null) { bad.push(token); return '[không có số liệu]'; }
    let v = arr[i];
    if (mode === 'prev' || mode === 'delta' || mode === 'deltapct') {
      let j = -1; for (let q = i - 1; q >= 0; q--) if (arr[q] != null) { j = q; break; }
      if (j < 0) { bad.push(token); return '[không có số liệu]'; }
      if (mode === 'prev') v = arr[j]; else if (mode === 'delta') v = arr[i] - arr[j];
      else { if (arr[j] === 0) { bad.push(token); return '[không có số liệu]'; } return (((arr[i] - arr[j]) / Math.abs(arr[j])) * 100).toLocaleString('vi-VN', { maximumFractionDigits: 1, minimumFractionDigits: 1 }) + '%' + (code ? ` (${code})` : ''); }
    }
    if (mode === 'delta' && fmt === 'pct') return (v * 100).toLocaleString('vi-VN', { maximumFractionDigits: 1, minimumFractionDigits: 1, signDisplay: 'exceptZero' }) + ' điểm %' + (code ? ` (${code})` : '');
    const s = fmt === 'money' ? fmtMoney(v, calc.unit) : fmtVal(v, fmt);
    return s + (code ? ` (${code})` : '');
  });
  return { text: out, bad: [...new Set(bad)], used: [...used] };
}

/** Tìm mọi mã M# được nhắc (dạng trần "M12" hoặc token) để kiểm tra có tồn tại không */
function citedCodes(text) { return [...new Set((String(text || '').match(/\bM\d{1,3}\b/g) || []))]; }

module.exports = { resolve, citedCodes, fmtMoney, RE };
