'use strict';
/**
 * Kiểm tra dữ liệu báo cáo tài chính sau khi đọc: thiếu / sai / lệch.
 * Mỗi cảnh báo: { id, sev: 'error'|'warn'|'info', code, kind, msg, hint, cells: [{kind,row,col}] }
 * cells trỏ tới ô cần sửa (row = chỉ số dòng trong statement.rows, col = chỉ số kỳ) để giao diện tô sáng và cho sửa trực tiếp.
 */
const F = require('./fs-parse.js');

const KIND_NAME = { bs: 'Balance Sheet', cf: 'Cash Flow', pnl: 'P&L' };
const tolOf = (ref) => Math.max(3, Math.abs(ref || 0) * 0.0005);   // làm tròn Excel: lệch vài đơn vị vẫn chấp nhận
const ab = Math.abs;
const nv = (v) => (typeof v === 'number' ? v : null);
function fmtN(n) { return Math.abs(n) >= 1000 ? Math.round(n).toLocaleString('vi-VN') : String(Math.round(n * 100) / 100); }

function withMap(st) { return { ...st, map: F.mapKeys(st.kind, st.rows) }; }

function validateOne(st, ctx) {
  const kind = st.kind, issues = []; let seq = 0;
  const add = (sev, code, msg, cells, hint) => issues.push({ id: `${kind}-${code}-${seq++}`, sev, code, kind, msg, hint: hint || '', cells: (cells || []).map((c) => ({ kind, ...c })) });
  const rows = st.rows, per = st.periods, map = st.map, nP = per.length;
  const val = (k, c) => (map[k] == null ? null : nv(rows[map[k]].values[c]));
  const lab = (k) => F.NAMES[kind][k] || k;
  const label = (c) => per[c].label;

  // ---- chung ----
  if (!nP) add('error', 'no-period', 'Không có kỳ nào (cột năm/quý).', [], 'Kiểm tra bảng đã chọn có hàng tiêu đề năm (2019, 2020…).');
  if (!rows.length) add('error', 'no-rows', 'Bảng không có dòng chỉ tiêu nào.', []);
  rows.forEach((r, i) => r.values.forEach((v, c) => { if (v && typeof v === 'object') add('error', 'not-number', `Ô "${r.label}" · ${label(c)} không phải số ("${v.raw}").`, [{ row: i, col: c }], 'Sửa thành số (không kèm chữ); để trống nếu không có dữ liệu.'); }));
  for (let c = 0; c < nP; c++) if (rows.every((r) => nv(r.values[c]) == null)) add('error', 'empty-period', `Kỳ ${label(c)} không có số liệu nào.`, [], 'Xóa cột kỳ này hoặc bổ sung số liệu.');
  const seen = {}; per.forEach((p, c) => { if (seen[p.label] != null) add('error', 'dup-period', `Kỳ "${p.label}" bị lặp.`, [], 'Đổi tên hoặc xóa cột trùng.'); seen[p.label] = c; });
  const ys = per.map((p) => p.year).filter(Boolean);
  if (ys.length === nP && nP > 1) {
    if (ys.some((y, i) => i && y < ys[i - 1])) add('warn', 'order', 'Các kỳ không xếp theo thứ tự tăng dần.', [], 'Cột kỳ nên chạy từ cũ → mới; kết quả tăng trưởng/bình quân có thể sai.');
    const gi = ys.findIndex((y, i) => i && y - ys[i - 1] > 1); if (gi > 0) add('warn', 'gap', `Thiếu kỳ giữa ${ys[gi - 1]} và ${ys[gi]}.`, [], 'Chỉ số tăng trưởng và số dư bình quân sẽ so sánh các kỳ không liền kề.');
  }
  const dupK = {}; rows.forEach((r, i) => { if (r.heading) return; const k = F.key(r.label); if (k) (dupK[k] = dupK[k] || []).push(i); });
  for (const ix of Object.values(dupK)) {
    if (ix.length < 2) continue;
    const m2 = F.mapKeys(kind, ix.map((i) => rows[i])); if (!Object.keys(m2).length) continue;   // chỉ cảnh báo trùng với các chỉ tiêu chuẩn
    add('warn', 'dup-row', `Chỉ tiêu "${rows[ix[0]].label}" xuất hiện ${ix.length} lần.`, ix.map((row) => ({ row, col: 0 })), 'Giữ một dòng, xóa dòng còn lại.');
  }
  rows.forEach((r, i) => { if (r.label === '(chưa đặt tên)') add('warn', 'no-label', 'Có dòng số liệu chưa có tên chỉ tiêu.', [{ row: i, col: 0 }], 'Đặt tên cho dòng.'); });
  if (!st.unit) add('warn', 'no-unit', 'Chưa thấy đơn vị tính (triệu VNĐ, tỷ đồng…).', [], 'Điền đơn vị ở ô "Đơn vị" phía trên bảng; báo cáo cần ghi rõ đơn vị.');

  // ---- dòng chuẩn bắt buộc ----
  for (const k of F.REQUIRED[kind]) {
    if (map[k] == null) { add('error', 'missing-item', `Không tìm thấy dòng "${lab(k)}".`, [], 'Đổi tên một dòng cho đúng, hoặc thêm dòng này — công thức cần nó.'); continue; }
    const miss = []; per.forEach((p, c) => { if (nv(rows[map[k]].values[c]) == null) miss.push(c); });
    if (miss.length && miss.length < nP) add('warn', 'missing-value', `"${lab(k)}" thiếu số ở ${miss.length > 4 ? miss.length + ' kỳ' : miss.map(label).join(', ')}.`, miss.slice(0, 8).map((col) => ({ row: map[k], col })), 'Bổ sung số liệu; ô trống làm các chỉ số liên quan không tính được.');
  }

  // ---- đối chiếu số học ----
  const cmp = (code, sev, msg, keys, c, a, b, hint) => {
    if (a == null || b == null) return;
    if (ab(a - b) > tolOf(Math.max(ab(a), ab(b)))) add(sev, code, `${label(c)}: ${msg} (${fmtN(a)} ≠ ${fmtN(b)}, lệch ${fmtN(a - b)}).`, keys.filter((k) => map[k] != null).map((k) => ({ row: map[k], col: c })), hint);
  };
  for (let c = 0; c < nP; c++) {
    if (kind === 'bs') {
      cmp('ta-split', 'error', 'Tổng tài sản ≠ Tài sản ngắn hạn + Tài sản dài hạn', ['ta', 'ca', 'nca'], c, val('ta', c), val('ca', c) != null && val('nca', c) != null ? val('ca', c) + val('nca', c) : null, 'Kiểm tra 3 ô này, thường là nhập sai một số.');
      cmp('balance', 'error', 'Tổng tài sản ≠ Tổng nguồn vốn', ['ta', 'tle'], c, val('ta', c), val('tle', c), 'Bảng cân đối phải cân: Tài sản = Nợ phải trả + Vốn chủ sở hữu.');
      cmp('tle-split', 'error', 'Tổng nguồn vốn ≠ Nợ phải trả + Vốn chủ sở hữu (+ Lợi ích CĐ thiểu số)', ['tle', 'tl', 'eq', 'mi'], c, val('tle', c), val('tl', c) != null && val('eq', c) != null ? val('tl', c) + val('eq', c) + (val('mi', c) || 0) : null, 'Kiểm tra nợ phải trả và vốn chủ sở hữu.');
      cmp('tl-split', 'warn', 'Nợ phải trả ≠ Nợ ngắn hạn + Nợ dài hạn', ['tl', 'cl', 'ltl'], c, val('tl', c), val('cl', c) != null && val('ltl', c) != null ? val('cl', c) + val('ltl', c) : null, 'Kiểm tra nợ ngắn hạn / dài hạn.');
      const parts = ['cash', 'sti', 'ar', 'inv'].map((k) => val(k, c) || 0).reduce((a, b) => a + b, 0);
      if (val('ca', c) != null && parts - val('ca', c) > tolOf(val('ca', c))) add('warn', 'ca-parts', `${label(c)}: Tiền + Đầu tư NH + Phải thu + Tồn kho (${fmtN(parts)}) lớn hơn Tài sản ngắn hạn (${fmtN(val('ca', c))}).`, ['cash', 'sti', 'ar', 'inv', 'ca'].filter((k) => map[k] != null).map((k) => ({ row: map[k], col: c })), 'Thành phần không thể vượt tổng.');
      if (val('cash', c) != null && val('cash', c) < 0) add('error', 'neg-cash', `${label(c)}: Tiền và tương đương tiền âm (${fmtN(val('cash', c))}).`, [{ row: map.cash, col: c }], 'Tiền không thể âm — kiểm tra dấu.');
      if (val('ta', c) != null && val('ta', c) <= 0) add('error', 'neg-ta', `${label(c)}: Tổng tài sản ≤ 0.`, [{ row: map.ta, col: c }]);
      if (val('inv', c) != null && val('inv', c) < 0) add('warn', 'neg-inv', `${label(c)}: Hàng tồn kho âm.`, [{ row: map.inv, col: c }], 'Kiểm tra dấu (dự phòng giảm giá nên nằm ở dòng riêng).');
      if (val('eq', c) != null && val('eq', c) < 0) add('info', 'neg-eq', `${label(c)}: Vốn chủ sở hữu âm — doanh nghiệp đang âm vốn.`, [{ row: map.eq, col: c }], 'Nếu đúng thực tế thì giữ nguyên.');
      if (val('ppe', c) != null && val('nca', c) != null && val('ppe', c) - val('nca', c) > tolOf(val('nca', c))) add('warn', 'ppe-gt-nca', `${label(c)}: Tài sản cố định lớn hơn Tài sản dài hạn.`, [{ row: map.ppe, col: c }, { row: map.nca, col: c }]);
    }
    if (kind === 'pnl') {
      const rev = val('rev', c), ded = val('ded', c), nrev = val('nrev', c), cogs = val('cogs', c), gp = val('gp', c);
      cmp('nrev', 'error', 'Doanh số thuần ≠ Doanh số − Các khoản giảm trừ', ['nrev', 'rev', 'ded'], c, nrev, rev != null ? rev - ab(ded || 0) : null, 'Kiểm tra doanh số và các khoản giảm trừ.');
      cmp('gp', 'error', 'Lãi gộp ≠ Doanh số thuần − Giá vốn', ['gp', 'nrev', 'cogs'], c, gp, nrev != null && cogs != null ? nrev - ab(cogs) : null, 'Kiểm tra giá vốn hàng bán và dấu của chi phí.');
      const opCalc = gp != null ? gp + (val('fin_inc', c) || 0) - ab(val('fin_exp', c) || 0) - ab(val('sell', c) || 0) - ab(val('admin', c) || 0) : null;
      cmp('op', 'warn', 'Lãi HĐKD ≠ Lãi gộp + Thu nhập TC − Chi phí TC − Chi phí BH − Chi phí QLDN', ['op', 'gp', 'fin_inc', 'fin_exp', 'sell', 'admin'], c, val('op', c), val('op', c) != null ? opCalc : null, 'Có thể còn khoản mục khác — nếu đúng thực tế thì bỏ qua.');
      cmp('ebt', 'warn', 'Lãi trước thuế ≠ Lãi HĐKD + Thu nhập khác ròng', ['ebt', 'op', 'oth_net'], c, val('ebt', c), val('op', c) != null && val('oth_net', c) != null ? val('op', c) + val('oth_net', c) : null, 'Kiểm tra thu nhập khác và lãi/lỗ công ty liên doanh.');
      cmp('ni', 'error', 'Lãi sau thuế ≠ Lãi trước thuế − Chi phí thuế TNDN', ['ni', 'ebt', 'tax'], c, val('ni', c), val('ebt', c) != null && val('tax', c) != null ? val('ebt', c) - ab(val('tax', c)) : null, 'Kiểm tra chi phí thuế.');
      if (rev != null && rev <= 0) add('error', 'neg-rev', `${label(c)}: Doanh số ≤ 0.`, [{ row: map.rev, col: c }]);
      if (nrev != null && gp != null && gp > nrev + tolOf(nrev)) add('error', 'gp-gt-rev', `${label(c)}: Lãi gộp lớn hơn doanh số thuần.`, [{ row: map.gp, col: c }, { row: map.nrev, col: c }]);
      if (val('fin_exp', c) != null && val('int', c) != null && ab(val('int', c)) > ab(val('fin_exp', c)) + tolOf(val('fin_exp', c))) add('warn', 'int-gt-finexp', `${label(c)}: Chi phí lãi vay lớn hơn chi phí tài chính.`, [{ row: map.int, col: c }, { row: map.fin_exp, col: c }]);
    }
    if (kind === 'cf') {
      const cfo = val('cfo', c), cfi = val('cfi', c), cff = val('cff', c);
      const sum3 = cfo != null && cfi != null && cff != null ? cfo + cfi + cff : null;
      const net = val('net', c) != null ? val('net', c) : sum3;
      cmp('net', 'error', 'Lưu chuyển thuần ≠ CFO + CFI + CFF', ['net', 'cfo', 'cfi', 'cff'], c, val('net', c), sum3, 'Kiểm tra 3 dòng lưu chuyển tiền từ HĐKD, đầu tư, tài chính.');
      if (val('begin', c) != null && net != null) cmp('end', 'error', 'Tiền đầu kỳ + Lưu chuyển thuần (+ chênh lệch tỷ giá) ≠ Tiền cuối kỳ', ['end', 'begin', 'net', 'fx'], c, val('end', c), val('begin', c) + net + (val('fx', c) || 0), 'Kiểm tra tiền đầu kỳ, lưu chuyển thuần và tiền cuối kỳ.');
      if (c > 0 && val('begin', c) != null && val('end', c - 1) != null) cmp('continuity', 'warn', 'Tiền đầu kỳ ≠ Tiền cuối kỳ của kỳ trước', ['begin'], c, val('begin', c), val('end', c - 1), 'Số dư đầu kỳ phải khớp số dư cuối kỳ trước.');
    }
  }

  // ---- đối chiếu chéo giữa các báo cáo ----
  const O = ctx || {};
  const find = (o, p) => o.periods.findIndex((x) => x.label === p.label || (x.year && x.year === p.year));
  if (kind === 'cf' && O.bs && map.end != null) {
    per.forEach((p, c) => {
      const j = find(O.bs, p); if (j < 0 || O.bs.map.cash == null) return;
      const a = nv(rows[map.end].values[c]), b = nv(O.bs.rows[O.bs.map.cash].values[j]);
      if (a != null && b != null && ab(a - b) > tolOf(Math.max(ab(a), ab(b)))) add('error', 'cash-tie', `${p.label}: Tiền cuối kỳ trên Cash Flow (${fmtN(a)}) ≠ Tiền và tương đương tiền trên Balance Sheet (${fmtN(b)}).`, [{ row: map.end, col: c }], 'Hai số này phải bằng nhau — sửa ở Cash Flow hoặc quay lại sửa Balance Sheet.');
    });
  }
  if (kind === 'pnl' && O.cf && map.ebt != null && O.cf.map.ebt != null) {
    per.forEach((p, c) => {
      const j = find(O.cf, p); if (j < 0) return;
      const a = nv(rows[map.ebt].values[c]), b = nv(O.cf.rows[O.cf.map.ebt].values[j]);
      if (a != null && b != null && ab(a - b) > tolOf(Math.max(ab(a), ab(b)))) add('warn', 'ebt-tie', `${p.label}: Lãi trước thuế trên P&L (${fmtN(a)}) ≠ Lãi trước thuế đầu Cash Flow (${fmtN(b)}).`, [{ row: map.ebt, col: c }], 'Hai số này thường bằng nhau.');
    });
  }
  for (const [k2, o] of Object.entries(O)) {
    if (!o || k2 === kind) continue;
    const miss = per.filter((p) => find(o, p) < 0).map((p) => p.label);
    if (miss.length) add('warn', 'period-mismatch', `${miss.length > 5 ? miss.length + ' kỳ' : 'Kỳ ' + miss.join(', ')} có ở ${KIND_NAME[kind]} nhưng không có ở ${KIND_NAME[k2]}.`, [], 'Ba báo cáo nên có cùng các kỳ; kỳ lệch sẽ bị bỏ khi tính chỉ số liên báo cáo (ROA, ROE, DuPont…).');
    if (st.unit && o.unit && F.norm(st.unit) !== F.norm(o.unit)) add('warn', 'unit-mismatch', `Đơn vị khác nhau: ${KIND_NAME[kind]} "${st.unit}" ≠ ${KIND_NAME[k2]} "${o.unit}".`, [], 'Ba báo cáo phải cùng đơn vị tính.');
  }
  return issues;
}

/** stmts: { bs?, cf?, pnl? } (mỗi cái có periods, rows). Trả { issues: {bs:[],cf:[],pnl:[]}, errors, warns } */
function validateAll(stmts) {
  const m = {}; for (const k of ['bs', 'cf', 'pnl']) if (stmts[k]) m[k] = withMap({ ...stmts[k], kind: k });
  const out = {}; let errors = 0, warns = 0;
  for (const k of Object.keys(m)) {
    const others = {}; for (const k2 of Object.keys(m)) if (k2 !== k) others[k2] = m[k2];
    out[k] = validateOne(m[k], others); errors += out[k].filter((i) => i.sev === 'error').length; warns += out[k].filter((i) => i.sev === 'warn').length;
  }
  return { issues: out, errors, warns };
}
module.exports = { validateAll, validateOne, withMap, KIND_NAME, tolOf };
