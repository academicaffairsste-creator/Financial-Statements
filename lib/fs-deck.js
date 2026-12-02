'use strict';
/**
 * Bộ slide 16:9 cho báo cáo Nhà đầu tư — bố cục theo "documents/Red Modern Financial Annual Report Presentation.pdf"
 * (bìa gradient, Company Profile, 3 mục đích, 4 thẻ đánh số, trang biểu đồ + bảng cho từng báo cáo, Equity, luận điểm, trang kết),
 * nhưng dùng MÀU CỦA WEB (burgundy #75162D · gold #C9A24A · kem #FBF6E8), font Quicksand, biểu đồ theo IBCS
 * (không trục Y, không lưới, nhãn trực tiếp, gốc 0, thời gian nằm ngang, cầu nối thay cho biểu đồ tròn; xanh/đỏ chỉ cho chênh lệch).
 * Không giới hạn số trang: bảng dài tự tách sang trang tiếp.
 *
 * Toạ độ tính bằng px trên khung 1280×720 (= 13,333 × 7,5 in ở 96 dpi) → HTML/PDF và PowerPoint dùng chung bố cục.
 */
const C = require('./fs-calc.js');
const RT = require('./fs-rate.js');

const P = { ink: '#3B010B', acc: '#75162D', acc2: '#8E1F38', deep: '#560B18', gold: '#C9A24A', beige: '#F2D9A0', cream: '#F7EEDA', bg: '#FBF6E8', card: '#FFFFFF', mut: '#7A5A5E', line: '#E9DCC0', good: '#38A169', bad: '#E53E3E', na: '#9A8C8E' };
const SERIES = [P.ink, P.gold, '#A8324A', '#8C7B7D'];
const STACK = [P.ink, P.acc, P.gold, '#E3D3B0'];
const W = 1280, H = 720, IN = 96;
const F = 'Quicksand';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const lastN = (a, n) => a.slice(Math.max(0, a.length - n));
const clip = (s, n) => { s = String(s || ''); return s.length > n ? s.slice(0, n - 1) + '…' : s; };
const lum = (hex) => { const n = parseInt(hex.slice(1), 16); const f = (v) => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }; return .2126 * f(n >> 16) + .7152 * f((n >> 8) & 255) + .0722 * f(n & 255); };
const inkOn = (bg) => (lum(bg) > .45 ? P.ink : '#FFFFFF');
const pctTxt = (v) => (v == null ? '' : (v * 100).toLocaleString('vi-VN', { maximumFractionDigits: 1, minimumFractionDigits: 1, signDisplay: 'exceptZero' }) + '%');

// ---------- thang đơn vị cho số tiền (IBCS: đơn vị ghi ở phụ đề, không lặp trên nhãn) ----------
function scaleOf(values, unit) {
  const mx = Math.max(0, ...values.filter((v) => v != null).map((v) => Math.abs(v)));
  const k = mx >= 1e11 ? 1e9 : mx >= 1e8 ? 1e6 : mx >= 1e5 ? 1e3 : 1;
  return { k, note: 'Đơn vị: ' + (unit || '—') + (k > 1 ? ` (×${k.toLocaleString('vi-VN')})` : '') };
}
const money = (v, k) => (v == null ? '—' : C.fmtVal(v / k, 'money'));

// ======================================================================
// DỮ LIỆU CHO BỘ SLIDE (chỉ do code tính)
// ======================================================================
const PNL_ROWS = [['nrev', 'up'], ['cogs', 'cost'], ['gp', 'up'], ['sell', 'cost'], ['admin', 'cost'], ['fin_inc', 'up'], ['fin_exp', 'cost'], ['op', 'up'], ['ebt', 'up'], ['tax', 'none'], ['ni', 'up']];
const BS_ROWS = [['cash', 'none'], ['ar', 'none'], ['inv', 'none'], ['ca', 'none'], ['ppe', 'none'], ['ta', 'none'], ['cl', 'none'], ['ltl', 'none'], ['tl', 'none'], ['eq', 'up'], ['tle', 'none']];
const TOTAL_KEYS = new Set(['gp', 'ni', 'ta', 'tle', 'ca', 'tl', 'eq', 'op', 'ebt']);

function stmtRows(calc, kind, spec) {
  const NAMES = require('./fs-parse.js').NAMES[kind]; const B = calc.base[kind] || {}; const n = calc.periods.length;
  const li = (() => { for (let i = n - 1; i >= 0; i--) if (spec.some(([k]) => B[k] && B[k][i] != null)) return i; return -1; })();
  if (li < 0) return null; const pi = li - 1;
  const rows = spec.filter(([k]) => B[k] && (B[k][li] != null || (pi >= 0 && B[k][pi] != null))).map(([k, better]) => {
    const last = B[k][li], prev = pi >= 0 ? B[k][pi] : null;
    let d = null, fav = null;
    if (last != null && prev != null && prev !== 0) {
      d = better === 'cost' ? (Math.abs(last) - Math.abs(prev)) / Math.abs(prev) : (last - prev) / Math.abs(prev);
      fav = better === 'none' || d === 0 ? null : better === 'cost' ? d < 0 : d > 0;
    }
    return { key: k, name: NAMES[k] || k, last, prev, d, fav, total: TOTAL_KEYS.has(k) };
  });
  const sc = scaleOf(rows.flatMap((r) => [r.last, r.prev]), calc.unit);
  return { lastP: calc.periods[li], prevP: pi >= 0 ? calc.periods[pi] : '', li, rows, sc };
}

/** Cầu nối tiền kỳ cuối: Tiền đầu kỳ → CFO → CFI → CFF → (tỷ giá) → Tiền cuối kỳ */
function cashBridge(calc) {
  const B = calc.base.cf || {}, BS = calc.base.bs || {}; const n = calc.periods.length; const at = (a, i) => (a ? a[i] : null);
  let i = n - 1; while (i >= 0 && at(B.cfo, i) == null) i--; if (i < 0) return null;
  const begin = at(B.begin, i) ?? (i > 0 ? at(BS.cash, i - 1) : null); const end = at(B.end, i) ?? at(BS.cash, i);
  const steps = [];
  if (begin != null) steps.push({ name: 'Tiền đầu kỳ', value: begin, total: true });
  for (const [k, nm] of [['cfo', 'CFO'], ['cfi', 'CFI'], ['cff', 'CFF'], ['fx', 'Tỷ giá']]) { const v = at(B[k], i); if (v != null && (k !== 'fx' || v !== 0)) steps.push({ name: nm, value: v }); }
  if (end != null) steps.push({ name: 'Tiền cuối kỳ', value: end, total: true });
  return { period: calc.periods[i], steps, sc: scaleOf(steps.map((s) => s.value), calc.unit) };
}
/** Cầu nối vốn chủ sở hữu: đầu kỳ → lãi sau thuế → thay đổi khác (cổ tức, phát hành, quỹ…) → cuối kỳ */
function equityBridge(calc) {
  const eq = (calc.base.bs || {}).eq, ni = (calc.base.pnl || {}).ni; if (!eq) return null; const n = calc.periods.length;
  let i = n - 1; while (i > 0 && (eq[i] == null || eq[i - 1] == null)) i--; if (i < 1) return null;
  const a = eq[i - 1], b = eq[i], p = ni ? ni[i] : null; const steps = [{ name: `VCSH ${calc.periods[i - 1]}`, value: a, total: true }];
  if (p != null) { steps.push({ name: 'Lãi sau thuế', value: p }); steps.push({ name: 'Thay đổi khác*', value: b - a - p }); } else steps.push({ name: 'Thay đổi', value: b - a });
  steps.push({ name: `VCSH ${calc.periods[i]}`, value: b, total: true });
  return { period: calc.periods[i], steps, sc: scaleOf(steps.map((s) => s.value), calc.unit) };
}
function wfSpec(br, title) {
  if (!br || br.steps.length < 2) return null; let run = 0; const k = br.sc.k;
  const bars = br.steps.map((s) => { if (s.total) { run = s.value; return { ...s, from: 0, to: s.value }; } const from = run; run += s.value; return { ...s, from, to: run }; });
  return { type: 'wf', title, note: br.sc.note, bars: bars.map((b) => ({ ...b, from: b.from / k, to: b.to / k, label: (b.total ? '' : b.value > 0 ? '+' : '') + money(b.value, k) })) };
}

// ======================================================================
// BIỂU ĐỒ SVG (HTML/PDF)
// ======================================================================
const scaleMoneySpec = (spec) => {
  if (spec && spec.fmt === 'days') return { ...spec, note: spec.note || 'Đơn vị: ngày' };
  if (!spec || spec.fmt !== 'money') return spec; const sc = scaleOf(spec.series.flatMap((s) => s.values), spec.unit);
  return { ...spec, k: sc.k, note: sc.note, series: spec.series.map((s) => ({ ...s, values: s.values.map((v) => (v == null ? null : v / sc.k)) })) };
};
const vlab = (v, fmt) => (v == null ? '' : fmt === 'days' ? Math.round(v).toLocaleString('vi-VN') : C.fmtVal(v, fmt));

function svg(spec, w, h) {
  if (!spec) return '';
  const t = (x, y, s, o = {}) => `<text x="${x}" y="${y}" text-anchor="${o.a || 'middle'}" font-size="${o.fs || 13}" font-weight="${o.fw || 600}" fill="${o.c || P.ink}">${esc(s)}</text>`;
  let g = '';
  if (spec.type === 'wf') {
    const pad = { l: 10, r: 10, t: 30, b: 34 }; const N = spec.bars.length; const slot = (w - pad.l - pad.r) / N; const bw = slot * 0.58;
    const all = spec.bars.flatMap((b) => [b.from, b.to]); const mx = Math.max(0, ...all), mn = Math.min(0, ...all); const y = (v) => pad.t + (h - pad.t - pad.b) * ((mx - v) / ((mx - mn) || 1));
    spec.bars.forEach((b, i) => {
      const x = pad.l + slot * i + (slot - bw) / 2; const y1 = y(Math.max(b.from, b.to)), y2 = y(Math.min(b.from, b.to)); const col = b.total ? P.ink : b.value >= 0 ? P.good : P.bad;
      g += `<rect x="${x}" y="${y1}" width="${bw}" height="${Math.max(1.5, y2 - y1)}" fill="${col}"/>`;
      if (i < N - 1) g += `<line x1="${x + bw}" x2="${x + slot}" y1="${y(b.to)}" y2="${y(b.to)}" stroke="#9A8C8E" stroke-width="1" stroke-dasharray="3 3"/>`;
      g += t(x + bw / 2, (b.total || b.value >= 0 ? y1 - 7 : y2 + 16), b.total ? C.fmtVal(b.to, 'money') : b.label, { c: b.total ? P.ink : col });
      g += t(x + bw / 2, h - 10, b.name, { fw: 500, c: P.mut, fs: 12 });
    });
    g += `<line x1="${pad.l}" x2="${w - pad.r}" y1="${y(0)}" y2="${y(0)}" stroke="${P.ink}" stroke-width="1"/>`;
    return `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" xmlns="http://www.w3.org/2000/svg" font-family="Quicksand, Segoe UI, sans-serif">${g}</svg>`;
  }
  const N = spec.periods.length, K = spec.series.length;
  const legend = (y0) => spec.series.map((s, k) => `<g transform="translate(${10 + k * Math.min(200, (w - 20) / K)},${y0})"><rect width="12" height="12" rx="3" fill="${s.color}"/><text x="18" y="11" font-size="12.5" font-weight="500" fill="${P.ink}">${esc(clip(s.name, 26))}</text></g>`).join('');
  const xl = (i, cx) => t(cx, h - 10, spec.periods[i], { fw: 500, c: P.mut, fs: 12.5 });
  if (spec.type === 'stack100') {
    const pad = { l: 10, r: 10, t: 34, b: 30 }; const ih = h - pad.t - pad.b; const slot = (w - pad.l - pad.r) / N; const bw = Math.min(70, slot * 0.6);
    for (let i = 0; i < N; i++) {
      let y = pad.t + ih; const vals = spec.series.map((s) => s.values[i] || 0); const sum = vals.reduce((a, b) => a + b, 0) || 1;
      spec.series.forEach((s, k) => { const hh = (vals[k] / sum) * ih; y -= hh; if (hh > .5) { g += `<rect x="${pad.l + slot * i + (slot - bw) / 2}" y="${y}" width="${bw}" height="${hh}" fill="${s.color}" stroke="#fff" stroke-width="1.2"/>`; if (hh > 16) g += t(pad.l + slot * i + slot / 2, y + hh / 2 + 4.5, Math.round(vals[k] / sum * 100) + '%', { fs: 12, c: inkOn(s.color) }); } });
      g += xl(i, pad.l + slot * i + slot / 2);
    }
    return `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" xmlns="http://www.w3.org/2000/svg" font-family="Quicksand, Segoe UI, sans-serif">${legend(4)}${g}</svg>`;
  }
  if (spec.type === 'line') {
    const pad = { l: 30, r: 150, t: 24, b: 32 }; const ih = h - pad.t - pad.b; const all = spec.series.flatMap((s) => s.values).filter((v) => v != null);
    const mn = Math.min(0, ...all), mx = Math.max(...all, 1e-4); const y = (v) => pad.t + ih - ((v - mn) / ((mx - mn) || 1)) * ih; const x = (i) => pad.l + (w - pad.l - pad.r) * (N === 1 ? .5 : i / (N - 1));
    if (mn < 0) g += `<line x1="${pad.l - 20}" x2="${w - pad.r + 10}" y1="${y(0)}" y2="${y(0)}" stroke="${P.ink}" stroke-width="1"/>`;
    const ends = [];
    spec.series.forEach((s) => {
      let seg = []; const flush = () => { if (seg.length > 1) g += `<polyline points="${seg.map((p) => p.join(',')).join(' ')}" fill="none" stroke="${s.color}" stroke-width="2.6"/>`; seg = []; };
      s.values.forEach((v, i) => (v == null ? flush() : seg.push([x(i), y(v)]))); flush();
      const idxs = s.values.map((v, i) => (v == null ? -1 : i)).filter((i) => i >= 0); const keep = K > 1 ? new Set([idxs[0], idxs[idxs.length - 1]]) : new Set(idxs);
      s.values.forEach((v, i) => { if (v != null && keep.has(i)) g += t(x(i), y(v) - 9, vlab(v, spec.fmt), { fs: 11.5, c: s.color === P.gold ? '#8A6A1F' : s.color }); });
      const li = s.values.map((v, i) => (v == null ? -1 : i)).filter((i) => i >= 0).pop(); if (li != null) ends.push({ y: y(s.values[li]) + 4, name: s.name, c: s.color === P.gold ? '#8A6A1F' : s.color });
    });
    ends.sort((a, b) => a.y - b.y).forEach((e, k, arr) => { if (k && e.y - arr[k - 1].y < 15) e.y = arr[k - 1].y + 15; g += t(w - pad.r + 14, e.y, clip(e.name, 20), { a: 'start', fs: 12.5, c: e.c }); });
    for (let i = 0; i < N; i++) g += xl(i, x(i));
    return `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" xmlns="http://www.w3.org/2000/svg" font-family="Quicksand, Segoe UI, sans-serif">${g}</svg>`;
  }
  const all = spec.series.flatMap((s) => s.values).filter((v) => v != null);
  const abs = all.map(Math.abs).sort((a, b) => b - a); const q = abs[Math.floor(abs.length * 0.25)] || 0; const cap = abs.length > 3 && q > 0 && abs[0] > 5 * q ? q * 3 : Infinity;   // IBCS: cắt cột ngoại lai, vẫn ghi đúng số
  const cl = (v) => Math.max(-cap, Math.min(cap, v));
  const slot = (w - 20) / N; const gw = slot * 0.72; const bw = gw / K; const fs = K > 2 || N > 5 ? 10.5 : 12;
  const tw = Math.max(...all.map((v) => vlab(v, spec.fmt).length)) * fs * 0.58; const rot = tw > bw * 0.95; const lh = rot ? tw + 8 : 0;
  const mx = Math.max(...all.map(cl), 0), mn = Math.min(...all.map(cl), 0);
  const pad = { l: 10, r: 10, t: (K > 1 ? 40 : 24) + (rot && mx > 0 ? lh - 10 : 0), b: 30 + (rot && mn < 0 ? lh : 0) }; const ih = h - pad.t - pad.b;
  const y = (v) => pad.t + ih * ((mx - cl(v)) / ((mx - mn) || 1)); const y0 = y(0);
  for (let i = 0; i < N; i++) {
    spec.series.forEach((s, k) => {
      const v = s.values[i]; if (v == null) return; const x0 = pad.l + slot * i + (slot - gw) / 2 + bw * k; const yy = y(v); const c = s.color === P.gold ? '#8A6A1F' : s.color;
      g += `<rect x="${x0}" y="${Math.min(yy, y0)}" width="${bw * .9}" height="${Math.max(1, Math.abs(yy - y0))}" fill="${s.color}"/>`;
      if (Math.abs(v) > cap) { const yb = v > 0 ? yy + 14 : yy - 14; g += `<path d="M${x0 - 2} ${yb + 4} L${x0 + bw * .9 + 2} ${yb - 4} M${x0 - 2} ${yb + 9} L${x0 + bw * .9 + 2} ${yb + 1}" stroke="#fff" stroke-width="3"/>`; }
      const L = vlab(v, spec.fmt), cx = x0 + bw * .45;
      if (rot) { const ty = v >= 0 ? yy - 5 : yy + 5; g += `<text transform="rotate(-90 ${cx + 4} ${ty})" x="${cx + 4}" y="${ty}" text-anchor="${v >= 0 ? 'start' : 'end'}" font-size="${fs}" font-weight="600" fill="${c}">${esc(L)}</text>`; }
      else g += t(cx, v >= 0 ? yy - 6 : yy + 15, L, { fs, c });
    });
    g += xl(i, pad.l + slot * i + slot / 2);
  }
  g += `<line x1="${pad.l}" x2="${w - pad.r}" y1="${y0}" y2="${y0}" stroke="${P.ink}" stroke-width="1"/>`;
  return `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" xmlns="http://www.w3.org/2000/svg" font-family="Quicksand, Segoe UI, sans-serif">${K > 1 ? legend(4) : ''}${g}</svg>`;
}

// ======================================================================
// MÔ HÌNH BỘ SLIDE (chung cho HTML và PowerPoint)
// ======================================================================
function buildDeck(rep, calc, company, H_) {
  const per = calc.periods; const firstP = per[0], lastP = per[per.length - 1];
  const theme = { ...H_.THEME, series: SERIES, stack: STACK };
  const chart = (id) => scaleMoneySpec(H_.chartSpec(id, calc, theme));
  const st = rep.statements || {}; const S = (k) => st[k] || {};
  const rated = RT.rateAll(calc);
  const kp = H_.kpiList(rep, calc, 'investor');
  const slides = [];
  const add = (type, d = {}) => slides.push({ type, ...d });

  add('cover', { title: rep.title || 'Báo cáo tài chính dành cho Nhà đầu tư', subtitle: rep.subtitle || company.name || '', period: `${firstP}–${lastP}` });
  const facts = [['Ngành', company.industry], ['Mã / Niêm yết', [company.ticker, company.listed === 'unlisted' ? 'Chưa niêm yết' : company.ticker ? 'Niêm yết' : ''].filter(Boolean).join(' · ')], ['Thành lập', company.founded], ['Trụ sở', company.hq], ['Kỳ phân tích', `${firstP}–${lastP} (${per.length} kỳ)`], ['Đơn vị tiền', calc.unit || company.currency], ['Kiểm toán', company.auditor], ['Chuẩn mực', company.basis]].filter(([, v]) => v);
  const prof = (Array.isArray(rep.profile) ? rep.profile : rep.profile ? [rep.profile] : []).filter(Boolean);
  add('profile', { name: company.name || 'Doanh nghiệp', paras: prof.length ? prof.slice(0, 3) : [company.activity || '[Thiếu thông tin] Chưa có mô tả hoạt động — bổ sung ở trang Analysis.'], facts, focus: company.investorGoals || (rep.headline || '') });
  const purpose = (rep.purpose || []).filter((x) => x && x.text).slice(0, 3);
  add('purpose', { items: purpose.length === 3 ? purpose : [
    { title: 'Sinh lời trên vốn', text: 'Đánh giá ROE, ROA và nguồn gốc lợi nhuận qua DuPont: biên, vòng quay hay đòn bẩy.' },
    { title: 'Chất lượng & dòng tiền', text: 'Kiểm tra lợi nhuận có chuyển thành tiền không: CFO, FCF, dồn tích.' },
    { title: 'Rủi ro & cấu trúc vốn', text: 'Đo khả năng trả nợ, thanh khoản và những điểm cần theo dõi.' }] });
  add('agenda', { items: [
    { no: '01', title: 'P&L', text: 'Doanh thu, chi phí, biên lợi nhuận và tăng trưởng.' },
    { no: '02', title: 'Cash Flow', text: 'CFO, CFI, CFF, dòng tiền tự do và chất lượng lợi nhuận.' },
    { no: '03', title: 'Balance Sheet', text: 'Cơ cấu tài sản – nguồn vốn, thanh khoản, đòn bẩy.' },
    { no: '04', title: 'Sinh lời & Rủi ro', text: 'DuPont, bảng chấm nhóm chỉ số, luận điểm và rủi ro.' }] });
  add('summary', { headline: rep.headline || '', kpis: kp, overall: rated.tables.map((t) => ({ id: t.id, title: t.title.replace(/^Bảng \d — /, ''), level: t.overall, label: t.overallLabel, s: t.summary })) });

  // ---- P&L ----
  const pnl = stmtRows(calc, 'pnl', PNL_ROWS);
  if (pnl) add('stmt', { kicker: '01 · P&L', title: 'P&L', message: S('pnl').message || 'Doanh thu, lợi nhuận gộp và lãi sau thuế qua các kỳ.', chart: chart('rev_ni'), table: pnl });
  add('duo', { kicker: '01 · P&L', title: 'Biên lợi nhuận & tăng trưởng', message: S('pnl').detail || '', charts: [chart('margins'), chart('growth')].filter(Boolean), bullets: S('pnl').bullets || [] });
  // ---- Cash Flow ----
  const cb = cashBridge(calc);
  if (cb) add('cash', { kicker: '02 · Cash Flow', title: 'Cash Flow', message: S('cf').message || `Tiền thay đổi thế nào trong kỳ ${cb.period}.`, wf: wfSpec(cb, `Cầu nối tiền ${cb.period}`), items: cb.steps.map((s) => ({ name: s.name, v: money(s.value, cb.sc.k), neg: s.value < 0, total: !!s.total })), note: cb.sc.note });
  add('duo', { kicker: '02 · Cash Flow', title: 'Dòng tiền theo hoạt động & FCF', message: S('cf').detail || '', charts: [chart('cash_flow'), chart('fcf')].filter(Boolean), bullets: S('cf').bullets || [] });
  // ---- Balance Sheet ----
  const bs = stmtRows(calc, 'bs', BS_ROWS);
  add('bs', { kicker: '03 · Balance Sheet', title: 'Balance Sheet', message: S('bs').message || 'Cơ cấu tài sản và nguồn vốn qua các kỳ.', charts: [chart('assets_struct'), chart('funding_struct')].filter(Boolean) });
  if (bs) add('stmt', { kicker: '03 · Balance Sheet', title: 'Khoản mục Balance Sheet', message: S('bs').detail || '', chart: chart('leverage') || chart('liquidity'), table: bs, bullets: S('bs').bullets || [] });
  // ---- Vốn chủ sở hữu ----
  const eb = equityBridge(calc);
  if (eb) add('equity', { kicker: '03 · Balance Sheet', title: 'Biến động vốn chủ sở hữu', message: S('equity').message || `Vốn chủ sở hữu thay đổi từ ${eb.steps[0].name.replace('VCSH ', '')} sang ${eb.period}.`, wf: wfSpec(eb, `Cầu nối vốn chủ ${eb.period}`), items: eb.steps.map((s) => ({ name: s.name, v: money(s.value, eb.sc.k), neg: s.value < 0, total: !!s.total })), note: eb.sc.note });
  // ---- DuPont ----
  const dpIds = ['dp_npm', 'dp_at', 'dp_em', 'dp_roe3', 'dp_tax', 'dp_int', 'dp_ebitm', 'dp_roe5'];
  const dps = dpIds.map((id) => calc.ratios.find((r) => r.id === id && r.available)).filter(Boolean);
  if (dps.length) add('dupont', { kicker: '04 · Sinh lời', title: 'ROE theo DuPont', message: S('dupont').message || 'ROE được phân rã thành biên lợi nhuận, vòng quay tài sản và đòn bẩy.', chart: chart('dupont_roe'), rows: dps, periods: lastN(per, 4), bullets: S('dupont').bullets || [] });
  // ---- 3 bảng nhóm chỉ số (chặng Analysis) — tự tách trang ----
  for (const t of rated.tables) {
    const rows = t.groups.flatMap((g) => g.rows.map((r) => ({ ...r, group: g.group }))); const per_ = 10;
    for (let i = 0; i < rows.length; i += per_) add('rating', { kicker: '04 · Analysis', title: t.title.replace(/^Bảng (\d) — /, 'Nhóm chỉ số $1 · ') + (i ? ' (tiếp)' : ''), sub: t.sub, overall: t, rows: rows.slice(i, i + per_), lastP: rated.periodLast, prevP: rated.periodPrev });
  }
  // ---- các mục chủ đề do model viết ----
  for (const sec of rep.sections || []) add('section', { kicker: 'Chủ đề', title: sec.title, message: sec.message || '', chart: sec.chart && sec.chart !== 'none' ? chart(sec.chart) : null, bullets: sec.bullets || [] });
  // ---- luận điểm, việc theo dõi, rủi ro, giả định ----
  const theses = (rep.theses || []).filter((x) => x && (x.title || x.text));
  if (theses.length) add('theses', { title: 'Luận điểm đầu tư', items: theses.slice(0, 6) });
  if ((rep.actions || []).length) add('watch', { title: 'Việc cần theo dõi', items: rep.actions });
  if ((rep.risks || []).length) add('risks', { title: 'Rủi ro chính', items: rep.risks });
  add('assume', { title: 'Giả định & giới hạn dữ liệu', items: (rep.assumptions || []).length ? rep.assumptions : ['Số liệu lấy từ file người dùng nạp; chỉ số do code tính theo công thức của file Excel mẫu.'] });
  // ---- phụ lục chỉ số (đầy đủ, tự tách trang) ----
  const all = calc.ratios.filter((r) => r.available); const show = lastN(per, 5); const off = per.length - show.length;
  for (let i = 0; i < all.length; i += 12) add('appendix', { title: 'Phụ lục — Chỉ số và công thức' + (i ? ' (tiếp)' : ''), rows: all.slice(i, i + 12), show, off });
  add('end', { name: company.name || '', period: `${firstP}–${lastP}` });
  return slides;
}

// ======================================================================
// HTML / PDF
// ======================================================================
const CSS = `@import url('https://fonts.googleapis.com/css2?family=Quicksand:wght@400;500;600;700&display=swap');
@page{size:1280px 720px;margin:0}*{box-sizing:border-box}html{-webkit-print-color-adjust:exact;print-color-adjust:exact}
body{margin:0;font:15px/1.5 'Quicksand','Segoe UI',sans-serif;color:${P.ink};background:#E8DFCF}
.sl{width:1280px;height:720px;position:relative;overflow:hidden;page-break-after:always;background:radial-gradient(circle at 92% 6%,#fff 0,rgba(255,255,255,0) 32%),linear-gradient(135deg,${P.bg},${P.cream});padding:52px 64px 48px}
.sl:last-child{page-break-after:auto}
.sl .sw{position:absolute;border-radius:50%;border:16px solid rgba(201,162,74,.16);pointer-events:none}
.sl .sw.a{width:190px;height:190px;right:-70px;top:-70px}.sl .sw.b{width:120px;height:120px;left:-50px;bottom:-56px;border-width:12px}
.card{background:#fff;border-radius:26px;box-shadow:0 12px 34px rgba(86,11,24,.09);padding:22px 26px;position:relative}
.kick{font-size:13px;font-weight:700;letter-spacing:.14em;text-transform:uppercase;color:${P.gold}}
.tt{font-size:44px;font-weight:700;line-height:1.08;margin:6px 0 10px;color:${P.ink};letter-spacing:-.01em}
.msg{font-size:16.5px;font-weight:600;color:${P.acc};margin:0 0 14px}
.note{font-size:11.5px;color:${P.mut};margin-top:4px}
.ft{position:absolute;left:64px;right:64px;bottom:16px;font-size:11px;color:${P.mut};display:flex;justify-content:space-between}
ul.b{margin:6px 0 0;padding:0;list-style:none}ul.b li{position:relative;padding-left:22px;margin:8px 0;font-size:15px}ul.b li::before{content:"";position:absolute;left:2px;top:8px;width:9px;height:9px;border-radius:50%;background:${P.gold}}
table.tb{border-collapse:separate;border-spacing:0 5px;width:100%;font-size:13.5px}
table.tb th{background:${P.acc};color:${P.beige};font-weight:700;padding:9px 12px;text-align:left}table.tb th:first-child{border-radius:12px 0 0 12px}table.tb th:last-child{border-radius:0 12px 12px 0}
table.tb th.n,table.tb td.n{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}
table.tb td{background:#fff;padding:5px 12px;border-top:1px solid ${P.line};border-bottom:1px solid ${P.line}}table.tb td:first-child{border-left:1px solid ${P.line};border-radius:10px 0 0 10px}table.tb td:last-child{border-right:1px solid ${P.line};border-radius:0 10px 10px 0}
table.tb.lg{font-size:16px}table.tb.lg td{padding:14px 16px}table.tb tr.tot td{font-weight:700;border-bottom:2px solid ${P.ink}}
.up{color:${P.good};font-weight:700}.dn{color:${P.bad};font-weight:700}.nt{color:${P.mut}}
/* bìa */
.cover{background:radial-gradient(circle at 70% 92%,rgba(201,162,74,.5),rgba(201,162,74,0) 42%),linear-gradient(130deg,${P.acc2} 0%,${P.acc} 42%,${P.ink} 100%);color:${P.beige};padding:64px 80px}
.logo{display:flex;align-items:center;gap:14px;font-weight:700;font-size:19px;line-height:1.15}
.mk{display:grid;grid-template-columns:repeat(3,13px);grid-template-rows:repeat(3,13px);gap:3px}.mk i{display:block;border-radius:2px}
.cover h1{font-size:76px;line-height:1.05;margin:70px 0 18px;font-weight:700;color:${P.beige};max-width:920px}
.cover .by{font-size:17px;color:#fff}.cover .by b{display:block;color:#fff;margin-bottom:4px}
.cover .dt{position:absolute;left:80px;bottom:62px;font-size:18px;color:#fff}
.cover .pill{position:absolute;right:80px;bottom:52px;background:${P.beige};color:${P.ink};border-radius:99px;padding:16px 34px;font-weight:700;font-size:17px}
.cover .arr{position:absolute;right:80px;top:70px}
/* hồ sơ */
.band{position:absolute;left:0;bottom:0;width:690px;height:150px;background:${P.acc};border-radius:0 60px 0 0;color:${P.beige};padding:26px 64px;font-size:14px}
.band b{display:block;color:#fff;font-size:15px;margin-bottom:4px}
.facts{position:absolute;right:56px;top:56px;width:500px}.facts .bar{position:absolute;right:-56px;top:-56px;width:520px;height:24px;background:${P.gold}}
.fct{display:grid;grid-template-columns:1fr 1fr;gap:14px}.fct div{background:${P.bg};border-radius:16px;padding:12px 16px}.fct small{display:block;color:${P.mut};font-size:12px}.fct b{font-size:15.5px}
/* mục đích */
.hexes{display:flex;gap:34px;justify-content:center;margin-top:70px;position:relative}
.hexes::before{content:"";position:absolute;left:360px;right:360px;top:170px;height:420px;background:${P.gold};opacity:.85;border-radius:18px 18px 0 0}
.hx{width:330px;height:300px;background:#fff;clip-path:polygon(25% 0,75% 0,100% 50%,75% 100%,25% 100%,0 50%);display:flex;flex-direction:column;justify-content:center;text-align:center;padding:40px 56px 20px;position:relative;font-size:15px}
.hx b{display:block;font-size:18px;margin-bottom:8px;color:${P.acc}}
.ico{width:96px;height:96px;border-radius:50%;display:grid;place-items:center;border:7px solid #fff;box-shadow:0 8px 20px rgba(86,11,24,.18);position:absolute;top:-48px;left:50%;transform:translateX(-50%);z-index:2;color:#fff;font-weight:700;font-size:26px}
/* mục lục */
.ag{display:grid;grid-template-columns:1fr 1fr;gap:40px 130px;margin-top:56px;position:relative}
.ag .c{background:#fff;border-radius:26px;padding:40px 44px;height:200px;font-size:16px;box-shadow:0 12px 30px rgba(86,11,24,.07)}
.ag .c:nth-child(odd){clip-path:polygon(0 0,92% 0,100% 100%,0 100%)}.ag .c:nth-child(even){clip-path:polygon(8% 0,100% 0,100% 100%,0 100%);text-align:right}
.ag .c b{font-size:25px;color:${P.acc};display:block;margin-bottom:6px}
.ag .no{position:absolute;width:82px;height:82px;border-radius:50%;display:grid;place-items:center;color:#fff;font-size:28px;font-weight:700;border:6px solid #fff;box-shadow:0 8px 18px rgba(86,11,24,.22)}
/* tóm tắt */
.hl{background:linear-gradient(120deg,${P.acc},${P.ink});color:${P.beige};border-radius:24px;padding:20px 28px;font-size:19px;font-weight:600;line-height:1.4}
.kp{display:grid;grid-template-columns:repeat(3,1fr);gap:16px}.kp .card{padding:16px 20px}.kp small{display:block;color:${P.mut};font-size:12.5px;line-height:1.3}.kp b{display:block;font-size:32px;line-height:1.15;margin:4px 0 2px}.kp em{font-style:normal;font-size:12.5px;font-weight:700}.kp p{margin:4px 0 0;font-size:12px;color:${P.mut};line-height:1.35}
.ov{display:flex;flex-direction:column;gap:14px}.ov .card{padding:16px 20px}.ov b{font-size:17px}.ov small{display:block;color:${P.mut};font-size:12px;margin-top:4px}
.chip{display:inline-block;padding:3px 12px;border-radius:99px;font-size:12px;font-weight:700;color:#fff}.chip.good{background:${P.good}}.chip.stable{background:#6B7C93}.chip.watch{background:#D69E2E}.chip.bad{background:${P.bad}}.chip.na{background:${P.na}}
.chip.high{background:${P.bad}}.chip.medium{background:#D69E2E}.chip.low{background:#6B7C93}
/* cash/equity list */
.lst{display:flex;flex-direction:column;gap:12px}.lst .r{display:flex;align-items:center;gap:16px;font-size:16px}.lst .r .o{width:44px;height:44px;border-radius:50%;display:grid;place-items:center;color:#fff;font-weight:700;font-size:14px;flex:none}.lst .r b{margin-left:auto;font-variant-numeric:tabular-nums}
/* luận điểm */
.fan{position:absolute;left:30px;top:40px}
.th{display:flex;gap:18px;align-items:flex-start;margin-bottom:18px}.th .rg{width:62px;height:62px;border-radius:50%;border:4px solid ${P.gold};display:grid;place-items:center;flex:none}.th .rg i{width:46px;height:46px;border-radius:50%;background:${P.acc};color:#fff;display:grid;place-items:center;font-style:normal;font-weight:700}
.th b{display:block;color:${P.acc};font-size:18px}.th p{margin:2px 0 0;font-size:14px}.big .th{margin-bottom:34px}.big .th b{font-size:25px}.big .th p{font-size:18px}
.pv{display:flex;flex-direction:column;align-items:center;gap:18px;padding:18px}.pv .sl{flex:none;box-shadow:0 6px 24px rgba(0,0,0,.18)}`;

const mark = `<span class="mk">${[0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => `<i style="background:${i === 4 ? '#fff' : [1, 3, 5, 7].includes(i) ? P.beige : 'transparent'}"></i>`).join('')}</span>`;
const markDark = `<span class="mk">${[0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => `<i style="background:${i === 4 ? P.gold : [1, 3, 5, 7].includes(i) ? P.acc : 'transparent'}"></i>`).join('')}</span>`;
const SHADES = [P.ink, P.deep, P.acc, P.acc2];
const ICON = {
  roe: '<svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round"><path d="M4 19h16M6 16l4-5 3 3 5-7"/><path d="M15 7h3v3"/></svg>',
  cash: '<svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="1.8"><rect x="3" y="6" width="18" height="12" rx="2"/><circle cx="12" cy="12" r="2.6"/><path d="M6 9v.01M18 15v.01"/></svg>',
  risk: '<svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="1.8" stroke-linejoin="round"><path d="M12 3l8 3v6c0 4.5-3.4 8-8 9-4.6-1-8-4.5-8-9V6z"/><path d="M9 12l2 2 4-4"/></svg>',
};

function htmlSlide(s, ctx, n) {
  const ft = `<div class="ft"><span>${esc(ctx.company.name || '')} · Báo cáo Nhà đầu tư · ${esc(ctx.period)}</span><span>Số liệu do code tính · ${n}</span></div>`;
  const sw = '<i class="sw a"></i><i class="sw b"></i>';
  const head = (x) => `${x.kicker ? `<div class="kick">${esc(x.kicker)}</div>` : ''}<div class="tt">${esc(x.title)}</div>${x.message ? `<div class="msg">${esc(x.message)}</div>` : ''}`;
  const chartCard = (ch, w, h, extra = '') => (ch ? `<div class="card" style="width:${w}px;${extra}"><div style="font-weight:700;font-size:14.5px">${esc(ch.title)}</div>${svg(ch, w - 52, h)}${ch.note ? `<div class="note">${esc(ch.note)}</div>` : ''}</div>` : '');
  const bul = (b, max = 5) => ((b || []).length ? `<ul class="b">${b.slice(0, max).map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : '');
  const dcell = (d, fav) => (d == null ? '<td class="n nt">—</td>' : `<td class="n ${fav === true ? 'up' : fav === false ? 'dn' : 'nt'}">${esc(pctTxt(d))}</td>`);
  switch (s.type) {
    case 'cover': return `<section class="sl cover"><div class="logo">${mark}<span>${esc(ctx.company.name || 'FinLens')}<br><span style="font-weight:500;font-size:14px;opacity:.85">Báo cáo cho Nhà đầu tư</span></span></div>
      <svg class="arr" width="76" height="52" viewBox="0 0 76 52" fill="none" stroke="${P.beige}" stroke-width="3" stroke-linecap="round"><path d="M2 26h70M48 2c2 14 10 22 24 24M48 50c2-14 10-22 24-24"/></svg>
      <h1>${esc(s.title)}</h1><div class="by"><b>Kỳ phân tích: ${esc(s.period)}</b>${esc(s.subtitle)}${ctx.company.ticker ? ' · ' + esc(ctx.company.ticker) : ''}</div>
      <div class="dt">Đơn vị: ${esc(ctx.unit)}</div><div class="pill">FinLens · Financial Statement Analyzer</div></section>`;
    case 'profile': return `<section class="sl">${sw}<div style="width:560px"><div class="logo" style="color:${P.ink}">${markDark}<span>${esc(s.name)}</span></div><div class="tt" style="margin-top:34px">Hồ sơ công ty</div>${s.paras.map((x) => `<p style="font-size:15px;margin:0 0 12px">${esc(clip(x, 420))}</p>`).join('')}</div>
      <div class="facts"><i class="bar"></i><div class="card"><div style="font-weight:700;font-size:16px;margin-bottom:12px">Thông tin chính</div><div class="fct">${s.facts.map(([k, v]) => `<div><small>${esc(k)}</small><b>${esc(clip(v, 46))}</b></div>`).join('') || '<div><b>[Thiếu thông tin]</b></div>'}</div></div></div>
      <div class="band"><b>Điều nhà đầu tư quan tâm</b>${esc(clip(s.focus, 260))}</div>${ft}</section>`;
    case 'purpose': return `<section class="sl">${sw}<div class="tt" style="text-align:center;margin-top:6px">Mục đích của báo cáo</div><div class="hexes">${s.items.map((x, i) => `<div style="position:relative"><span class="ico" style="background:${SHADES[i + 1]}">${ICON[['roe', 'cash', 'risk'][i]]}</span><div class="hx"><b>${esc(x.title || '')}</b>${esc(clip(x.text, 170))}</div></div>`).join('')}</div>${ft}</section>`;
    case 'agenda': return `<section class="sl">${sw}<div class="tt" style="text-align:center">Nội dung báo cáo</div><div class="ag">${s.items.map((x) => `<div class="c"><b>${esc(x.title)}</b>${esc(x.text)}</div>`).join('')}
      ${s.items.map((x, i) => `<span class="no" style="background:${SHADES[i]};left:${i % 2 ? 584 : 470}px;top:${(i < 2 ? 0 : 240) + 104}px">${x.no}</span>`).join('')}</div>${ft}</section>`;
    case 'summary': return `<section class="sl">${sw}<div class="kick">Tóm tắt</div><div class="tt">Bức tranh cho nhà đầu tư</div><div class="hl">${esc(s.headline)}</div>
      <div style="display:flex;gap:20px;margin-top:18px"><div class="kp" style="flex:1">${s.kpis.map(({ r, note }) => `<div class="card"><small>${esc(r.name)} · ${esc(r.code)} · ${esc(r.last.period)}</small><b>${esc(C.fmtVal(r.last.value, r.fmt))}</b><em style="color:${r.favorable === true ? P.good : r.favorable === false ? P.bad : P.mut}">${esc(ctx.H.deltaTxt(r))}</em>${note ? `<p>${esc(clip(note, 80))}</p>` : ''}</div>`).join('')}</div>
      <div class="ov" style="width:270px">${s.overall.map((o) => `<div class="card"><b>${esc(o.title)}</b> <span class="chip ${o.level}" style="float:right">${esc(o.label)}</span><small>${o.s.good} tốt · ${o.s.stable} ổn định · ${o.s.watch} cần theo dõi · ${o.s.bad} yếu</small></div>`).join('')}</div></div>${ft}</section>`;
    case 'stmt': { const t = s.table; return `<section class="sl">${sw}<div style="display:flex;gap:34px;height:100%"><div style="width:560px;display:flex;flex-direction:column;gap:14px;padding-top:4px">${chartCard(s.chart, 560, s.bullets && s.bullets.length ? 270 : 400)}${bul(s.bullets, 3)}</div>
      <div style="flex:1">${head(s)}<table class="tb"><tr><th>Khoản mục</th><th class="n">${esc(t.prevP)}</th><th class="n">${esc(t.lastP)}</th><th class="n">Δ</th></tr>${t.rows.map((r) => `<tr class="${r.total ? 'tot' : ''}"><td>${esc(clip(r.name, 34))}</td><td class="n">${money(r.prev, t.sc.k)}</td><td class="n">${money(r.last, t.sc.k)}</td>${dcell(r.d, r.fav)}</tr>`).join('')}</table><div class="note">${esc(t.sc.note)} · Δ: xanh = thuận lợi, đỏ = bất lợi (chi phí giảm là thuận lợi)</div></div></div>${ft}</section>`; }
    case 'duo': return `<section class="sl">${sw}${head(s)}<div style="display:flex;gap:24px">${s.charts.map((c) => chartCard(c, s.charts.length > 1 ? 564 : 1152, s.bullets.length ? 250 : 330)).join('')}</div>${bul(s.bullets, 3)}${ft}</section>`;
    case 'bs': return `<section class="sl">${sw}${head(s)}<div style="display:flex;gap:24px">${s.charts.map((c) => chartCard(c, 564, 380)).join('')}</div>${ft}</section>`;
    case 'cash': case 'equity': return `<section class="sl">${sw}<div style="display:flex;gap:34px"><div style="width:430px">${head(s)}<div class="card"><div class="lst">${s.items.map((x, i) => `<div class="r"><span class="o" style="background:${x.total ? P.ink : x.neg ? P.bad : P.good}">${String(i + 1).padStart(2, '0')}</span>${esc(x.name)}<b style="color:${x.total ? P.ink : x.neg ? P.bad : P.good}">${esc(x.v)}</b></div>`).join('')}</div><div class="note" style="margin-top:10px">${esc(s.note)}${s.type === 'equity' ? ' · *Thay đổi khác = VCSH cuối − đầu − lãi sau thuế (cổ tức, phát hành, quỹ…)' : ''}</div></div></div>
      <div style="flex:1;padding-top:30px">${chartCard(s.wf, 690, 430)}</div></div>${ft}</section>`;
    case 'dupont': return `<section class="sl">${sw}<div style="display:flex;gap:30px"><div style="width:520px">${head(s)}${chartCard(s.chart, 520, 260)}${bul(s.bullets, 3)}</div>
      <div style="flex:1;padding-top:20px"><table class="tb"><tr><th>Mã</th><th>Thành phần</th>${s.periods.map((p) => `<th class="n">${esc(p)}</th>`).join('')}</tr>${s.rows.map((r) => `<tr class="${/roe/.test(r.id) ? 'tot' : ''}"><td>${r.code}</td><td>${esc(clip(r.name, 30))}</td>${s.periods.map((p) => `<td class="n">${esc(C.fmtVal(r.values[ctx.per.indexOf(p)], r.fmt))}</td>`).join('')}</tr>`).join('')}</table><div class="note">ROE (3 bước) = Biên LN ròng × Vòng quay TS × Đòn bẩy. Số bình quân nên kỳ đầu không tính được.</div></div></div>${ft}</section>`;
    case 'rating': return `<section class="sl">${sw}<div class="kick">${esc(s.kicker)}</div><div class="tt" style="font-size:36px">${esc(s.title)} <span class="chip ${s.overall.overall}" style="font-size:15px;vertical-align:middle">${esc(s.overall.overallLabel)}</span></div><div class="msg" style="color:${P.mut};font-weight:500">${esc(s.sub)} · mức chấm do code (lib/fs-rate.js)</div>
      <table class="tb" style="font-size:12.5px"><tr><th>Mã</th><th>Chỉ số</th><th class="n">${esc(s.prevP)}</th><th class="n">${esc(s.lastP)}</th><th class="n">Δ</th><th>Mức</th><th>Lý do</th></tr>${s.rows.map((r) => `<tr><td>${r.code}</td><td>${esc(clip(r.name, 40))}</td><td class="n">${esc(r.prev)}</td><td class="n">${esc(r.last)}</td><td class="n ${r.rating === 'good' ? 'up' : r.rating === 'bad' ? 'dn' : 'nt'}">${r.deltaPct == null ? '—' : (r.deltaPct > 0 ? '+' : '') + r.deltaPct.toLocaleString('vi-VN') + '%'}</td><td><span class="chip ${r.rating}">${esc(r.ratingLabel)}</span></td><td style="color:${P.mut}">${esc(clip(r.note, 70))}</td></tr>`).join('')}</table>${ft}</section>`;
    case 'section': return `<section class="sl">${sw}<div style="display:flex;gap:34px">${s.chart ? `<div style="padding-top:8px">${chartCard(s.chart, 640, 450)}</div>` : ''}<div style="flex:1">${head(s)}${bul(s.bullets, 6)}</div></div>${ft}</section>`;
    case 'theses': return `<section class="sl">${sw}<svg class="fan" width="420" height="680" viewBox="0 0 420 680">${[0, 1, 2].map((k) => { const a0 = (-80 + k * 42) * Math.PI / 180, a1 = (-80 + k * 42 + 36) * Math.PI / 180, R = 330, r = 70, cx = 0, cy = 400; const p = (a, rr) => `${cx + rr * Math.cos(a)},${cy + rr * Math.sin(a)}`; const mid = (a0 + a1) / 2; return `<path d="M${p(a0, r)} L${p(a0, R)} A${R} ${R} 0 0 1 ${p(a1, R)} L${p(a1, r)} A${r} ${r} 0 0 0 ${p(a0, r)}Z" fill="${SHADES[k]}"/><text x="${cx + 230 * Math.cos(mid)}" y="${cy + 230 * Math.sin(mid) + 10}" fill="#fff" font-size="30" font-weight="700" text-anchor="middle">0${k + 1}</text>`; }).join('')}</svg>
      <div style="margin-left:460px" class="${s.items.length <= 3 ? 'big' : ''}"><div class="tt" style="margin-bottom:24px">${esc(s.title)}</div>${s.items.map((x, i) => `<div class="th"><span class="rg"><i>${i + 1}</i></span><div><b>${esc(x.title || 'Luận điểm ' + (i + 1))}</b><p>${esc(clip(x.text, s.items.length > 4 ? 150 : 230))}${(x.codes || []).length ? ` <span style="color:${P.mut}">(${esc(x.codes.join(', '))})</span>` : ''}</p></div></div>`).join('')}</div>${ft}</section>`;
    case 'watch': return `<section class="sl">${sw}<div class="kick">Theo dõi</div><div class="tt">${esc(s.title)}</div><table class="tb${s.items.length <= 5 ? ' lg' : ''}"><tr><th style="width:50px">#</th><th>Việc cần theo dõi / luận điểm</th><th>Vì sao</th></tr>${s.items.slice(0, 9).map((x, i) => `<tr><td>${esc(x.priority || i + 1)}</td><td style="font-weight:600">${esc(clip(x.text, 140))}</td><td style="color:${P.mut}">${esc(clip(x.why, 140))}</td></tr>`).join('')}</table>${ft}</section>`;
    case 'risks': return `<section class="sl">${sw}<div class="kick">Rủi ro</div><div class="tt">${esc(s.title)}</div><table class="tb${s.items.length <= 5 ? ' lg' : ''}"><tr><th style="width:130px">Mức</th><th>Rủi ro</th><th style="width:160px">Bằng chứng</th></tr>${s.items.slice(0, 9).map((x) => `<tr><td><span class="chip ${esc(x.level || 'medium')}">${{ high: 'Cao', medium: 'Trung bình', low: 'Thấp' }[x.level] || 'Trung bình'}</span></td><td>${esc(clip(x.text, 200))}</td><td>${esc((x.codes || []).join(', '))}</td></tr>`).join('')}</table>${ft}</section>`;
    case 'assume': return `<section class="sl">${sw}<div class="kick">Giới hạn</div><div class="tt">${esc(s.title)}</div><div class="card">${bul(s.items, 10)}</div>${ft}</section>`;
    case 'appendix': return `<section class="sl">${sw}<div class="kick">Phụ lục</div><div class="tt" style="font-size:34px">${esc(s.title)}</div><table class="tb" style="font-size:12px"><tr><th>Mã</th><th>Chỉ số</th><th>Công thức</th>${s.show.map((p) => `<th class="n">${esc(p)}</th>`).join('')}</tr>${s.rows.map((r) => `<tr><td>${r.code}</td><td>${esc(clip(r.name, 38))}</td><td style="color:${P.mut}">${esc(clip(r.formula, 56))}</td>${s.show.map((p, i) => `<td class="n">${esc(C.fmtVal(r.values[i + s.off], r.fmt))}</td>`).join('')}</tr>`).join('')}</table>${ft}</section>`;
    case 'end': return `<section class="sl">${sw}<div style="width:560px"><div class="logo" style="color:${P.ink}">${markDark}<span>${esc(s.name)}</span></div><div class="tt" style="margin-top:40px">Cảm ơn</div><p style="font-size:16px">Báo cáo phân tích kỳ ${esc(s.period)} dành cho nhà đầu tư.</p><div class="lst" style="margin-top:20px">${[['Σ', 'Số liệu tính bằng code, công thức theo file Excel mẫu'], ['✓', 'Mức đánh giá chỉ số do code chấm, model chỉ giải thích'], ['i', 'Xem phụ lục để đối chiếu công thức từng mã M#']].map(([i, x]) => `<div class="r" style="font-size:15px"><span class="o" style="background:${P.gold};width:36px;height:36px;border-radius:10px">${i}</span>${esc(x)}</div>`).join('')}</div></div>
      <div class="facts" style="top:auto;bottom:56px;width:560px"><div class="card" style="padding:28px 32px;font-size:14px;color:${P.mut}"><b style="color:${P.ink};display:block;margin-bottom:6px">Lưu ý</b>Tài liệu chỉ nhằm mục đích phân tích, không phải khuyến nghị mua / bán / nắm giữ cổ phiếu và không dự báo giá. Kết quả phụ thuộc chất lượng dữ liệu người dùng cung cấp.</div></div>
      <div class="band" style="height:110px;width:620px"><b>FinLens · Financial Statement Analyzer</b>${esc(ctx.company.name || '')} · ${esc(s.period)}</div></section>`;
    default: return '';
  }
}

function deckHtml(rep, calc, company, H_, opt = {}) {
  let slides = buildDeck(rep, calc, company, H_);
  if (opt.maxPages) slides = slides.filter((s) => ['cover', 'summary', 'stmt', 'cash'].includes(s.type)).filter((s, i, a) => a.findIndex((x) => x.type === s.type) === i).slice(0, opt.maxPages);
  const ctx = { company, unit: calc.unit || '', per: calc.periods, period: `${calc.periods[0]}–${calc.periods[calc.periods.length - 1]}`, H: H_ };
  return `<!doctype html><html lang="vi"><head><meta charset="utf-8"><title>${esc(rep.title || 'Báo cáo Nhà đầu tư')}</title><style>${CSS}</style></head><body class="${opt.preview ? 'pv' : ''}">${slides.map((s, i) => htmlSlide(s, ctx, i + 1)).join('\n')}${opt.preview ? '<script>function f(){document.body.style.zoom=Math.min(1,(innerWidth-40)/1280)}f();onresize=f</script>' : ''}</body></html>`;
}

// ======================================================================
// POWERPOINT (cùng bố cục, biểu đồ gốc; cầu nối vẽ bằng hình)
// ======================================================================
const hx = (c) => c.replace('#', '');
const u = (px) => Math.round((px / IN) * 1000) / 1000;
async function deckPptx(rep, calc, company, H_, outFile) {
  const PptxGenJS = require('pptxgenjs'); const p = new PptxGenJS(); p.layout = 'LAYOUT_WIDE'; p.title = rep.title || 'Báo cáo Nhà đầu tư'; p.company = company.name || '';
  const slides = buildDeck(rep, calc, company, H_); const per = calc.periods; const period = `${per[0]}–${per[per.length - 1]}`;
  const T = (s, text, x, y, w, h, o = {}) => s.addText(text, { x: u(x), y: u(y), w: u(w), h: u(h), fontFace: F, fontSize: o.fs || 14, color: hx(o.c || P.ink), bold: !!o.b, align: o.a || 'left', valign: o.v || 'top', margin: o.m ?? 0, fit: o.fit, ...(o.extra || {}) });
  const R = (s, x, y, w, h, fill, o = {}) => s.addShape(o.shape || p.ShapeType.roundRect, { x: u(x), y: u(y), w: u(w), h: u(h), fill: { color: hx(fill), transparency: o.tr || 0 }, line: { color: hx(o.line || fill), width: o.lw || 0, transparency: o.line ? 0 : 100 }, rectRadius: o.rr ?? 0.22, shadow: o.sh ? { type: 'outer', color: '560B18', opacity: 0.12, blur: 10, offset: 3, angle: 90 } : undefined });
  const card = (s, x, y, w, h) => R(s, x, y, w, h, '#FFFFFF', { sh: true });
  const bg = (s) => { s.background = { color: hx(P.bg) }; s.addShape(p.ShapeType.ellipse, { x: u(W - 120), y: u(-70), w: u(190), h: u(190), fill: { color: 'FFFFFF', transparency: 100 }, line: { color: hx(P.gold), width: 12, transparency: 80 } }); };
  const foot = (s, n) => { T(s, `${company.name || ''} · Báo cáo Nhà đầu tư · ${period}`, 64, 694, 800, 18, { fs: 9, c: P.mut }); T(s, `Số liệu do code tính · ${n}`, 900, 694, 316, 18, { fs: 9, c: P.mut, a: 'right' }); };
  const head = (s, x, y, w, d, ts = 36) => { let yy = y; if (d.kicker) { T(s, d.kicker.toUpperCase(), x, yy, w, 20, { fs: 10.5, b: true, c: P.gold, extra: { charSpacing: 2 } }); yy += 24; } T(s, d.title, x, yy, w, ts * 1.45, { fs: ts, b: true }); yy += ts * 1.55; if (d.message) { T(s, d.message, x, yy, w, 52, { fs: 13.5, b: true, c: P.acc }); yy += 58; } return yy; };
  const bullets = (s, list, x, y, w, h, fs = 13) => { if (!(list || []).length) return; s.addText(list.map((b) => ({ text: b, options: { bullet: { code: '25CF' }, breakLine: true } })), { x: u(x), y: u(y), w: u(w), h: u(h), fontFace: F, fontSize: fs, color: hx(P.ink), valign: 'top', paraSpaceAfter: 6, fit: 'shrink' }); };
  const nchart = (s, ch, x, y, w, h) => {
    if (!ch) return; card(s, x, y, w, h); T(s, ch.title, x + 22, y + 14, w - 44, 22, { fs: 12.5, b: true });
    if (ch.note) T(s, ch.note, x + 22, y + h - 30, w - 44, 18, { fs: 9, c: P.mut });
    const box = { x: u(x + 14), y: u(y + 40), w: u(w - 28), h: u(h - (ch.note ? 76 : 54)) };
    if (ch.type === 'wf') return wfShapes(s, ch, x + 22, y + 44, w - 44, h - (ch.note ? 80 : 58));
    const labels = ch.periods.map(String); const code = ch.fmt === 'pct' ? '0.0%' : ch.fmt === 'x' ? '0.00"x"' : ch.fmt === 'days' ? '0' : '#,##0';
    const common = { ...box, showLegend: ch.series.length > 1 || ch.type === 'stack100', legendPos: 't', legendFontFace: F, legendFontSize: 10, legendColor: hx(P.ink), catAxisLabelFontFace: F, catAxisLabelFontSize: 10, catAxisLabelColor: hx(P.mut), catAxisLineShow: true, catAxisLineColor: hx(P.ink), valAxisHidden: true, valGridLine: { style: 'none' }, catGridLine: { style: 'none' }, showValue: true, dataLabelFontFace: F, dataLabelFontSize: 9, dataLabelFontBold: true, dataLabelFormatCode: code, chartColors: ch.series.map((x) => hx(x.color)) };
    if (ch.type === 'stack100') s.addChart(p.charts.BAR, ch.series.map((x) => ({ name: x.name, labels, values: x.values.map((v) => (v == null ? 0 : Math.round(v * 1000) / 10)) })), { ...common, barDir: 'col', barGrouping: 'percentStacked', barGapWidthPct: 45, dataLabelFormatCode: '0"%"', dataLabelColor: 'FFFFFF' });
    else if (ch.type === 'line') s.addChart(p.charts.LINE, ch.series.map((x) => ({ name: x.name, labels, values: x.values })), { ...common, showLegend: true, legendPos: 'r', lineSize: 2.5, lineDataSymbol: 'none', dataLabelPosition: 't' });
    else s.addChart(p.charts.BAR, ch.series.map((x) => ({ name: x.name, labels, values: x.values.map((v) => (v == null ? 0 : v)) })), { ...common, barDir: 'col', barGrouping: 'clustered', barGapWidthPct: 40, dataLabelPosition: 'outEnd' });
  };
  const wfShapes = (s, ch, x, y, w, h) => {
    const N = ch.bars.length; const slot = w / N; const bw = slot * 0.58; const lab = 24, top = 22; const all = ch.bars.flatMap((b) => [b.from, b.to]); const mx = Math.max(0, ...all), mn = Math.min(0, ...all);
    const Y = (v) => y + top + (h - top - lab) * ((mx - v) / ((mx - mn) || 1));
    ch.bars.forEach((b, i) => {
      const bx = x + slot * i + (slot - bw) / 2; const y1 = Y(Math.max(b.from, b.to)), y2 = Y(Math.min(b.from, b.to)); const col = b.total ? P.ink : b.value >= 0 ? P.good : P.bad;
      R(s, bx, y1, bw, Math.max(1.5, y2 - y1), col, { shape: p.ShapeType.rect, rr: 0 });
      if (i < N - 1) s.addShape(p.ShapeType.line, { x: u(bx + bw), y: u(Y(b.to)), w: u(slot - bw), h: 0, line: { color: '9A8C8E', width: 0.75, dashType: 'dash' } });
      const ty = b.total || b.value >= 0 ? y1 - 20 : y2 + 2; T(s, b.total ? C.fmtVal(b.to, 'money') : b.label, bx - 20, ty, bw + 40, 18, { fs: 10, b: true, c: col, a: 'center' });
      T(s, b.name, x + slot * i, y + h - lab + 4, slot, 18, { fs: 9.5, c: P.mut, a: 'center' });
    });
    s.addShape(p.ShapeType.line, { x: u(x), y: u(Y(0)), w: u(w), h: 0, line: { color: hx(P.ink), width: 1 } });
  };
  const hd = (t, a = 'left') => ({ text: t, options: { bold: true, color: hx(P.beige), fill: { color: hx(P.acc) }, align: a } });
  const tbl = (s, rows, x, y, w, colW, fs = 11) => s.addTable(rows, { x: u(x), y: u(y), w: u(w), colW: colW.map(u), fontFace: F, fontSize: fs, color: hx(P.ink), border: { type: 'solid', color: hx(P.line), pt: 0.5 }, fill: { color: 'FFFFFF' }, margin: 0.05, rowH: 0.3, autoPage: false });
  const dc = (d, fav) => ({ text: d == null ? '—' : pctTxt(d), options: { align: 'right', bold: fav != null, color: hx(fav === true ? P.good : fav === false ? P.bad : P.mut) } });
  const chipFill = { good: P.good, stable: '#6B7C93', watch: '#D69E2E', bad: P.bad, na: P.na, high: P.bad, medium: '#D69E2E', low: '#6B7C93' };
  const SH = [P.ink, P.deep, P.acc, P.acc2];

  slides.forEach((d, k) => {
    const s = p.addSlide(); const n = k + 1;
    if (d.type === 'cover') {
      s.background = { color: hx(P.acc) };
      s.addShape(p.ShapeType.ellipse, { x: u(560), y: u(-260), w: u(1100), h: u(1240), fill: { color: hx(P.ink), transparency: 45 }, line: { color: hx(P.ink), transparency: 100 } });
      s.addShape(p.ShapeType.rect, { x: u(80), y: u(408), w: u(120), h: u(4), fill: { color: hx(P.gold) }, line: { color: hx(P.gold), transparency: 100 } });
      T(s, company.name || 'FinLens', 80, 64, 700, 30, { fs: 16, b: true, c: P.beige }); T(s, 'Báo cáo cho Nhà đầu tư', 80, 92, 700, 22, { fs: 11, c: P.beige });
      T(s, '→', 1100, 50, 110, 80, { fs: 54, c: P.beige, a: 'right' });
      // tự ngắt dòng tại khoảng trắng gần giữa (tránh PowerPoint tự xuống dòng sai khi thiếu font)
      const ws = d.title.split(' '); let cut = 0, best = Infinity; for (let i = 1; i < ws.length; i++) { const dd = Math.abs(ws.slice(0, i).join(' ').length - d.title.length / 2); if (dd < best) { best = dd; cut = i; } }
      T(s, ws.length > 3 ? ws.slice(0, cut).join(' ') + '\n' + ws.slice(cut).join(' ') : d.title, 80, 150, 1100, 240, { fs: d.title.length > 60 ? 36 : 46, b: true, c: P.beige, v: 'bottom' });
      T(s, `Kỳ phân tích: ${d.period}`, 80, 424, 900, 26, { fs: 15, b: true, c: 'FFFFFF' }); T(s, `${d.subtitle}${company.ticker ? ' · ' + company.ticker : ''}`, 80, 448, 900, 26, { fs: 14, c: 'FFFFFF' });
      T(s, `Đơn vị: ${calc.unit || ''}`, 80, 630, 500, 26, { fs: 14, c: 'FFFFFF' });
      R(s, 780, 610, 420, 60, P.beige, { rr: 0.3 }); T(s, 'FinLens · Financial Statement Analyzer', 780, 610, 420, 60, { fs: 13, b: true, a: 'center', v: 'middle' });
      return;
    }
    bg(s);
    if (d.type === 'profile') {
      T(s, d.name, 64, 56, 560, 30, { fs: 16, b: true }); T(s, 'Hồ sơ công ty', 64, 110, 560, 56, { fs: 36, b: true });
      T(s, d.paras.map((x) => clip(x, 420)).join('\n\n'), 64, 176, 540, 300, { fs: 12.5, fit: 'shrink' });
      R(s, 760, 0, 520, 24, P.gold, { shape: p.ShapeType.rect, rr: 0 }); card(s, 720, 56, 500, 120 + Math.ceil(d.facts.length / 2) * 66);
      T(s, 'Thông tin chính', 746, 76, 450, 24, { fs: 13.5, b: true });
      d.facts.forEach(([kk, v], i) => { const fx = 746 + (i % 2) * 230, fy = 112 + Math.floor(i / 2) * 66; R(s, fx, fy, 218, 56, P.bg, { rr: 0.15 }); T(s, kk, fx + 12, fy + 6, 200, 16, { fs: 9, c: P.mut }); T(s, clip(v, 40), fx + 12, fy + 24, 200, 28, { fs: 11.5, b: true, fit: 'shrink' }); });
      R(s, 0, 570, 690, 150, P.acc, { shape: p.ShapeType.rect, rr: 0 }); T(s, 'Điều nhà đầu tư quan tâm', 64, 590, 600, 22, { fs: 12.5, b: true, c: 'FFFFFF' }); T(s, clip(d.focus, 260), 64, 614, 600, 86, { fs: 11.5, c: P.beige, fit: 'shrink' });
    } else if (d.type === 'purpose') {
      T(s, 'Mục đích của báo cáo', 0, 50, W, 60, { fs: 36, b: true, a: 'center' }); R(s, 490, 380, 300, 340, P.gold, { rr: 0.1 });
      d.items.forEach((x, i) => { const cx = 110 + i * 364; s.addShape(p.ShapeType.hexagon, { x: u(cx), y: u(210), w: u(330), h: u(300), fill: { color: 'FFFFFF' }, line: { color: 'FFFFFF', transparency: 100 }, shadow: { type: 'outer', color: '560B18', opacity: 0.1, blur: 10, offset: 3, angle: 90 } });
        s.addShape(p.ShapeType.ellipse, { x: u(cx + 117), y: u(160), w: u(96), h: u(96), fill: { color: hx(SH[i + 1]) }, line: { color: 'FFFFFF', width: 5 } }); T(s, String(i + 1).padStart(2, '0'), cx + 117, 160, 96, 96, { fs: 22, b: true, c: 'FFFFFF', a: 'center', v: 'middle' });
        T(s, x.title || '', cx + 50, 280, 230, 28, { fs: 14.5, b: true, c: P.acc, a: 'center' }); T(s, clip(x.text, 170), cx + 50, 312, 230, 150, { fs: 11.5, a: 'center', fit: 'shrink' }); });
    } else if (d.type === 'agenda') {
      T(s, 'Nội dung báo cáo', 0, 50, W, 60, { fs: 36, b: true, a: 'center' });
      d.items.forEach((x, i) => { const cx = i % 2 ? 704 : 64, cy = 160 + Math.floor(i / 2) * 240; card(s, cx, cy, 512, 200); T(s, x.title, cx + 40, cy + 30, 400, 30, { fs: 17, b: true, c: P.acc, a: i % 2 ? 'right' : 'left', extra: i % 2 ? { x: u(cx + 72) } : {} }); T(s, x.text, cx + (i % 2 ? 72 : 40), cy + 66, 400, 70, { fs: 12.5, a: i % 2 ? 'right' : 'left' });
        s.addShape(p.ShapeType.ellipse, { x: u(i % 2 ? 594 : 478), y: u(cy + 40), w: u(84), h: u(84), fill: { color: hx(SH[i]) }, line: { color: 'FFFFFF', width: 5 } }); T(s, x.no, i % 2 ? 594 : 478, cy + 40, 84, 84, { fs: 22, b: true, c: 'FFFFFF', a: 'center', v: 'middle' }); });
    } else if (d.type === 'summary') {
      head(s, 64, 48, 900, { kicker: 'Tóm tắt', title: 'Bức tranh cho nhà đầu tư' });
      R(s, 64, 150, 1152, 84, P.acc, { rr: 0.25 }); T(s, d.headline, 90, 150, 1100, 84, { fs: 15, b: true, c: P.beige, v: 'middle', fit: 'shrink' });
      d.kpis.forEach(({ r, note }, i) => { const x = 64 + (i % 3) * 286, y = 254 + Math.floor(i / 3) * 196; card(s, x, y, 270, 180);
        T(s, `${r.name} · ${r.code} · ${r.last.period}`, x + 18, y + 14, 236, 36, { fs: 9.5, c: P.mut, fit: 'shrink' }); T(s, C.fmtVal(r.last.value, r.fmt), x + 18, y + 50, 236, 44, { fs: 24, b: true });
        T(s, H_.deltaTxt(r), x + 18, y + 98, 236, 20, { fs: 9.5, b: true, c: r.favorable === true ? P.good : r.favorable === false ? P.bad : P.mut }); if (note) T(s, clip(note, 80), x + 18, y + 122, 236, 48, { fs: 9, c: P.mut, fit: 'shrink' }); });
      d.overall.forEach((o, i) => { const y = 254 + i * 130; card(s, 946, y, 270, 116); T(s, o.title, 966, y + 16, 140, 24, { fs: 13.5, b: true }); R(s, 1090, y + 16, 110, 26, chipFill[o.level], { rr: 0.5 }); T(s, o.label, 1090, y + 16, 110, 26, { fs: 9.5, b: true, c: 'FFFFFF', a: 'center', v: 'middle' }); T(s, `${o.s.good} tốt · ${o.s.stable} ổn định · ${o.s.watch} cần theo dõi · ${o.s.bad} yếu`, 966, y + 54, 236, 50, { fs: 10, c: P.mut }); });
    } else if (d.type === 'stmt') {
      const t = d.table; nchart(s, d.chart, 64, 56, 560, d.bullets && d.bullets.length ? 380 : 600); if (d.bullets && d.bullets.length) bullets(s, d.bullets.slice(0, 3), 64, 452, 560, 200, 12);
      const y = head(s, 660, 48, 556, d, 32);
      tbl(s, [[hd('Khoản mục'), hd(t.prevP, 'right'), hd(t.lastP, 'right'), hd('Δ', 'right')], ...t.rows.map((r) => [{ text: clip(r.name, 34), options: { bold: r.total } }, { text: money(r.prev, t.sc.k), options: { align: 'right', bold: r.total } }, { text: money(r.last, t.sc.k), options: { align: 'right', bold: r.total } }, dc(r.d, r.fav)])], 660, y, 556, [236, 120, 120, 80], 10.5);
      T(s, t.sc.note + ' · Δ: xanh = thuận lợi, đỏ = bất lợi', 660, 668, 556, 18, { fs: 9, c: P.mut });
    } else if (d.type === 'duo' || d.type === 'bs') {
      const y = head(s, 64, 48, 1152, d, 32); const hh = d.bullets && d.bullets.length ? 360 : 640 - y; const wd = d.charts.length > 1 ? 564 : 1152;
      d.charts.forEach((c, i) => nchart(s, c, 64 + i * 588, y, wd, Math.min(hh, 640 - y))); if (d.bullets && d.bullets.length) bullets(s, d.bullets.slice(0, 3), 64, y + 372, 1152, 640 - y - 372, 12);
    } else if (d.type === 'cash' || d.type === 'equity') {
      const y = head(s, 64, 48, 430, d, 32); card(s, 64, y, 430, 60 + d.items.length * 54);
      d.items.forEach((x, i) => { const yy = y + 22 + i * 54; const col = x.total ? P.ink : x.neg ? P.bad : P.good; s.addShape(p.ShapeType.ellipse, { x: u(86), y: u(yy), w: u(40), h: u(40), fill: { color: hx(col) }, line: { color: hx(col), transparency: 100 } }); T(s, String(i + 1).padStart(2, '0'), 86, yy, 40, 40, { fs: 11, b: true, c: 'FFFFFF', a: 'center', v: 'middle' }); T(s, x.name, 140, yy, 200, 40, { fs: 12.5, v: 'middle' }); T(s, x.v, 330, yy, 150, 40, { fs: 12.5, b: true, c: col, a: 'right', v: 'middle' }); });
      T(s, d.note + (d.type === 'equity' ? ' · *Thay đổi khác = VCSH cuối − đầu − lãi sau thuế' : ''), 64, y + 66 + d.items.length * 54, 430, 34, { fs: 9, c: P.mut });
      nchart(s, d.wf, 526, 80, 690, 560);
    } else if (d.type === 'dupont') {
      const y = head(s, 64, 48, 520, d, 32); nchart(s, d.chart, 64, y, 520, d.bullets.length ? 300 : 640 - y); if (d.bullets.length) bullets(s, d.bullets.slice(0, 3), 64, y + 312, 520, 640 - y - 312, 11.5);
      tbl(s, [[hd('Mã'), hd('Thành phần'), ...d.periods.map((x) => hd(String(x), 'right'))], ...d.rows.map((r) => [r.code, { text: clip(r.name, 30), options: { bold: /roe/.test(r.id) } }, ...d.periods.map((pp) => ({ text: C.fmtVal(r.values[per.indexOf(pp)], r.fmt), options: { align: 'right', bold: /roe/.test(r.id) } }))])], 616, 80, 600, [56, 254, ...d.periods.map(() => 290 / d.periods.length)], 10.5);
      T(s, 'ROE (3 bước) = Biên LN ròng × Vòng quay TS × Đòn bẩy.', 616, 660, 600, 18, { fs: 9, c: P.mut });
    } else if (d.type === 'rating') {
      T(s, d.kicker.toUpperCase(), 64, 48, 600, 20, { fs: 10.5, b: true, c: P.gold }); T(s, d.title, 64, 70, 900, 46, { fs: 28, b: true });
      R(s, 1030, 78, 186, 32, chipFill[d.overall.overall], { rr: 0.5 }); T(s, 'Tổng quan: ' + d.overall.overallLabel, 1030, 78, 186, 32, { fs: 11, b: true, c: 'FFFFFF', a: 'center', v: 'middle' });
      T(s, d.sub + ' · mức chấm do code', 64, 118, 1152, 22, { fs: 11.5, c: P.mut });
      tbl(s, [[hd('Mã'), hd('Chỉ số'), hd(d.prevP, 'right'), hd(d.lastP, 'right'), hd('Δ', 'right'), hd('Mức'), hd('Lý do')], ...d.rows.map((r) => { const cf = chipFill[r.rating]; return [r.code, clip(r.name, 40), { text: r.prev, options: { align: 'right' } }, { text: r.last, options: { align: 'right' } }, { text: r.deltaPct == null ? '—' : (r.deltaPct > 0 ? '+' : '') + r.deltaPct.toLocaleString('vi-VN') + '%', options: { align: 'right', color: hx(r.rating === 'good' ? P.good : r.rating === 'bad' ? P.bad : P.mut) } }, { text: r.ratingLabel, options: { bold: true, color: 'FFFFFF', fill: { color: hx(cf) }, align: 'center' } }, { text: clip(r.note, 70), options: { color: hx(P.mut), fontSize: 9 } }]; })], 64, 150, 1152, [56, 300, 110, 110, 80, 116, 380], 10);
    } else if (d.type === 'section') {
      if (d.chart) nchart(s, d.chart, 64, 64, 640, 576); const x = d.chart ? 740 : 64, w = d.chart ? 476 : 1152; const y = head(s, x, 56, w, d, 30); bullets(s, d.bullets.slice(0, 6), x, y, w, 640 - y, 13);
    } else if (d.type === 'theses') {
      [[280, 316], [322, 358], [4, 40]].forEach((ar, i) => { s.addShape(p.ShapeType.blockArc, { x: u(-300), y: u(110), w: u(660), h: u(660), fill: { color: hx(SH[i]) }, line: { color: hx(SH[i]), transparency: 100 }, angleRange: ar, arcThicknessRatio: 0.79 }); const m = ((ar[0] + ar[1]) / 2 + (i === 2 ? 0 : 0)) * Math.PI / 180; T(s, '0' + (i + 1), 30 + 230 * Math.cos(m) - 30, 440 + 230 * Math.sin(m) - 20, 60, 40, { fs: 22, b: true, c: 'FFFFFF', a: 'center', v: 'middle' }); });
      T(s, d.title, 460, 50, 760, 56, { fs: 34, b: true });
      const big = d.items.length <= 3; const step = big ? 150 : Math.min(96, 560 / d.items.length);
      d.items.forEach((x, i) => { const y = 130 + i * step; s.addShape(p.ShapeType.ellipse, { x: u(460), y: u(y), w: u(56), h: u(56), fill: { color: hx(P.acc) }, line: { color: hx(P.gold), width: 3 } }); T(s, String(i + 1), 460, y, 56, 56, { fs: 15, b: true, c: 'FFFFFF', a: 'center', v: 'middle' });
        T(s, x.title || 'Luận điểm ' + (i + 1), 532, y, 690, big ? 32 : 24, { fs: big ? 19 : 14, b: true, c: P.acc }); T(s, clip(x.text, d.items.length > 4 ? 150 : 230) + ((x.codes || []).length ? ` (${x.codes.join(', ')})` : ''), 532, y + (big ? 34 : 24), 690, step - (big ? 40 : 28), { fs: big ? 14 : 11, fit: 'shrink' }); });
    } else if (d.type === 'watch' || d.type === 'risks') {
      head(s, 64, 48, 900, { kicker: d.type === 'watch' ? 'Theo dõi' : 'Rủi ro', title: d.title });
      const rows = d.type === 'watch' ? [[hd('#'), hd('Việc cần theo dõi / luận điểm'), hd('Vì sao')], ...d.items.slice(0, 9).map((x, i) => [String(x.priority || i + 1), { text: clip(x.text, 140), options: { bold: true } }, { text: clip(x.why, 140), options: { color: hx(P.mut) } }])]
        : [[hd('Mức'), hd('Rủi ro'), hd('Bằng chứng')], ...d.items.slice(0, 9).map((x) => { const cf = chipFill[x.level] || chipFill.medium; return [{ text: { high: 'Cao', medium: 'Trung bình', low: 'Thấp' }[x.level] || 'Trung bình', options: { bold: true, color: 'FFFFFF', fill: { color: hx(cf) }, align: 'center' } }, clip(x.text, 200), (x.codes || []).join(', ')]; })];
      tbl(s, rows, 64, 140, 1152, d.type === 'watch' ? [60, 600, 492] : [130, 862, 160], 11.5);
    } else if (d.type === 'assume') {
      head(s, 64, 48, 900, { kicker: 'Giới hạn', title: d.title }); card(s, 64, 140, 1152, 500); bullets(s, d.items.slice(0, 10), 96, 164, 1090, 460, 13);
    } else if (d.type === 'appendix') {
      T(s, 'PHỤ LỤC', 64, 48, 400, 20, { fs: 10.5, b: true, c: P.gold }); T(s, d.title, 64, 70, 1100, 46, { fs: 26, b: true });
      tbl(s, [[hd('Mã'), hd('Chỉ số'), hd('Công thức'), ...d.show.map((x) => hd(String(x), 'right'))], ...d.rows.map((r) => [r.code, clip(r.name, 38), { text: clip(r.formula, 56), options: { color: hx(P.mut), fontSize: 8.5 } }, ...d.show.map((_, i) => ({ text: C.fmtVal(r.values[i + d.off], r.fmt), options: { align: 'right' } }))])], 64, 130, 1152, [56, 330, 386, ...d.show.map(() => 380 / d.show.length)], 9.5);
    } else if (d.type === 'end') {
      T(s, d.name, 64, 56, 560, 30, { fs: 16, b: true }); T(s, 'Cảm ơn', 64, 120, 560, 60, { fs: 40, b: true }); T(s, `Báo cáo phân tích kỳ ${d.period} dành cho nhà đầu tư.`, 64, 190, 560, 30, { fs: 14 });
      ['Số liệu tính bằng code, công thức theo file Excel mẫu', 'Mức đánh giá chỉ số do code chấm, model chỉ giải thích', 'Xem phụ lục để đối chiếu công thức từng mã M#'].forEach((x, i) => { R(s, 64, 246 + i * 52, 36, 36, P.gold, { rr: 0.2 }); T(s, x, 116, 246 + i * 52, 480, 36, { fs: 12.5, v: 'middle' }); });
      card(s, 660, 420, 560, 180); T(s, 'Lưu ý', 690, 444, 500, 22, { fs: 13, b: true }); T(s, 'Tài liệu chỉ nhằm mục đích phân tích, không phải khuyến nghị mua / bán / nắm giữ cổ phiếu và không dự báo giá. Kết quả phụ thuộc chất lượng dữ liệu người dùng cung cấp.', 690, 472, 500, 110, { fs: 11.5, c: P.mut });
      R(s, 0, 610, 620, 110, P.acc, { shape: p.ShapeType.rect, rr: 0 }); T(s, 'FinLens · Financial Statement Analyzer', 64, 630, 540, 24, { fs: 13, b: true, c: 'FFFFFF' }); T(s, `${company.name || ''} · ${d.period}`, 64, 658, 540, 22, { fs: 11.5, c: P.beige });
      return;
    }
    foot(s, n);
  });
  await p.writeFile({ fileName: outFile });
  return slides.length;
}

module.exports = { deckHtml, deckPptx, buildDeck, PALETTE: P };
