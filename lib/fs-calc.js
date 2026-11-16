'use strict';
/**
 * Tính chỉ số tài chính bằng CODE (không để model tự tính) — công thức bám theo file Excel mẫu
 * (sheet Ratio, Dupont, FS, FSR trong "Financial Statements 1.xlsx").
 * Số dư bình quân (bq) = (số dư kỳ này + số dư kỳ trước) / 2 → kỳ đầu tiên không tính được (null).
 * Số ngày trong kỳ: 360 (dữ liệu năm) — như file Excel mẫu.
 */
const F = require('./fs-parse.js');

const nv = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const ab = (v) => (v == null ? null : Math.abs(v));
const div = (a, b) => (a == null || b == null || b === 0 ? null : a / b);
const sub = (a, b) => (a == null || b == null ? null : a - b);
const add = (...x) => (x.some((v) => v == null) ? null : x.reduce((p, c) => p + c, 0));
const mul = (...x) => (x.some((v) => v == null) ? null : x.reduce((p, c) => p * c, 1));

/** Ghép 3 báo cáo theo nhãn kỳ → các chuỗi cùng độ dài. */
function align(stmts) {
  const labels = []; const seen = new Set();
  for (const k of ['bs', 'pnl', 'cf']) for (const p of (stmts[k] ? stmts[k].periods : [])) if (!seen.has(p.label)) { seen.add(p.label); labels.push(p); }
  labels.sort((a, b) => (a.year || 0) - (b.year || 0));
  const S = { bs: {}, pnl: {}, cf: {} }; const info = { missing: {} };
  for (const k of ['bs', 'pnl', 'cf']) {
    const st = stmts[k]; if (!st) continue; const map = st.map || F.mapKeys(k, st.rows);
    for (const key of Object.keys(map)) {
      const row = st.rows[map[key]];
      S[k][key] = labels.map((p) => { const j = st.periods.findIndex((x) => x.label === p.label || (x.year && x.year === p.year)); return j < 0 ? null : nv(row.values[j]); });
    }
  }
  return { periods: labels, S };
}

function compute(stmts, company) {
  const { periods, S } = align(stmts); const n = periods.length;
  const unit = (stmts.bs && stmts.bs.unit) || (stmts.pnl && stmts.pnl.unit) || (stmts.cf && stmts.cf.unit) || '';
  const quarterly = periods.some((p) => /q[1-4]|quy/i.test(String(p.label))); const DAYS = quarterly ? 90 : 360;
  const g = (k, key) => (S[k][key] || Array(n).fill(null));
  const idx = [...Array(n).keys()];
  const BS = (k) => g('bs', k), PL = (k) => g('pnl', k), CF = (k) => g('cf', k);
  const avg = (arr) => idx.map((i) => (i === 0 ? null : arr[i] == null || arr[i - 1] == null ? null : (arr[i] + arr[i - 1]) / 2));
  const map2 = (f) => idx.map((i) => f(i));
  const growth = (arr) => idx.map((i) => (i === 0 ? null : div(sub(arr[i], arr[i - 1]), ab(arr[i - 1]))));

  // dữ liệu nền
  const ca = BS('ca'), cl = BS('cl'), ta = BS('ta'), tl = BS('tl'), tle = BS('tle'), eq = BS('eq'), ar = BS('ar'), inv = BS('inv'), cash = BS('cash'), ppe = BS('ppe'), nca = BS('nca');
  const std = BS('std'), ltd = BS('ltd'), re = BS('re');
  const rev = PL('rev'), nrev = PL('nrev').some((v) => v != null) ? PL('nrev') : rev, cogs = PL('cogs'), gp = PL('gp'), intr = PL('int'), ebt = PL('ebt'), ni = PL('ni'), eps = PL('eps'), tax = PL('tax');
  const cfo = CF('cfo'), cfi = CF('cfi'), cff = CF('cff'), capex = CF('capex'), capexSale = CF('capex_sale');
  const ebit = map2((i) => (ebt[i] == null || intr[i] == null ? null : ebt[i] + ab(intr[i])));
  const avgTA = avg(ta), avgEq = avg(eq), avgAR = avg(ar), avgInv = avg(inv);
  const netCapex = map2((i) => (capex[i] == null && capexSale[i] == null ? null : ab((capex[i] || 0) + (capexSale[i] || 0))));
  const fcf = map2((i) => (cfo[i] == null || netCapex[i] == null ? null : cfo[i] - netCapex[i]));
  const cum = (arr) => { let s = 0, any = false; return arr.map((v) => { if (v == null) return any ? s : null; s += v; any = true; return s; }); };
  const arT = map2((i) => div(nrev[i], avgAR[i])), invT = map2((i) => div(ab(cogs[i]), avgInv[i]));
  const npm = map2((i) => div(ni[i], nrev[i])), at = map2((i) => div(nrev[i], avgTA[i])), em = map2((i) => div(avgTA[i], avgEq[i]));

  const R = []; const def = (id, group, name, formula, fmt, values, needs, better = 'up') => R.push({ id, group, name, formula, fmt, values, needs, better });
  // ---- Thanh khoản (sheet Ratio) ----
  def('nwc', 'Thanh khoản', 'Vốn lưu động ròng (NWC)', 'Tài sản ngắn hạn − Nợ ngắn hạn', 'money', map2((i) => sub(ca[i], cl[i])), ['bs']);
  def('current_ratio', 'Thanh khoản', 'Hệ số thanh toán hiện hành', 'Tài sản ngắn hạn / Nợ ngắn hạn', 'x', map2((i) => div(ca[i], cl[i])), ['bs']);
  def('interest_cover', 'Thanh khoản', 'Hệ số thanh toán lãi vay', '(Lãi trước thuế + |Chi phí lãi vay|) / |Chi phí lãi vay|  [= EBIT / Lãi vay]', 'x', map2((i) => div(ebit[i], ab(intr[i]))), ['pnl']);
  // ---- Hiệu quả hoạt động ----
  def('ar_turn', 'Hiệu quả hoạt động', 'Vòng quay các khoản phải thu', 'Doanh số thuần / Phải thu bình quân', 'x', arT, ['pnl', 'bs']);
  def('dso', 'Hiệu quả hoạt động', 'Kỳ thu tiền bình quân (ngày)', `${DAYS} / Vòng quay phải thu`, 'days', map2((i) => div(DAYS, arT[i])), ['pnl', 'bs'], 'down');
  def('inv_turn', 'Hiệu quả hoạt động', 'Vòng quay hàng tồn kho', '|Giá vốn hàng bán| / Hàng tồn kho bình quân', 'x', invT, ['pnl', 'bs']);
  def('dio', 'Hiệu quả hoạt động', 'Số ngày 1 vòng quay hàng tồn kho (ngày)', `${DAYS} / Vòng quay hàng tồn kho`, 'days', map2((i) => div(DAYS, invT[i])), ['pnl', 'bs'], 'down');
  def('asset_turn', 'Hiệu quả hoạt động', 'Vòng quay tổng tài sản', 'Doanh số thuần / Tổng tài sản bình quân', 'x', at, ['pnl', 'bs']);
  // ---- Đòn bẩy ----
  def('debt_ratio', 'Đòn bẩy tài chính', 'Hệ số nợ', 'Nợ phải trả / Tổng nguồn vốn', 'pct', map2((i) => div(tl[i], tle[i] != null ? tle[i] : ta[i])), ['bs'], 'down');
  def('debt_to_assets', 'Đòn bẩy tài chính', 'Vay (ngắn + dài hạn) / Tổng tài sản', '(Vay ngắn hạn + Vay dài hạn) / Tổng tài sản', 'pct', map2((i) => (std[i] == null && ltd[i] == null ? null : div((std[i] || 0) + (ltd[i] || 0), ta[i]))), ['bs'], 'down');
  def('debt_to_equity', 'Đòn bẩy tài chính', 'Vay (ngắn + dài hạn) / Vốn chủ sở hữu', '(Vay ngắn hạn + Vay dài hạn) / Vốn chủ sở hữu', 'x', map2((i) => (std[i] == null && ltd[i] == null ? null : div((std[i] || 0) + (ltd[i] || 0), eq[i]))), ['bs'], 'down');
  // ---- Sinh lời ----
  def('gross_margin', 'Khả năng sinh lời', 'Tỷ suất lợi nhuận gộp', 'Lãi gộp / Doanh số thuần', 'pct', map2((i) => div(gp[i], nrev[i])), ['pnl']);
  def('op_margin', 'Khả năng sinh lời', 'Biên EBIT', 'EBIT / Doanh số thuần', 'pct', map2((i) => div(ebit[i], nrev[i])), ['pnl']);
  def('ros', 'Khả năng sinh lời', 'Tỷ suất lợi nhuận trên doanh thu (ROS)', 'Lãi sau thuế / Doanh số thuần', 'pct', npm, ['pnl']);
  def('roa', 'Khả năng sinh lời', 'ROA', 'Lãi sau thuế / Tổng tài sản bình quân', 'pct', map2((i) => div(ni[i], avgTA[i])), ['pnl', 'bs']);
  def('roe', 'Khả năng sinh lời', 'ROE', 'Lãi sau thuế / Vốn chủ sở hữu bình quân', 'pct', map2((i) => div(ni[i], avgEq[i])), ['pnl', 'bs']);
  def('eps', 'Khả năng sinh lời', 'EPS (lãi cơ bản trên cổ phiếu)', 'Lấy từ báo cáo KQKD', 'money', eps, ['pnl']);
  def('tax_rate', 'Khả năng sinh lời', 'Thuế suất thực tế', '|Chi phí thuế TNDN| / Lãi trước thuế', 'pct', map2((i) => div(ab(tax[i]), ebt[i])), ['pnl'], 'none');
  // ---- Dòng tiền ----
  def('cfo_to_rev', 'Dòng tiền', 'Dòng tiền thuần từ HĐKD / Doanh thu thuần', 'CFO / Doanh số thuần', 'pct', map2((i) => div(cfo[i], nrev[i])), ['cf', 'pnl']);
  def('fcf', 'Dòng tiền', 'Dòng tiền tự do (FCF)', 'CFO − |Capex ròng| (Tiền mua TSCĐ + Tiền thu thanh lý TSCĐ)', 'money', fcf, ['cf']);
  def('fcf_rate', 'Dòng tiền', 'Tỷ suất dòng tiền tự do', 'FCF / CFO', 'pct', map2((i) => div(fcf[i], cfo[i])), ['cf']);
  def('cash_conversion', 'Dòng tiền', 'Chuyển đổi lợi nhuận thành tiền', 'CFO / Lãi sau thuế', 'x', map2((i) => div(cfo[i], ni[i])), ['cf', 'pnl']);
  def('cum_cfo', 'Dòng tiền', 'Cộng dồn CFO', 'Tổng lũy kế lưu chuyển tiền từ HĐKD', 'money', cum(cfo), ['cf'], 'none');
  def('cum_cfi', 'Dòng tiền', 'Cộng dồn CFI', 'Tổng lũy kế lưu chuyển tiền từ HĐ đầu tư', 'money', cum(cfi), ['cf'], 'none');
  def('cum_cff', 'Dòng tiền', 'Cộng dồn CFF', 'Tổng lũy kế lưu chuyển tiền từ HĐ tài chính', 'money', cum(cff), ['cf'], 'none');
  // ---- Tăng trưởng ----
  def('g_rev', 'Tăng trưởng', 'Tăng trưởng doanh số thuần', '(Doanh số kỳ này / kỳ trước) − 1', 'pct', growth(nrev), ['pnl']);
  def('g_ni', 'Tăng trưởng', 'Tăng trưởng lãi sau thuế', '(Lãi sau thuế kỳ này / kỳ trước) − 1', 'pct', growth(ni), ['pnl']);
  def('g_ta', 'Tăng trưởng', 'Tăng trưởng tổng tài sản', '(Tổng tài sản kỳ này / kỳ trước) − 1', 'pct', growth(ta), ['bs']);
  // ---- Cơ cấu & chất lượng (sheet FSR) ----
  def('ca_ta', 'Cơ cấu & chất lượng', 'Tài sản ngắn hạn / Tổng tài sản', 'Tài sản ngắn hạn / Tổng tài sản', 'pct', map2((i) => div(ca[i], ta[i])), ['bs'], 'none');
  def('ppe_ta', 'Cơ cấu & chất lượng', 'Tài sản cố định / Tổng tài sản', 'Tài sản cố định / Tổng tài sản', 'pct', map2((i) => div(ppe[i], ta[i])), ['bs'], 'none');
  def('ar_sales', 'Cơ cấu & chất lượng', 'Phải thu / Doanh số', 'Các khoản phải thu / Doanh số', 'pct', map2((i) => div(ar[i], rev[i] != null ? rev[i] : nrev[i])), ['bs', 'pnl'], 'down');
  def('inv_sales', 'Cơ cấu & chất lượng', 'Tồn kho / Doanh số', 'Hàng tồn kho / Doanh số', 'pct', map2((i) => div(inv[i], rev[i] != null ? rev[i] : nrev[i])), ['bs', 'pnl'], 'down');
  def('soft_assets', 'Cơ cấu & chất lượng', 'Tài sản "mềm" / Tổng tài sản', '(Tổng tài sản − Tiền − TSCĐ) / Tổng tài sản', 'pct', map2((i) => div(sub(sub(ta[i], cash[i]), ppe[i]), ta[i])), ['bs'], 'none');
  def('accruals', 'Cơ cấu & chất lượng', 'Dồn tích / Tổng tài sản', '(Lãi sau thuế − CFO) / Tổng tài sản', 'pct', map2((i) => div(sub(ni[i], cfo[i]), ta[i])), ['pnl', 'cf', 'bs'], 'down');
  // ---- DuPont ----
  def('dp_npm', 'DuPont 3 bước', 'Biên lợi nhuận ròng', 'Lãi sau thuế / Doanh số thuần', 'pct', npm, ['pnl']);
  def('dp_at', 'DuPont 3 bước', 'Vòng quay tài sản', 'Doanh số thuần / Tổng tài sản bq', 'x', at, ['pnl', 'bs']);
  def('dp_em', 'DuPont 3 bước', 'Đòn bẩy tài chính (Equity Multiplier)', 'Tổng tài sản bq / Vốn chủ sở hữu bq', 'x', em, ['bs'], 'none');
  def('dp_roe3', 'DuPont 3 bước', 'ROE (3 bước)', 'Biên LN ròng × Vòng quay TS × Đòn bẩy', 'pct', map2((i) => mul(npm[i], at[i], em[i])), ['pnl', 'bs']);
  def('dp_tax', 'DuPont 5 bước', 'Gánh nặng thuế (Tax Burden)', 'Lãi sau thuế / Lãi trước thuế', 'x', map2((i) => div(ni[i], ebt[i])), ['pnl']);
  def('dp_int', 'DuPont 5 bước', 'Gánh nặng lãi vay (Interest Burden)', 'Lãi trước thuế / EBIT', 'x', map2((i) => div(ebt[i], ebit[i])), ['pnl']);
  def('dp_ebitm', 'DuPont 5 bước', 'Biên EBIT', 'EBIT / Doanh số thuần', 'pct', map2((i) => div(ebit[i], nrev[i])), ['pnl']);
  def('dp_roe5', 'DuPont 5 bước', 'ROE (5 bước)', 'Tax × Interest × Biên EBIT × Vòng quay TS × Đòn bẩy', 'pct', map2((i) => mul(div(ni[i], ebt[i]), div(ebt[i], ebit[i]), div(ebit[i], nrev[i]), at[i], em[i])), ['pnl', 'bs']);

  // cổ phiếu (tuỳ chọn, từ thông tin công ty)
  const sh = Number(company && company.shares) || null, px = Number(company && company.sharePrice) || null;
  if (px && eps.some((v) => v != null)) def('pe', 'Định giá', 'P/E', 'Giá cổ phiếu / EPS (giá do người dùng nhập, áp cho kỳ cuối)', 'x', map2((i) => (i === n - 1 ? div(px, eps[i]) : null)), ['pnl'], 'none');
  if (px && sh && eq.some((v) => v != null)) def('pb', 'Định giá', 'P/B', 'Vốn hóa / Vốn chủ sở hữu (giá & số cổ phiếu do người dùng nhập, áp cho kỳ cuối)', 'x', map2((i) => (i === n - 1 ? div(px * sh, eq[i]) : null)), ['bs'], 'none');

  // đánh dấu thiếu dữ liệu đầu vào & tính kỳ cuối / kỳ trước
  const has = { bs: !!stmts.bs, pnl: !!stmts.pnl, cf: !!stmts.cf };
  R.forEach((r, k) => {
    r.code = 'M' + (k + 1);
    r.available = r.needs.every((x) => has[x]) && r.values.some((v) => v != null);
    let last = -1, prev = -1; for (let i = n - 1; i >= 0; i--) if (r.values[i] != null) { if (last < 0) last = i; else { prev = i; break; } }
    r.last = last >= 0 ? { period: periods[last].label, value: r.values[last] } : null;
    r.prev = prev >= 0 ? { period: periods[prev].label, value: r.values[prev] } : null;
    if (r.last && r.prev) { r.delta = r.last.value - r.prev.value; r.deltaPct = r.prev.value !== 0 ? r.delta / Math.abs(r.prev.value) : null; const up = r.delta > 0; r.trend = r.delta === 0 ? 'flat' : up ? 'up' : 'down'; r.favorable = r.better === 'none' ? null : (r.better === 'up') === up; }
  });
  // cơ cấu (common-size)
  const common = (kind, keys, base) => keys.filter((k) => (S[kind][k] || []).some((v) => v != null)).map((k) => ({ key: k, name: F.NAMES[kind][k], values: idx.map((i) => div(S[kind][k][i], base[i])) }));
  const bsCommon = stmts.bs ? common('bs', ['cash', 'sti', 'ar', 'inv', 'ca', 'ppe', 'nca', 'ta', 'std', 'cl', 'ltd', 'ltl', 'tl', 'capital', 're', 'eq'], ta) : [];
  const pnlCommon = stmts.pnl ? common('pnl', ['cogs', 'gp', 'fin_inc', 'fin_exp', 'sell', 'admin', 'op', 'ebt', 'ni'], nrev).map((x) => ({ ...x, values: x.values.map((v) => (v == null ? null : v)) })) : [];
  const base = { bs: {}, pnl: {}, cf: {} };
  for (const k of ['bs', 'pnl', 'cf']) for (const key of Object.keys(S[k])) base[k][key] = S[k][key];
  return { periods: periods.map((p) => p.label), unit, days: DAYS, company: company || {}, ratios: R, bsCommon, pnlCommon, base, has, quarterly };
}

// ---------- định dạng ----------
function fmtVal(v, fmt, unit) {
  if (v == null) return '—';
  if (fmt === 'pct') return (v * 100).toLocaleString('vi-VN', { maximumFractionDigits: 1, minimumFractionDigits: 1 }) + '%';
  if (fmt === 'x') return v.toLocaleString('vi-VN', { maximumFractionDigits: 2, minimumFractionDigits: 2 }) + 'x';
  if (fmt === 'days') return v.toLocaleString('vi-VN', { maximumFractionDigits: 0 }) + ' ngày';
  return Math.abs(v) >= 100 ? Math.round(v).toLocaleString('vi-VN') : v.toLocaleString('vi-VN', { maximumFractionDigits: 2 });
}

/** Markdown đưa vào prompt: bảng chỉ số kèm mã M# (model phải trích mã làm bằng chứng, không tự tính số). */
function toMarkdown(calc, groups) {
  const L = [`# SỐ LIỆU ĐÃ TÍNH BẰNG CODE (mã M# — chỉ trích dẫn, KHÔNG tự tính lại)`, `Đơn vị tiền: ${calc.unit || '(chưa rõ)'} · Số ngày/kỳ: ${calc.days} · Kỳ: ${calc.periods.join(', ')}`];
  const by = {}; for (const r of calc.ratios) if (r.available && (!groups || groups.includes(r.group))) (by[r.group] = by[r.group] || []).push(r);
  for (const [gname, list] of Object.entries(by)) {
    L.push(`\n## ${gname}`, `| Mã | Chỉ số | Công thức | ${calc.periods.join(' | ')} | Xu hướng kỳ cuối |`, `|---|---|---|${calc.periods.map(() => '---').join('|')}|---|`);
    for (const r of list) L.push(`| ${r.code} | ${r.name} | ${r.formula} | ${r.values.map((v) => fmtVal(v, r.fmt)).join(' | ')} | ${r.trend ? (r.trend === 'up' ? '↑' : r.trend === 'down' ? '↓' : '→') + (r.favorable === true ? ' (tốt)' : r.favorable === false ? ' (xấu)' : '') : '—'} |`);
  }
  const miss = calc.ratios.filter((r) => !r.available && (!groups || groups.includes(r.group))).map((r) => `${r.name} (cần ${r.needs.join('+')})`);
  if (miss.length) L.push(`\n## Chỉ số CHƯA tính được\n${miss.map((x) => '- ' + x).join('\n')}`);
  return L.join('\n');
}

module.exports = { compute, toMarkdown, fmtVal, align };
