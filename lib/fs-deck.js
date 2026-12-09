'use strict';
/**
 * Báo cáo Nhà đầu tư — PowerPoint 16:9 theo "Image/report template/template 2.jpg" (đen than · cam · trắng).
 * Slide ít chữ, nhiều biểu đồ IBCS: tiêu đề = thông điệp, không trục Y, không lưới, nhãn trực tiếp, gốc 0,
 * cầu nối thay cho biểu đồ tròn; xanh/đỏ chỉ cho chênh lệch. Bản PDF dạng tài liệu dọc nằm ở lib/fs-doc.js.
 * Toạ độ tính bằng px trên khung 1280×720 (= 13,333 × 7,5 in).
 */
const C = require('./fs-calc.js');
const RT = require('./fs-rate.js');

const P = { ink: '#222221', dark2: '#343333', acc: '#E8731F', mut: '#6F6D6C', soft: '#F3F2F1', line: '#DBD8D6', good: '#2F9E5B', bad: '#D63A3A', na: '#9A9795' };
const SERIES = ['#222221', '#E8731F', '#8F8C8A', '#BFBCBA'];
const STACK = ['#222221', '#6B6866', '#E8731F', '#A5A2A0'];
const W = 1280, IN = 96;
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
const scaleMoneySpec = (spec) => {
  if (spec && spec.fmt === 'days') return { ...spec, note: spec.note || 'Đơn vị: ngày' };
  if (!spec || spec.fmt !== 'money') return spec; const sc = scaleOf(spec.series.flatMap((s) => s.values), spec.unit);
  return { ...spec, k: sc.k, note: sc.note, series: spec.series.map((s) => ({ ...s, values: s.values.map((v) => (v == null ? null : v / sc.k)) })) };
};
const vlab = (v, fmt) => (v == null ? '' : fmt === 'days' ? Math.round(v).toLocaleString('vi-VN') : C.fmtVal(v, fmt));

// ---------- nhận xét số liệu đi kèm biểu đồ: code tính, chỉ mô tả, không suy diễn nguyên nhân ----------
const num = (v, d = 1) => v.toLocaleString('vi-VN', { maximumFractionDigits: d });
function moveTxt(a, b, fmt) {
  if (a == null || b == null) return '';
  if (a === b) return 'đi ngang';
  const dir = b > a ? 'tăng' : 'giảm'; const d = Math.abs(b - a);
  if (fmt === 'pct') return `${dir} ${num(d * 100)} điểm %`;
  if (fmt === 'days') return `${dir} ${num(d, 0)} ngày`;
  if (fmt === 'x') return `${dir} ${num(d, 2)}x`;
  if (a * b < 0) return `đổi từ ${vlab(a, fmt)} sang ${b < 0 ? 'âm' : 'dương'}`;
  return a === 0 ? dir : `${dir} ${num((d / Math.abs(a)) * 100)}%`;
}
function chartFacts(ch) {
  if (!ch) return [];
  if (ch.type === 'wf') {
    const bars = ch.bars; const first = bars[0], last = bars[bars.length - 1]; const steps = bars.filter((b) => !b.total);
    const up = steps.filter((b) => b.value > 0).sort((a, b) => b.value - a.value)[0], down = steps.filter((b) => b.value < 0).sort((a, b) => a.value - b.value)[0];
    return [
      first.total && last.total ? `${last.name} ${C.fmtVal(last.to, 'money')}, ${moveTxt(first.to, last.to, 'money')} so với ${first.name} (${C.fmtVal(first.to, 'money')}).` : '',
      up ? `Bổ sung nhiều nhất: ${up.name.replace('*', '')} ${up.label}.` : '',
      down ? `Kéo giảm nhiều nhất: ${down.name.replace('*', '')} ${down.label}.` : 'Không có khoản mục nào kéo giảm trong kỳ.',
    ].filter(Boolean);
  }
  const per = ch.periods; const known = (q) => q.values.map((v, i) => [v, per[i]]).filter(([v]) => v != null);
  const list = ch.series.filter((q) => known(q).length);
  if (!list.length) return [];
  if (ch.type === 'stack100') {
    return [...list].sort((a, b) => known(b).pop()[0] - known(a).pop()[0]).slice(0, 3).map((q) => {
      const k = known(q); const [v0, p0] = k[0], [v1, p1] = k[k.length - 1];
      return `${q.name}: ${C.fmtVal(v1, 'pct')} năm ${p1}` + (k.length > 1 ? `, ${moveTxt(v0, v1, 'pct')} so với ${p0}.` : '.');
    });
  }
  const line = (q) => { const k = known(q); const [v1, p1] = k[k.length - 1]; const prev = k[k.length - 2]; return `${q.name} ${p1}: ${vlab(v1, ch.fmt)}` + (prev ? `, ${moveTxt(prev[0], v1, ch.fmt)} so với ${prev[1]}.` : '.'); };
  const range = (q) => { const k = [...known(q)].sort((a, b) => b[0] - a[0]); const hi = k[0], lo = k[k.length - 1]; return `${list.length > 1 ? q.name + ': c' : 'C'}ao nhất ${vlab(hi[0], ch.fmt)} (${hi[1]}), thấp nhất ${vlab(lo[0], ch.fmt)} (${lo[1]}).`; };
  return list.length === 1 ? [line(list[0]), range(list[0])] : [...list.slice(0, 3).map(line), ...(list.length < 3 ? [range(list[0])] : [])];
}
function varianceFacts(t) {
  const rows = t.rows.filter((r) => r.d != null);
  const say = (head, r) => (r ? `${head}: ${r.name} ${pctTxt(r.d)} (${money(r.prev, t.sc.k)} → ${money(r.last, t.sc.k)}).` : '');
  const by = (a, fn) => [...a].sort(fn)[0];
  const up = by(rows.filter((r) => r.d > 0), (a, b) => b.d - a.d), down = by(rows.filter((r) => r.d < 0), (a, b) => a.d - b.d);
  const bad = by(rows.filter((r) => r.fav === false && r !== up && r !== down), (a, b) => Math.abs(b.d) - Math.abs(a.d));
  return [say('Tăng mạnh nhất', up), say('Giảm mạnh nhất', down), say('Bất lợi đáng chú ý', bad)].filter(Boolean);
}

// ======================================================================
// MÔ HÌNH BỘ SLIDE
// ======================================================================
function buildDeck(rep, calc, company, H_) {
  const per = calc.periods; const period = `${per[0]}–${per[per.length - 1]}`;
  const theme = { ...H_.THEME, series: SERIES, stack: STACK };
  const chart = (id) => scaleMoneySpec(H_.chartSpec(id, calc, theme));
  const st = rep.statements || {}; const S = (k) => st[k] || {};
  const rated = RT.rateAll(calc);
  const slides = []; const add = (type, d = {}) => slides.push({ type, ...d });
  const parts = ['Tổng quan', 'Kết quả kinh doanh', 'Dòng tiền', 'Bảng cân đối & vốn', 'Sinh lời trên vốn', 'Luận điểm & rủi ro'];
  const div = (i) => add('divider', { no: String(i + 1).padStart(2, '0'), title: parts[i] });
  /** slide biểu đồ: 1–2 biểu đồ, tiêu đề là thông điệp; mỗi biểu đồ có nhận xét số liệu, thêm nhận định của AI nếu có */
  const texts = (a) => (a || []).map((x) => (typeof x === 'string' ? x : x && x.text) || '').filter(Boolean);
  const charts = (kicker, message, list, notes) => { const ch = list.filter(Boolean); if (ch.length) add('chart', { kicker, message, charts: ch, facts: ch.map(chartFacts), notes: texts(notes).slice(0, 2) }); };
  const says = (k) => (texts(S(k).bullets).length ? S(k).bullets : S(k).assessment);
  const val = (id) => { const r = calc.ratios.find((x) => x.id === id && x.available); return r && r.last ? `${r.name}: ${C.fmtVal(r.last.value, r.fmt)}` : ''; };
  const msg = (text, ...ids) => text || ids.map(val).filter(Boolean).join(' · ');

  add('cover', { title: rep.title || 'Báo cáo tài chính dành cho Nhà đầu tư', subtitle: rep.subtitle || company.name || '', period, year: String(per[per.length - 1]) });
  add('agenda', { items: parts });
  div(0);
  add('summary', { message: rep.headline || '', kpis: H_.kpiList(rep, calc, 'investor'), overall: rated.tables.map((t) => ({ title: t.title.replace(/^Bảng \d — /, ''), level: t.overall, label: t.overallLabel, s: t.summary })) });
  div(1);
  charts('P&L', S('pnl').message || 'Doanh số thuần và lãi sau thuế qua các kỳ', [chart('rev_ni')], says('pnl'));
  const pnl = stmtRows(calc, 'pnl', PNL_ROWS);
  if (pnl) add('variance', { kicker: 'P&L', message: `Khoản mục thay đổi thế nào: ${pnl.prevP} → ${pnl.lastP}`, table: pnl, facts: varianceFacts(pnl), notes: texts(S('pnl').assessment).slice(0, 1) });
  charts('P&L', msg(S('pnl').detail, 'gross_margin', 'ros'), [chart('margins'), chart('growth')], texts(S('pnl').assessment).slice(1));
  div(2);
  const cb = cashBridge(calc);
  if (cb) charts('Cash Flow', S('cf').message || `Cầu nối tiền kỳ ${cb.period}`, [wfSpec(cb, `Cầu nối tiền ${cb.period}`)], says('cf'));
  charts('Cash Flow', msg(S('cf').detail, 'fcf'), [chart('cash_flow'), chart('fcf')], S('cf').assessment);
  div(3);
  charts('Balance Sheet', S('bs').message || 'Cơ cấu tài sản và nguồn vốn', [chart('assets_struct'), chart('funding_struct')], says('bs'));
  const bs = stmtRows(calc, 'bs', BS_ROWS);
  if (bs) add('variance', { kicker: 'Balance Sheet', message: S('bs').detail || `Khoản mục thay đổi thế nào: ${bs.prevP} → ${bs.lastP}`, table: bs, facts: varianceFacts(bs), notes: texts(S('bs').assessment).slice(0, 1) });
  charts('Thanh khoản & đòn bẩy', msg('', 'current_ratio', 'debt_ratio'), [chart('liquidity'), chart('leverage')]);
  const eb = equityBridge(calc);
  if (eb) charts('Vốn chủ sở hữu', S('equity').message || `Cầu nối vốn chủ kỳ ${eb.period}`, [wfSpec(eb, `Cầu nối vốn chủ ${eb.period}`)], says('equity'));
  charts('Vốn lưu động', msg('', 'dso', 'dio'), [chart('turnover_days')]);
  div(4);
  charts('DuPont', msg(S('dupont').message, 'dp_roe3'), [chart('dupont_roe')], says('dupont'));
  for (const sec of rep.sections || []) if (sec.chart && sec.chart !== 'none') charts(sec.title, sec.message || sec.title, [chart(sec.chart)], sec.bullets);
  for (const t of rated.tables) {
    const rows = t.groups.flatMap((g) => g.rows);
    for (let i = 0; i < rows.length; i += 15) add('score', { kicker: t.title.replace(/^Bảng \d — /, ''), message: `Bảng điểm chỉ số — tổng quan: ${t.overallLabel}${i ? ' (tiếp)' : ''}`, rows: rows.slice(i, i + 15), lastP: rated.periodLast });
  }
  div(5);
  const theses = (rep.theses || []).filter((x) => x && (x.title || x.text));
  if (theses.length) add('cards', { kicker: 'Luận điểm đầu tư', message: 'Luận điểm chính và bằng chứng', items: theses.slice(0, 6).map((x) => ({ title: x.title || '', text: x.text, tag: (x.codes || []).join(', ') })) });
  const LV = { high: 'cao', medium: 'trung bình', low: 'thấp' };
  if ((rep.risks || []).length) add('cards', { kicker: 'Rủi ro', message: 'Rủi ro cần cân nhắc', items: rep.risks.slice(0, 6).map((x) => ({ title: 'Mức ' + (LV[x.level] || LV.medium), text: x.text, tag: (x.codes || []).join(', '), level: x.level || 'medium' })) });
  if ((rep.actions || []).length) add('cards', { kicker: 'Khuyến nghị theo dõi', message: 'Việc cần làm trước kỳ báo cáo tiếp theo', items: rep.actions.slice(0, 6).map((x, i) => ({ title: 'Ưu tiên ' + (x.priority || i + 1), text: x.text, tag: '' })) });
  add('end', { name: company.name || '', period });
  return slides;
}

// ======================================================================
// POWERPOINT
// ======================================================================
/**
 * Hoa văn bìa đo từ "template 2.jpg" (hệ toạ độ trang mẫu 1190×1624): các thanh bo tròn nghiêng 29°, mờ dần về phía dưới trái,
 * xen kẽ một hàng liền và một hàng đứt đôi. k = tỉ lệ phóng, ox/oy = vị trí gốc trang mẫu trên khung w×h.
 */
function pillsSvg(w, h, k, ox, oy) {
  const bar = (x, y, len) => `<rect x="${-len}" y="-73" width="${len + 73}" height="146" rx="73" fill="url(#pill)" transform="translate(${x} ${y}) rotate(-29)"/>`;
  let g = '';
  for (let i = -1; i < 5; i++) { const y = 65 + i * 316; g += bar(1110, y, 360) + bar(1110, y + 158, 850) + bar(680, y + 237, 350); }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><defs><linearGradient id="pill" x1="0" x2="1"><stop offset="0" stop-color="#474645" stop-opacity="0"/><stop offset=".55" stop-color="#474645" stop-opacity=".85"/><stop offset="1" stop-color="#4A4948"/></linearGradient></defs><g transform="translate(${ox} ${oy}) scale(${k})">${g}</g></svg>`;
}
/** ảnh nền bìa 16:9 (PowerPoint không tô được gradient bằng pptxgenjs nên dùng ảnh dựng sẵn từ pillsSvg(1280, 720, 0.72, 412, 0)) */
const COVER_BG = require('path').join(__dirname, 'assets', 'cover-noir.png');

const hx = (c) => c.replace('#', '');
const u = (px) => Math.round((px / IN) * 1000) / 1000;
/** tự ngắt tiêu đề tại khoảng trắng gần giữa (PowerPoint tự xuống dòng sai khi thiếu font) */
const twoLines = (t) => { const w = String(t).split(' '); if (t.length <= 28 || w.length < 4) return t; let cut = 1, best = Infinity; for (let i = 1; i < w.length; i++) { const d = Math.abs(w.slice(0, i).join(' ').length - t.length / 2); if (d < best) { best = d; cut = i; } } return w.slice(0, cut).join(' ') + '\n' + w.slice(cut).join(' '); };
const firstSentence = (t, n) => { const s = String(t || ''); const m = s.match(/^.*?[.!?;](\s|$)/); return clip(m && m[0].length > 30 ? m[0].trim() : s, n); };

/** pptxgenjs ghi cứng Arial trong biểu đồ gốc → đổi hết sang Quicksand */
async function quicksandOnly(file) {
  const fs = require('fs'); const zip = await require('jszip').loadAsync(fs.readFileSync(file));
  for (const name of Object.keys(zip.files).filter((n) => /^ppt\/(charts|slides)\/[^/]+\.xml$/.test(n))) zip.file(name, (await zip.file(name).async('string')).replace(/typeface="Arial"/g, `typeface="${F}"`));
  fs.writeFileSync(file, await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' }));
}

async function deckPptx(rep, calc, company, H_, outFile) {
  const PptxGenJS = require('pptxgenjs'); const p = new PptxGenJS(); p.layout = 'LAYOUT_WIDE'; p.theme = { headFontFace: 'Quicksand', bodyFontFace: 'Quicksand' }; p.title = rep.title || 'Báo cáo Nhà đầu tư'; p.company = company.name || '';
  const slides = buildDeck(rep, calc, company, H_); const per = calc.periods; const period = `${per[0]}–${per[per.length - 1]}`;
  const T = (s, text, x, y, w, h, o = {}) => s.addText(String(text ?? ''), { x: u(x), y: u(y), w: u(w), h: u(h), fontFace: F, fontSize: o.fs || 14, color: hx(o.c || P.ink), bold: !!o.b, align: o.a || 'left', valign: o.v || 'top', margin: 0, fit: o.fit, ...(o.extra || {}) });
  const R = (s, x, y, w, h, fill, o = {}) => s.addShape(o.shape || p.ShapeType.rect, { x: u(x), y: u(y), w: u(w), h: u(h), fill: { color: hx(fill) }, line: { color: hx(fill), transparency: 100 }, ...(o.rotate ? { rotate: o.rotate } : {}), ...(o.rr != null ? { rectRadius: o.rr } : {}) });
  const LINE = (s, x, y, w, c = P.line, pt = 0.75) => s.addShape(p.ShapeType.line, { x: u(x), y: u(y), w: u(w), h: 0, line: { color: hx(c), width: pt } });
  const pills = (s) => s.addImage({ path: COVER_BG, x: 0, y: 0, w: u(W), h: u(720) });
  const logo = (s, x, y) => { R(s, x, y, 26, 11, P.acc); R(s, x, y + 15, 26, 11, P.acc); T(s, company.name || 'FinLens', x + 38, y - 1, 520, 28, { fs: 13, b: true, c: '#FFFFFF', v: 'middle' }); };
  const foot = (s, n) => { LINE(s, 56, 684, 1168); T(s, `${company.name || ''} · Báo cáo Nhà đầu tư · ${period}`, 56, 692, 800, 18, { fs: 9, c: P.mut }); T(s, n, 1124, 692, 100, 18, { fs: 9, b: true, c: P.acc, a: 'right' }); };
  const head = (s, d) => { R(s, 56, 34, 40, 6, P.acc); T(s, d.kicker.toUpperCase(), 108, 28, 800, 18, { fs: 10.5, b: true, c: P.acc, extra: { charSpacing: 2 } }); T(s, d.message, 56, 54, 1168, 64, { fs: d.message.length > 80 ? 19 : 25, b: true, v: 'middle', fit: 'shrink' }); };

  const nchart = (s, ch, x, y, w, h) => {
    if (ch.type === 'col') {
      const abs = ch.series.flatMap((q) => q.values).filter((v) => v != null).map(Math.abs).sort((a, b) => b - a); const q3 = abs[Math.floor(abs.length * 0.25)] || 0;
      if (abs.length > 3 && q3 > 0 && abs[0] > 5 * q3) { T(s, ch.title, x, y, w, 20, { fs: 12.5, b: true }); T(s, 'Cột quá lớn được cắt ngắn; số ghi trên nhãn là số thật', x, y + 20, w, 16, { fs: 9, c: P.mut }); LINE(s, x, y + 40, w); return colShapes(s, ch, x, y + 52, w, h - 56, q3 * 3); }
    }
    T(s, ch.title, x, y, w, 20, { fs: 12.5, b: true }); if (ch.note) T(s, ch.note, x, y + 20, w, 16, { fs: 9, c: P.mut }); LINE(s, x, y + 40, w);
    if (ch.type === 'wf') return wfShapes(s, ch, x, y + 52, w, h - 56);
    const labels = ch.periods.map(String); const code = ch.fmt === 'pct' ? '0.0%' : ch.fmt === 'x' ? '0.00"x"' : ch.fmt === 'days' ? '0' : '#,##0';
    const common = { x: u(x), y: u(y + 46), w: u(w), h: u(h - 46), showLegend: ch.series.length > 1, legendPos: 't', legendFontFace: F, legendFontSize: 11, legendColor: hx(P.ink), catAxisLabelFontFace: F, catAxisLabelFontSize: 11, catAxisLabelColor: hx(P.mut), catAxisLabelPos: 'low', catAxisLineShow: true, catAxisLineColor: hx(P.ink), valAxisHidden: true, valGridLine: { style: 'none' }, catGridLine: { style: 'none' }, showValue: true, dataLabelFontFace: F, dataLabelFontSize: 10, dataLabelFontBold: true, dataLabelFormatCode: code, chartColors: ch.series.map((q) => hx(q.color)) };
    if (ch.type === 'stack100') s.addChart(p.charts.BAR, ch.series.map((q) => ({ name: q.name, labels, values: q.values.map((v) => (v == null ? 0 : Math.round(v * 1000) / 10)) })), { ...common, showLegend: true, barDir: 'col', barGrouping: 'percentStacked', barGapWidthPct: 45, dataLabelFormatCode: '0"%"', dataLabelColor: 'FFFFFF' });
    else if (ch.type === 'line') s.addChart(p.charts.LINE, ch.series.map((q) => ({ name: q.name, labels, values: q.values })), { ...common, lineSize: 2.75, lineDataSymbol: 'none', dataLabelPosition: 't', ...(ch.series.length > 1 ? { showValue: false, showDataTable: true, showDataTableKeys: true, showDataTableHorzBorder: true, showDataTableVertBorder: false, showDataTableOutline: false, dataTableFontSize: 9, dataTableFormatCode: code, showLegend: false } : {}) });
    else s.addChart(p.charts.BAR, ch.series.map((q) => ({ name: q.name, labels, values: q.values.map((v) => (v == null ? 0 : v)) })), { ...common, barDir: 'col', barGrouping: 'clustered', barGapWidthPct: 40, dataLabelPosition: 'outEnd' });
  };
  const wfShapes = (s, ch, x, y, w, h) => {
    const N = ch.bars.length; const slot = w / N; const bw = slot * 0.56; const lab = 26, top = 24; const all = ch.bars.flatMap((b) => [b.from, b.to]); const mx = Math.max(0, ...all), mn = Math.min(0, ...all);
    const Y = (v) => y + top + (h - top - lab - 20) * ((mx - v) / ((mx - mn) || 1));
    ch.bars.forEach((b, i) => {
      const bx = x + slot * i + (slot - bw) / 2; const y1 = Y(Math.max(b.from, b.to)), y2 = Y(Math.min(b.from, b.to)); const col = b.total ? P.ink : b.value >= 0 ? P.good : P.bad;
      R(s, bx, y1, bw, Math.max(1.5, y2 - y1), col);
      if (i < N - 1) s.addShape(p.ShapeType.line, { x: u(bx + bw), y: u(Y(b.to)), w: u(slot - bw), h: 0, line: { color: '9A9795', width: 0.75, dashType: 'dash' } });
      T(s, b.total ? C.fmtVal(b.to, 'money') : b.label, bx - 30, b.total || b.value >= 0 ? y1 - 22 : y2 + 3, bw + 60, 20, { fs: 12, b: true, c: col, a: 'center' });
      T(s, b.name, x + slot * i, y + h - lab + 4, slot, 20, { fs: 11, c: P.mut, a: 'center' });
    });
    LINE(s, x, Y(0), w, P.ink, 1);
  };
  const colShapes = (s, ch, x, y, w, h, cap) => {
    const N = ch.periods.length, K = ch.series.length; const cl = (v) => Math.max(-cap, Math.min(cap, v)); const all = ch.series.flatMap((q) => q.values).filter((v) => v != null).map(cl);
    const mx = Math.max(0, ...all), mn = Math.min(0, ...all); const Y = (v) => y + 40 + (h - 100) * ((mx - cl(v)) / ((mx - mn) || 1)); const slot = w / N, bw = (slot * 0.72) / K;
    ch.series.forEach((q, k2) => { R(s, x + k2 * 200, y, 12, 12, q.color); T(s, q.name, x + k2 * 200 + 18, y - 2, 170, 18, { fs: 11 }); });
    ch.periods.forEach((pp, i) => {
      ch.series.forEach((q, k2) => { const v = q.values[i]; if (v == null) return; const bx = x + slot * i + slot * 0.14 + bw * k2; const yy = Y(v), y0 = Y(0);
        R(s, bx, Math.min(yy, y0), bw * 0.9, Math.max(1.5, Math.abs(yy - y0)), q.color);
        if (Math.abs(v) > cap) R(s, bx - 2, v > 0 ? yy + 10 : yy - 16, bw * 0.9 + 4, 5, '#FFFFFF', { rotate: 345 });
        T(s, vlab(v, ch.fmt), bx - 24, v >= 0 ? yy - 18 - (k2 % 2) * 12 : yy + 2 + (k2 % 2) * 12, bw * 0.9 + 48, 16, { fs: 9, b: true, a: 'center' }); });
      T(s, pp, x + slot * i, y + h - 20, slot, 18, { fs: 11, c: P.mut, a: 'center' });
    });
    LINE(s, x, Y(0), w, P.ink, 1);
  };
  /** IBCS: thanh ngang chênh lệch % so kỳ trước, trục 0 ở giữa, xanh = thuận lợi, đỏ = bất lợi */
  const variance = (s, t) => {
    const rows = t.rows; const step = Math.min(46, 500 / rows.length); const cx = 800, half = 164;
    const cap = Math.min(1.5, Math.max(0.05, ...rows.map((r) => Math.abs(r.d || 0))));
    const th = (x, t2, w, a = 'right') => T(s, t2, x, 130, w, 18, { fs: 10, b: true, c: P.mut, a });
    th(56, 'Khoản mục', 300, 'left'); th(358, t.prevP, 100); th(474, t.lastP, 100); th(cx - half, 'Thay đổi % so kỳ trước', half * 2, 'center');
    rows.forEach((r, i) => {
      const y = 154 + i * step; LINE(s, 56, y, 518, r.total ? P.ink : P.line, r.total ? 1.25 : 0.5);
      T(s, r.name, 56, y, 300, step, { fs: 11.5, b: r.total, v: 'middle', fit: 'shrink' }); T(s, money(r.prev, t.sc.k), 358, y, 100, step, { fs: 11.5, c: P.mut, a: 'right', v: 'middle' }); T(s, money(r.last, t.sc.k), 474, y, 100, step, { fs: 11.5, b: true, a: 'right', v: 'middle' });
      if (r.d == null) return; const len = Math.max(2, Math.min(1, Math.abs(r.d) / cap) * (half - 66)); const col = r.fav === true ? P.good : r.fav === false ? P.bad : P.na; const up = r.d >= 0;
      R(s, up ? cx : cx - len, y + step * 0.2, len, step * 0.6, col); T(s, pctTxt(r.d), up ? cx + len + 4 : cx - len - 66, y, 62, step, { fs: 11, b: true, c: col, a: up ? 'left' : 'right', v: 'middle' });
    });
    s.addShape(p.ShapeType.line, { x: u(cx), y: u(150), w: 0, h: u(rows.length * step + 8), line: { color: hx(P.ink), width: 1 } });
    T(s, t.sc.note + ' · xanh = thuận lợi, đỏ = bất lợi, xám = không đánh giá', 56, 662, 700, 16, { fs: 9, c: P.mut });
  };
  const bullets = (s, list, x, y, w, h, fs) => { if (list.length) s.addText(list.map((t) => ({ text: t, options: { bullet: { indent: 11 }, breakLine: true, paraSpaceAfter: 5 } })), { x: u(x), y: u(y), w: u(w), h: u(h), fontFace: F, fontSize: fs, color: hx(P.ink), margin: 0, valign: 'top', fit: 'shrink' }); };
  /** cột nhận xét cạnh biểu đồ: nhận định của AI (nếu có) rồi đến số liệu do code tính */
  const panel = (s, notes, facts, x, y, w, h) => {
    R(s, x, y, w, h, P.soft); R(s, x, y, w, 5, P.acc);
    const list = notes.map((t) => firstSentence(t, 150)); let top = y + 20;
    if (list.length) { const hh = Math.min(h * 0.42, list.length * (w > 280 ? 82 : 110)); T(s, 'Nhận định', x + 16, top, w - 32, 22, { fs: 13, b: true, c: P.acc }); bullets(s, list, x + 16, top + 30, w - 32, hh, 12); top += hh + 42; }
    T(s, 'Số liệu cho thấy', x + 16, top, w - 32, 22, { fs: 13, b: true }); bullets(s, facts, x + 16, top + 30, w - 32, y + h - top - 40, 12);
  };
  const chipFill = { good: P.good, stable: '#6B7684', watch: '#C98A12', bad: P.bad, na: P.na, high: P.bad, medium: '#C98A12', low: '#6B7684' };

  slides.forEach((d, k) => {
    const s = p.addSlide(); const n = k + 1;
    if (d.type === 'cover') {
      s.background = { color: hx(P.ink) }; pills(s); logo(s, 64, 56);
      T(s, d.year, 60, 268, 600, 100, { fs: 66, c: P.acc, v: 'bottom' });
      T(s, twoLines(d.title), 64, 374, 780, 130, { fs: d.title.length > 56 ? 30 : 38, b: true, c: '#FFFFFF', extra: { lineSpacingMultiple: 0.95 } });
      T(s, d.subtitle, 64, 530, 760, 32, { fs: 18, b: true, c: '#FFFFFF' }); LINE(s, 64, 622, 1152, '#8F8C8A');
      T(s, `Kỳ phân tích\n${d.period}`, 856, 638, 170, 40, { fs: 10, c: '#D5D2D0' }); T(s, `Đơn vị tiền\n${calc.unit || '—'}`, 1046, 638, 170, 40, { fs: 10, c: '#D5D2D0' });
    } else if (d.type === 'end') {
      s.background = { color: hx(P.ink) }; pills(s); logo(s, 80, 64);
      T(s, 'Cảm ơn', 80, 280, 600, 80, { fs: 48, b: true, c: '#FFFFFF' }); T(s, `${d.name} · ${d.period}`, 80, 372, 600, 30, { fs: 16, c: P.acc });
      T(s, 'Tài liệu chỉ nhằm mục đích phân tích, không phải khuyến nghị mua / bán / nắm giữ cổ phiếu và không dự báo giá. Số liệu do code tính từ dữ liệu người dùng cung cấp.', 80, 600, 580, 70, { fs: 11, c: '#BFBCBA' });
    } else if (d.type === 'agenda') {
      s.background = { color: hx(P.ink) }; T(s, 'Nội dung', 80, 70, 600, 70, { fs: 40, b: true, c: '#FFFFFF' }); LINE(s, 80, 170, 1120, '#6B6866');
      d.items.forEach((x, i) => { const cx = 80 + (i % 2) * 580, cy = 210 + Math.floor(i / 2) * 140; T(s, String(i + 1).padStart(2, '0'), cx, cy, 100, 60, { fs: 34, b: true, c: P.acc }); T(s, x, cx + 108, cy, 420, 60, { fs: 20, b: true, c: '#FFFFFF', v: 'middle' }); LINE(s, cx, cy + 84, 520, '#4A4847'); });
    } else if (d.type === 'divider') {
      s.background = { color: hx(P.ink) }; pills(s);
      T(s, d.no, 80, 200, 400, 160, { fs: 110, b: true, c: P.acc }); T(s, d.title, 80, 390, 660, 90, { fs: 38, b: true, c: '#FFFFFF' }); R(s, 80, 500, 90, 6, P.acc);
    } else {
      s.background = { color: 'FFFFFF' };
      if (d.type === 'summary') {
        head(s, { kicker: 'Tóm tắt điều hành', message: d.message });
        d.kpis.forEach(({ r }, i) => { const x = 56 + (i % 3) * 292, y = 156 + Math.floor(i / 3) * 250; LINE(s, x, y, 268, P.ink, 1.5);
          T(s, r.name, x, y + 12, 268, 40, { fs: 12, b: true, fit: 'shrink' }); T(s, C.fmtVal(r.last.value, r.fmt), x, y + 58, 268, 70, { fs: 34, b: true, c: P.acc, fit: 'shrink' });
          T(s, H_.deltaTxt(r), x, y + 134, 268, 22, { fs: 11, b: true, c: r.favorable === true ? P.good : r.favorable === false ? P.bad : P.mut }); T(s, `${r.code} · ${r.last.period}`, x, y + 160, 268, 18, { fs: 9, c: P.mut }); });
        R(s, 944, 140, 280, 520, P.soft);
        d.overall.forEach((o, i) => { const y = 164 + i * 164; T(s, o.title, 968, y, 232, 24, { fs: 14, b: true }); R(s, 968, y + 34, 130, 28, chipFill[o.level]); T(s, o.label, 968, y + 34, 130, 28, { fs: 11, b: true, c: '#FFFFFF', a: 'center', v: 'middle' }); T(s, `${o.s.good} tốt · ${o.s.stable} ổn định\n${o.s.watch} cần theo dõi · ${o.s.bad} yếu`, 968, y + 74, 232, 50, { fs: 11, c: P.mut }); });
      } else if (d.type === 'chart') {
        head(s, d);
        if (d.charts.length === 1) { // biểu đồ bên trái, nhận xét bên phải
          nchart(s, d.charts[0], 56, 138, 820, 528);
          panel(s, d.notes, d.facts[0], 912, 138, 312, 528);
        } else { // hai biểu đồ cạnh nhau, nhận xét ngay dưới từng biểu đồ
          const h = d.notes.length ? 360 : 392;
          d.charts.forEach((c, i) => {
            const x = 56 + i * 608; nchart(s, c, x, 134, 560, h);
            R(s, x, 134 + h + 10, 560, 3, P.acc); bullets(s, d.facts[i].slice(0, 3), x, 134 + h + 22, 560, 108, 11);
          });
          if (d.notes.length) { R(s, 56, 634, 1168, 40, P.soft); s.addText([{ text: 'Nhận định:  ', options: { bold: true, color: hx(P.acc) } }, { text: firstSentence(d.notes[0], 170) }], { x: u(70), y: u(634), w: u(1140), h: u(40), fontFace: F, fontSize: 11.5, color: hx(P.ink), margin: 0, valign: 'middle', fit: 'shrink' }); }
        }
      } else if (d.type === 'variance') {
        head(s, d); variance(s, d.table); panel(s, d.notes, d.facts, 976, 134, 248, 540);
      } else if (d.type === 'score') {
        head(s, d);
        d.rows.forEach((r, i) => { const x = 56 + (i % 3) * 392, y = 140 + Math.floor(i / 3) * 105; R(s, x, y, 374, 93, P.soft); R(s, x, y, 7, 93, chipFill[r.rating]);
          T(s, r.name, x + 20, y + 8, 340, 32, { fs: 11, b: true, fit: 'shrink' }); T(s, r.last, x + 20, y + 44, 210, 38, { fs: 20, b: true, fit: 'shrink' }); T(s, r.ratingLabel, x + 230, y + 50, 132, 24, { fs: 11, b: true, c: chipFill[r.rating], a: 'right' }); });
        T(s, `Giá trị kỳ ${d.lastP} · mức chấm do code`, 56, 668, 600, 14, { fs: 9, c: P.mut });
      } else if (d.type === 'cards') {
        head(s, d); const cols = Math.min(3, d.items.length); const w = (1168 - (cols - 1) * 24) / cols; const h = d.items.length > 3 ? 254 : 500;
        d.items.forEach((x, i) => { const cx = 56 + (i % cols) * (w + 24), cy = 146 + Math.floor(i / cols) * (h + 18); R(s, cx, cy, w, h, P.soft); R(s, cx, cy, w, 6, x.level ? chipFill[x.level] : P.acc);
          T(s, String(i + 1).padStart(2, '0'), cx + 22, cy + 22, 80, 40, { fs: 24, b: true, c: P.acc }); T(s, x.title, cx + 22, cy + 70, w - 44, 30, { fs: 15, b: true, fit: 'shrink' }); T(s, firstSentence(x.text, 160), cx + 22, cy + 108, w - 44, h - 144, { fs: 13, fit: 'shrink' }); if (x.tag) T(s, x.tag, cx + 22, cy + h - 28, w - 44, 18, { fs: 9, c: P.mut }); });
      }
      foot(s, n);
    }
  });
  await p.writeFile({ fileName: outFile });
  await quicksandOnly(outFile);
  return slides.length;
}

module.exports = { deckPptx, buildDeck, quicksandOnly, pillsSvg, PALETTE: P, SERIES, STACK, data: { chartFacts, varianceFacts, esc, clip, money, inkOn, lastN, stmtRows, cashBridge, equityBridge, wfSpec, scaleMoneySpec, vlab } };
