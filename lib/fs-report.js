'use strict';
/**
 * Báo cáo cho 2 đối tượng (Chủ doanh nghiệp / Nhà đầu tư) từ report.json do model viết + số liệu do code tính.
 *   pre(audience):  in số liệu 3 báo cáo + danh mục biểu đồ vào prompt
 *   post(audience): thay token số → report.resolved.json (nội dung đã chốt). CHƯA dựng file xuất.
 *   previewHtml():  xem trước 2–4 trang theo mẫu đã chọn
 *   exportReport(): dựng .html, .pdf (Edge/Chrome headless), .pptx (biểu đồ gốc) theo mẫu + định dạng người dùng chọn
 * 3 mẫu theo 3 template trong Image/report template/: navy (xanh navy + mint), noir (than + cam), sun (vàng + đen).
 * Biểu đồ theo IBCS: không trục Y, nhãn trực tiếp, gốc 0, không lưới, ≤4 phân đoạn.
 */
const fs = require('fs');
const path = require('path');
const cp = require('child_process');
const S = require('./fs-store.js');
const C = require('./fs-calc.js');
const T = require('./fs-tokens.js');
const ST = require('./fs-stage.js');

// ---------- mẫu (màu lấy đúng từ ảnh template) ----------
const THEMES = {
  navy: { id: 'navy', name: 'Navy & Mint', desc: 'Annual report xanh navy, nhấn xanh mint — trang trọng, rõ ràng', image: 'template 1.jpg',
    cv: '#12294B', cv2: '#0A1A36', cvt: '#FFFFFF', cem: '#3DD68C', ac: '#3DD68C', act: '#14A56B', ink: '#12294B', mut: '#5B6B85', soft: '#EEF3F9', line: '#D5DEEA', bar: '#12294B', bart: '#FFFFFF', good: '#1FA971', bad: '#E5484D',
    series: ['#12294B', '#3DD68C', '#8A97AB', '#4F78B8'], stack: ['#12294B', '#4F78B8', '#3DD68C', '#CBD5E3'] },
  noir: { id: 'noir', name: 'Noir & Orange', desc: 'Than chì + cam cháy — hiện đại, mạnh mẽ như báo cáo CSR', image: 'template 2.jpg',
    cv: '#1F1F1F', cv2: '#111111', cvt: '#FFFFFF', cem: '#E8742A', ac: '#E8742A', act: '#E8742A', ink: '#1F1F1F', mut: '#6B645E', soft: '#F5EFE8', line: '#E6DCCF', bar: '#1F1F1F', bart: '#FFFFFF', good: '#2E9E6B', bad: '#D64545',
    series: ['#1F1F1F', '#E8742A', '#9A948C', '#C9B8A8'], stack: ['#1F1F1F', '#6E6862', '#E8742A', '#E6DCCF'] },
  sun: { id: 'sun', name: 'Sunshine Yellow', desc: 'Vàng tươi + đen — nổi bật, số liệu to, dễ đọc lướt', image: 'template 3.jpg',
    cv: '#FFE600', cv2: '#FFE600', cvt: '#111111', cem: '#111111', ac: '#FFE600', act: '#111111', ink: '#111111', mut: '#555555', soft: '#FFF8B8', line: '#E8E2A0', bar: '#FFE600', bart: '#111111', good: '#1E9E5A', bad: '#D83B3B',
    series: ['#111111', '#F2CC00', '#8C8C8C', '#CFCFCF'], stack: ['#111111', '#6F6F6F', '#FFE600', '#DADADA'] },
};
const THEME_ORDER = ['navy', 'noir', 'sun'];
const IMG_DIR = path.join(__dirname, '..', 'Image', 'report template');
const themeOf = (id) => THEMES[id] || THEMES.navy;
const listThemes = () => THEME_ORDER.map((id) => { const t = THEMES[id]; return { id, name: t.name, desc: t.desc, colors: [t.cv, t.ac, t.ink, t.soft], hasImage: fs.existsSync(path.join(IMG_DIR, t.image)) }; });
const themeImage = (id) => { const p = path.join(IMG_DIR, themeOf(id).image); return fs.existsSync(p) ? p : null; };

const AUD = {
  owner: { name: 'Chủ doanh nghiệp', file: 'Bao-cao-Chu-doanh-nghiep', lead: 'Báo cáo quản trị — để ra quyết định điều hành', kpiDefault: ['g_rev', 'ros', 'current_ratio', 'debt_ratio', 'fcf', 'dso'] },
  investor: { name: 'Nhà đầu tư', file: 'Bao-cao-Nha-dau-tu', lead: 'Báo cáo đầu tư — để đánh giá chất lượng, rủi ro và giá trị', kpiDefault: ['roe', 'roa', 'ros', 'debt_to_equity', 'fcf_rate', 'g_ni'] },
};
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const rdJson = (p) => { try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch { return null; } };
const lum = (hex) => { const n = parseInt(hex.slice(1), 16); const f = (v) => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }; return .2126 * f(n >> 16) + .7152 * f((n >> 8) & 255) + .0722 * f(n & 255); };
const inkOn = (bg) => (lum(bg) > .45 ? '#1a1a1a' : '#FFFFFF');          // chữ trên nền màu
const textOn = (c) => (lum(c) > .6 ? '#222222' : c);                      // chữ cùng màu cột, nhưng không để màu vàng nhạt trên nền trắng

// ---------- danh mục biểu đồ ----------
const CHARTS = {
  rev_ni: 'Doanh số thuần và Lãi sau thuế theo kỳ (cột)', margins: 'Biên lợi nhuận gộp / EBIT / ròng (đường)', assets_struct: 'Cơ cấu tài sản (cột xếp chồng 100%)', funding_struct: 'Cơ cấu nguồn vốn: nợ ngắn hạn / nợ dài hạn / vốn chủ (cột xếp chồng 100%)',
  liquidity: 'Hệ số thanh toán hiện hành (cột)', leverage: 'Hệ số nợ và Vay/Vốn chủ (đường)', cash_flow: 'CFO / CFI / CFF theo kỳ (cột nhóm)', fcf: 'Dòng tiền tự do FCF (cột)',
  dupont_roe: 'ROE phân rã DuPont: biên ròng, vòng quay TS, đòn bẩy (đường)', turnover_days: 'Kỳ thu tiền bình quân & số ngày tồn kho (cột nhóm)', growth: 'Tăng trưởng doanh số & lãi sau thuế (cột nhóm)',
};
const last = (arr, n) => arr.slice(Math.max(0, arr.length - n));
function chartSpec(id, calc, th = THEMES.navy) {
  const R = (rid) => calc.ratios.find((r) => r.id === rid && r.available);
  const B = (k, key) => (calc.base[k] && calc.base[k][key]) || null;
  const per = calc.periods; const n = per.length;
  const mk = (type, title, series, opt = {}) => {
    series = series.filter((s) => s.values && s.values.some((v) => v != null)); if (!series.length) return null;
    const idx = per.map((_, i) => i).filter((i) => series.some((s) => s.values[i] != null)); const keep = last(idx, opt.max || 8);
    const pal = type === 'stack100' ? th.stack : th.series;
    return { id, type, title, fmt: opt.fmt || 'money', periods: keep.map((i) => per[i]), series: series.map((s, k) => ({ name: s.name, color: pal[k % pal.length], values: keep.map((i) => s.values[i]) })), unit: calc.unit, note: opt.note || '' };
  };
  const rs = (rid, name) => { const r = R(rid); return r ? { name: name || r.name, values: r.values } : { name, values: null }; };
  const frac = (parts, total) => per.map((_, i) => (parts.some((p) => p[i] != null) && total[i] ? parts.reduce((a, p) => a + (p[i] || 0), 0) / total[i] : null));
  const unitNote = 'Đơn vị: ' + (calc.unit || '');
  switch (id) {
    case 'rev_ni': return mk('col', 'Doanh số thuần và Lãi sau thuế', [{ name: 'Doanh số thuần', values: B('pnl', 'nrev') || B('pnl', 'rev') }, { name: 'Lãi sau thuế', values: B('pnl', 'ni') }], { note: unitNote });
    case 'margins': return mk('line', 'Biên lợi nhuận', [rs('gross_margin', 'Biên gộp'), rs('op_margin', 'Biên EBIT'), rs('ros', 'Biên ròng')], { fmt: 'pct' });
    case 'assets_struct': { const ta = B('bs', 'ta'); if (!ta) return null; const z = (a) => a || Array(n).fill(null);
      const sum2 = (a, b) => per.map((_, i) => (((a || [])[i] ?? null) == null && ((b || [])[i] ?? null) == null ? null : ((a || [])[i] || 0) + ((b || [])[i] || 0)));
      const cash = sum2(B('bs', 'cash'), B('bs', 'sti')), arinv = sum2(B('bs', 'ar'), B('bs', 'inv')); const ppe = z(B('bs', 'ppe'));
      const other = per.map((_, i) => (ta[i] == null ? null : ta[i] - (cash[i] || 0) - (arinv[i] || 0) - (ppe[i] || 0)));
      return mk('stack100', 'Cơ cấu tài sản (% tổng tài sản)', [{ name: 'Tài sản cố định', values: frac([ppe], ta) }, { name: 'Phải thu & Tồn kho', values: frac([arinv], ta) }, { name: 'Tiền & đầu tư NH', values: frac([cash], ta) }, { name: 'Khác', values: frac([other], ta) }], { fmt: 'pct' }); }
    case 'funding_struct': { const tle = B('bs', 'tle') || B('bs', 'ta'); if (!tle) return null; const z = (k) => B('bs', k) || Array(n).fill(null);
      return mk('stack100', 'Cơ cấu nguồn vốn (% tổng nguồn vốn)', [{ name: 'Vốn chủ sở hữu', values: frac([z('eq')], tle) }, { name: 'Nợ dài hạn', values: frac([z('ltl')], tle) }, { name: 'Nợ ngắn hạn', values: frac([z('cl')], tle) }], { fmt: 'pct' }); }
    case 'liquidity': return mk('col', 'Hệ số thanh toán hiện hành', [rs('current_ratio', 'Hệ số thanh toán hiện hành')], { fmt: 'x', note: 'Ngưỡng tham chiếu: 1,0x' });
    case 'leverage': return mk('line', 'Đòn bẩy tài chính', [rs('debt_ratio', 'Hệ số nợ'), rs('debt_to_assets', 'Vay / Tổng tài sản')], { fmt: 'pct' });
    case 'cash_flow': return mk('col', 'Lưu chuyển tiền thuần theo hoạt động', [{ name: 'CFO', values: B('cf', 'cfo') }, { name: 'CFI', values: B('cf', 'cfi') }, { name: 'CFF', values: B('cf', 'cff') }], { note: unitNote });
    case 'fcf': return mk('col', 'Dòng tiền tự do (FCF)', [rs('fcf', 'FCF'), { name: 'CFO', values: B('cf', 'cfo') }], { note: unitNote });
    case 'dupont_roe': return mk('line', 'ROE theo DuPont', [rs('dp_roe3', 'ROE'), rs('dp_npm', 'Biên ròng')], { fmt: 'pct' });
    case 'turnover_days': return mk('col', 'Kỳ thu tiền & số ngày tồn kho', [rs('dso', 'Kỳ thu tiền (ngày)'), rs('dio', 'Ngày tồn kho')], { fmt: 'days' });
    case 'growth': return mk('col', 'Tăng trưởng so với kỳ trước', [rs('g_rev', 'Doanh số thuần'), rs('g_ni', 'Lãi sau thuế')], { fmt: 'pct' });
    default: return null;
  }
}

// ---------- SVG (HTML/PDF) ----------
const lab = (v, fmt) => (v == null ? '' : C.fmtVal(v, fmt));
function svgChart(spec, W = 560, H = 250) {
  const P = { l: 14, r: 14, t: 34, b: 28 }; const iw = W - P.l - P.r, ih = H - P.t - P.b; const N = spec.periods.length, K = spec.series.length;
  let g = '';
  const legend = spec.series.map((s, k) => `<g transform="translate(${P.l + k * 150},14)"><rect width="10" height="10" rx="2" fill="${s.color}" stroke="#0002" stroke-width=".5"/><text x="15" y="9" font-size="11" fill="#444">${esc(s.name)}</text></g>`).join('');
  const xlab = (i, cx) => `<text x="${cx}" y="${H - 8}" text-anchor="middle" font-size="11" fill="#555">${esc(spec.periods[i])}</text>`;
  if (spec.type === 'stack100') {
    const bw = Math.min(54, (iw / N) * 0.62); const slot = iw / N;
    for (let i = 0; i < N; i++) {
      let y = P.t + ih; const vals = spec.series.map((s) => s.values[i] || 0); const sum = vals.reduce((a, b) => a + b, 0) || 1;
      spec.series.forEach((s, k) => { const h = (vals[k] / sum) * ih; y -= h; if (h > 0.5) { g += `<rect x="${P.l + slot * i + (slot - bw) / 2}" y="${y}" width="${bw}" height="${h}" fill="${s.color}" stroke="#fff" stroke-width="1"/>`; if (h > 14) g += `<text x="${P.l + slot * i + slot / 2}" y="${y + h / 2 + 4}" text-anchor="middle" font-size="10" fill="${inkOn(s.color)}">${(vals[k] / sum * 100).toFixed(0)}%</text>`; } });
      g += xlab(i, P.l + slot * i + slot / 2);
    }
  } else if (spec.type === 'line') {
    const all = spec.series.flatMap((s) => s.values).filter((v) => v != null); const mn = Math.min(0, ...all), mx = Math.max(...all, 0.0001); const y = (v) => P.t + ih - ((v - mn) / (mx - mn || 1)) * ih; const x = (i) => P.l + 24 + (iw - 48) * (N === 1 ? 0.5 : i / (N - 1));
    if (mn < 0) g += `<line x1="${P.l}" x2="${W - P.r}" y1="${y(0)}" y2="${y(0)}" stroke="#222" stroke-width="1"/>`;
    spec.series.forEach((s) => {
      let seg = []; const flush = () => { if (seg.length > 1) g += `<polyline points="${seg.map((p) => p.join(',')).join(' ')}" fill="none" stroke="${s.color}" stroke-width="2.4"/>`; seg = []; };
      s.values.forEach((v, i) => { if (v == null) flush(); else seg.push([x(i), y(v)]); }); flush();
      s.values.forEach((v, i) => { if (v != null) g += `<text x="${x(i)}" y="${y(v) - 7}" text-anchor="middle" font-size="10" font-weight="600" fill="${textOn(s.color)}">${esc(lab(v, spec.fmt))}</text>`; });
    });
    for (let i = 0; i < N; i++) g += xlab(i, x(i));
  } else {
    const all = spec.series.flatMap((s) => s.values).filter((v) => v != null); const mx = Math.max(...all, 0), mn = Math.min(...all, 0); const span = (mx - mn) || 1;
    const y = (v) => P.t + ih * ((mx - v) / span); const y0 = y(0); const slot = iw / N; const gw = slot * 0.7; const bw = gw / K;
    for (let i = 0; i < N; i++) {
      spec.series.forEach((s, k) => {
        const v = s.values[i]; if (v == null) return; const x0 = P.l + slot * i + (slot - gw) / 2 + bw * k; const yy = y(v); const h = Math.abs(yy - y0);
        g += `<rect x="${x0}" y="${Math.min(yy, y0)}" width="${bw * 0.92}" height="${Math.max(h, 1)}" fill="${s.color}"${lum(s.color) > .6 ? ' stroke="#00000030" stroke-width=".6"' : ''}/>`;
        g += `<text x="${x0 + bw * 0.46}" y="${v >= 0 ? yy - 4 : yy + 12}" text-anchor="middle" font-size="${K > 2 ? 8.5 : 10}" font-weight="600" fill="${textOn(s.color)}">${esc(lab(v, spec.fmt))}</text>`;
      });
      g += xlab(i, P.l + slot * i + slot / 2);
    }
    g += `<line x1="${P.l}" x2="${W - P.r}" y1="${y0}" y2="${y0}" stroke="#222" stroke-width="1"/>`;
  }
  return `<svg viewBox="0 0 ${W} ${H}" width="100%" xmlns="http://www.w3.org/2000/svg" font-family="Quicksand, Segoe UI, Arial, sans-serif" role="img" aria-label="${esc(spec.title)}">${spec.series.length > 1 || spec.type === 'stack100' ? legend : ''}${g}</svg>`;
}

// ---------- KPI ----------
function kpiList(rep, calc, aud) {
  const out = []; const seen = new Set(); const byCode = Object.fromEntries(calc.ratios.map((r) => [r.code, r]));
  for (const k of rep.kpis || []) { const r = byCode[String(k.code || '').toUpperCase()]; if (r && r.available && !seen.has(r.code)) { seen.add(r.code); out.push({ r, note: String(k.note || '') }); } }
  for (const id of AUD[aud].kpiDefault) { if (out.length >= 4) break; const r = calc.ratios.find((x) => x.id === id && x.available); if (r && !seen.has(r.code)) { seen.add(r.code); out.push({ r, note: '' }); } }
  return out.slice(0, 6);
}
const sgn = { maximumFractionDigits: 1, minimumFractionDigits: 1, signDisplay: 'exceptZero' };
const deltaTxt = (r) => { if (!r.prev || r.delta == null) return ''; const d = r.fmt === 'pct' ? (r.delta * 100).toLocaleString('vi-VN', sgn) + ' điểm %' : r.deltaPct != null ? (r.deltaPct * 100).toLocaleString('vi-VN', sgn) + '%' : ''; return `${d} so với ${r.prev.period}`; };
const deltaCol = (r, th) => (r.favorable === true ? th.good : r.favorable === false ? th.bad : '#8C8C8C');

// ---------- HTML (xem trước + PDF) ----------
const CSS = (th) => `
  @import url('https://fonts.googleapis.com/css2?family=Quicksand:wght@400;500;600;700&display=swap');
  @page{size:A4;margin:0}*{box-sizing:border-box}html{-webkit-print-color-adjust:exact;print-color-adjust:exact}
  :root{--cv:${th.cv};--cv2:${th.cv2};--cvt:${th.cvt};--cem:${th.cem};--ac:${th.ac};--act:${th.act};--ink:${th.ink};--mut:${th.mut};--soft:${th.soft};--line:${th.line};--bar:${th.bar};--bart:${th.bart}}
  body{margin:0;font:13px/1.55 'Quicksand','Segoe UI',Arial,sans-serif;color:var(--ink);background:#fff}
  .page{width:210mm;height:297mm;padding:16mm 15mm 14mm;position:relative;overflow:hidden;page-break-after:always;background:#fff}.page:last-child{page-break-after:auto}
  .cover{background:linear-gradient(155deg,var(--cv2),var(--cv));color:var(--cvt);padding:30mm 20mm;display:flex;flex-direction:column;justify-content:space-between}
  .cover::before{content:"";position:absolute;inset:0;pointer-events:none;background:repeating-linear-gradient(135deg,rgba(255,255,255,.045) 0 46px,transparent 46px 120px)}
  .t-sun .cover::before{background:none}
  .cover>*{position:relative}.cover .eye{letter-spacing:.2em;text-transform:uppercase;font-size:12px;opacity:.85;font-weight:600}
  .cover h1{font-size:46px;line-height:1.08;margin:18px 0 10px;font-weight:700;letter-spacing:-.01em}.cover h1 em{font-style:normal;color:var(--cem)}
  .t-sun .cover h1{font-size:54px;text-transform:uppercase;font-weight:800}
  .cover .sub{font-size:19px;opacity:.9}.cover .meta{font-size:12px;padding-top:12px;border-top:1px solid color-mix(in srgb,var(--cvt) 35%,transparent)}
  .cover .line{position:absolute;left:20mm;right:20mm;bottom:16mm;height:3px;background:linear-gradient(90deg,var(--ac) 0 45%,color-mix(in srgb,var(--cvt) 25%,transparent) 45%)}
  .t-sun .cover .line{background:#111;height:6px}
  .sec-h{display:flex;align-items:center;gap:14px;background:var(--bar);color:var(--bart);padding:13px 18px;margin:0 0 14px}
  .sec-h .no{font-weight:800;font-size:24px;color:var(--ac)}.sec-h h2{margin:0;font-size:21px;font-weight:700;color:inherit}
  .t-noir .sec-h{background:none;color:var(--ink);padding:0 0 8px;border-bottom:3px solid var(--ac)}.t-noir .sec-h .no{font-size:38px}
  .t-sun .sec-h{text-transform:uppercase}.t-sun .sec-h .no{background:#fff;color:#111;border-radius:50%;width:44px;height:44px;display:grid;place-items:center;font-size:19px}
  .msg{font-size:15px;font-weight:700;color:var(--ink);margin:10px 0 10px}
  .head{background:var(--soft);border-left:6px solid var(--ac);padding:13px 16px;font-size:15px;font-weight:600;margin:0 0 14px}.t-sun .head{border-left-color:#111}
  .kpis{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin:12px 0}
  .kpi{border:1px solid var(--line);border-left:5px solid var(--ac);padding:10px 12px;background:#fff}.t-sun .kpi{background:var(--soft);border-left-color:#111}
  .kpi small{color:var(--mut);display:block;font-size:11px}.kpi b{font-size:26px;color:var(--ink);display:block;line-height:1.2;font-weight:800}.kpi em{font-style:normal;font-size:11px;font-weight:600}.kpi p{margin:4px 0 0;font-size:11px;color:var(--mut)}
  ul{margin:6px 0;padding-left:18px}li{margin:3px 0}.chart{border:1px solid var(--line);padding:8px 10px;margin:8px 0}.chart .t{font-weight:700;font-size:12px}.chart .n{font-size:10.5px;color:var(--mut)}
  h3{font-size:15px;margin:16px 0 6px}
  table{border-collapse:collapse;width:100%;font-size:11px}th{text-align:left;border-bottom:2px solid var(--ac);padding:4px 6px;color:var(--ink)}.t-sun th{border-bottom-color:#111}td{padding:3px 6px;border-bottom:1px solid var(--line)}td.n,th.n{text-align:right;font-variant-numeric:tabular-nums}
  .tag{display:inline-block;padding:1px 9px;border-radius:99px;font-size:10.5px;font-weight:700;color:#fff}.high{background:${th.bad}}.medium{background:#E0A030}.low{background:#8C8C8C}
  .foot{position:absolute;left:15mm;right:15mm;bottom:6mm;font-size:10px;color:var(--mut);display:flex;justify-content:space-between;border-top:1px solid var(--line);padding-top:4px}
  .assume{font-size:11px;color:var(--mut)}
  .pv{background:#e9e9ee;padding:14px;display:flex;flex-wrap:wrap;gap:14px;justify-content:center;align-content:flex-start}.pv .page{margin:0;flex:none;box-shadow:0 4px 18px rgba(0,0,0,.18)}`;

function buildPages(rep, calc, company, aud, th, charts) {
  const A = AUD[aud]; const kp = kpiList(rep, calc, aud); const per = calc.periods; const lastP = per[per.length - 1];
  const risk = { high: 'Cao', medium: 'Trung bình', low: 'Thấp' };
  const words = String(rep.title || 'Báo cáo tài chính').split(' '); const tail = words.pop(); const title = `${esc(words.join(' '))} <em>${esc(tail)}</em>`;
  const foot = (n) => `<div class="foot"><span>${esc(company.name || '')} · ${esc(A.name)} · ${esc(rep.period || (per[0] + '–' + lastP))}</span><span>Số liệu tính bằng công thức của file Excel mẫu · trang ${n}</span></div>`;
  const pages = [];
  pages.push({ tag: 'cover', html: (n) => `<section class="page cover"><div><div class="eye">${esc(A.lead)}</div><h1>${title}</h1><div class="sub">${esc(rep.subtitle || company.name || '')}</div></div><div class="meta">${esc(company.name || '')}${company.ticker ? ' · ' + esc(company.ticker) : ''} · Kỳ phân tích ${esc(per[0])}–${esc(lastP)} · Đơn vị: ${esc(calc.unit || '')}<br>Dành cho: ${esc(A.name)}</div><div class="line"></div></section>` });
  pages.push({ tag: 'summary', html: (n) => `<section class="page"><div class="sec-h"><span class="no">01</span><h2>Tóm tắt điều hành</h2></div><div class="head">${esc(rep.headline || '')}</div><div class="kpis">${kp.map(({ r, note }) => `<div class="kpi"><small>${esc(r.name)} (${esc(r.code)}) · ${esc(r.last.period)}</small><b>${esc(C.fmtVal(r.last.value, r.fmt))}</b><em style="color:${deltaCol(r, th)}">${esc(deltaTxt(r))}</em>${note ? `<p>${esc(note)}</p>` : ''}</div>`).join('')}</div>${(rep.risks || []).length ? `<h3>Rủi ro chính</h3><ul>${(rep.risks || []).slice(0, 4).map((x) => `<li><span class="tag ${esc(x.level || 'medium')}">${esc(risk[x.level] || 'Trung bình')}</span> ${esc(x.text)}</li>`).join('')}</ul>` : ''}${foot(n)}</section>` });
  (rep.sections || []).forEach((sec, i) => {
    const ch = charts[sec.chart];
    pages.push({ tag: 'section', html: (n) => `<section class="page"><div class="sec-h"><span class="no">${String(i + 2).padStart(2, '0')}</span><h2>${esc(sec.title)}</h2></div><div class="msg">${esc(sec.message || '')}</div>${ch ? `<div class="chart"><div class="t">${esc(ch.title)}</div>${svgChart(ch)}${ch.note ? `<div class="n">${esc(ch.note)}</div>` : ''}</div>` : ''}${(sec.bullets || []).length ? `<ul>${sec.bullets.slice(0, 5).map((b) => `<li>${esc(b)}</li>`).join('')}</ul>` : ''}${foot(n)}</section>` });
  });
  pages.push({ tag: 'actions', html: (n) => `<section class="page"><div class="sec-h"><span class="no">${String((rep.sections || []).length + 2).padStart(2, '0')}</span><h2>${aud === 'owner' ? 'Hành động đề xuất' : 'Luận điểm đầu tư & điểm cần theo dõi'}</h2></div><table><tr><th>#</th><th>${aud === 'owner' ? 'Hành động' : 'Luận điểm / việc cần theo dõi'}</th><th>Lý do</th></tr>${(rep.actions || []).map((x, i) => `<tr><td>${esc(x.priority || i + 1)}</td><td>${esc(x.text)}</td><td>${esc(x.why || '')}</td></tr>`).join('')}</table>${(rep.risks || []).length ? `<h3>Rủi ro</h3><table><tr><th>Mức</th><th>Rủi ro</th><th>Mã</th></tr>${rep.risks.map((x) => `<tr><td><span class="tag ${esc(x.level || 'medium')}">${esc(risk[x.level] || 'Trung bình')}</span></td><td>${esc(x.text)}</td><td>${esc((x.codes || []).join(', '))}</td></tr>`).join('')}</table>` : ''}${(rep.assumptions || []).length ? `<h3>Giả định & giới hạn</h3><ul class="assume">${rep.assumptions.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}${foot(n)}</section>` });
  const rows = calc.ratios.filter((r) => r.available); const show = last(per, 6); const off = per.length - show.length;
  pages.push({ tag: 'appendix', html: (n) => `<section class="page"><div class="sec-h"><span class="no">A</span><h2>Phụ lục — Bảng chỉ số và công thức</h2></div><table><tr><th>Mã</th><th>Chỉ số</th><th>Công thức</th>${show.map((p) => `<th class="n">${esc(p)}</th>`).join('')}</tr>${rows.map((r) => `<tr><td>${esc(r.code)}</td><td>${esc(r.name)}</td><td>${esc(r.formula)}</td>${show.map((p, i) => `<td class="n">${esc(C.fmtVal(r.values[i + off], r.fmt))}</td>`).join('')}</tr>`).join('')}</table>${foot(n)}</section>` });
  return pages;
}
const chartsFor = (rep, calc, th) => { const out = {}; for (const id of new Set((rep.sections || []).map((x) => x.chart).filter(Boolean))) { const sp = chartSpec(id, calc, th); if (sp) out[id] = sp; } return out; };
function buildHtml(rep, calc, company, aud, th, opt = {}) {
  let pages = buildPages(rep, calc, company, aud, th, chartsFor(rep, calc, th));
  if (opt.maxPages) {   // xem trước 2–4 trang: bìa, tóm tắt, mục đầu tiên, hành động
    const pick = ['cover', 'summary', 'section', 'actions'].slice(0, Math.max(2, Math.min(4, opt.maxPages)));
    const out = []; for (const tag of pick) { const p = pages.find((x) => x.tag === tag && !out.includes(x)); if (p) out.push(p); } pages = out;
  }
  return `<!doctype html><html lang="vi"><head><meta charset="utf-8"><title>${esc(rep.title || 'Báo cáo')}</title><style>${CSS(th)}</style></head><body class="t-${th.id}${opt.maxPages ? ' pv' : ''}">${pages.map((p, i) => p.html(i + 1)).join('\n')}${opt.maxPages ? '<script>function f(){document.body.style.zoom=Math.min(1,(innerWidth-56)/(2*794+14))}f();onresize=f</script>' : ''}</body></html>`;
}

// ---------- PDF qua Edge/Chrome headless ----------
function findBrowser() {
  const c = [process.env.BIE_BROWSER, 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/microsoft-edge'].filter(Boolean);
  return c.find((p) => { try { return fs.statSync(p).isFile(); } catch { return false; } }) || null;
}
function htmlToPdf(htmlPath, pdfPath) {
  const b = findBrowser(); if (!b) return { ok: false, error: 'Không tìm thấy Microsoft Edge / Google Chrome để xuất PDF (đã tạo file .html — mở bằng trình duyệt rồi In → Lưu PDF).' };
  const prof = path.join(require('os').tmpdir(), 'fsa-pdf-' + process.pid + '-' + Date.now());
  const url = 'file:///' + htmlPath.replace(/\\/g, '/').replace(/^\//, '').split('/').map((s, i) => (i === 0 && /^[A-Za-z]:$/.test(s) ? s : encodeURIComponent(s))).join('/');
  const r = cp.spawnSync(b, ['--headless=new', '--disable-gpu', '--no-sandbox', '--no-pdf-header-footer', '--run-all-compositor-stages-before-draw', '--virtual-time-budget=4000', '--user-data-dir=' + prof, '--print-to-pdf=' + pdfPath, url], { timeout: 90000, windowsHide: true, encoding: 'utf8' });
  try { fs.rmSync(prof, { recursive: true, force: true }); } catch {}
  if (!fs.existsSync(pdfPath) || fs.statSync(pdfPath).size < 1000) return { ok: false, error: 'Trình duyệt không xuất được PDF: ' + String(r.stderr || r.error || '').slice(0, 300) };
  return { ok: true, browser: path.basename(b) };
}

// ---------- PowerPoint ----------
async function buildPptx(rep, calc, company, aud, th, outFile) {
  const PptxGenJS = require('pptxgenjs'); const A = AUD[aud]; const p = new PptxGenJS(); p.layout = 'LAYOUT_WIDE'; p.title = rep.title || 'Báo cáo'; p.company = company.name || '';
  const charts = chartsFor(rep, calc, th); const F = 'Quicksand'; const per = calc.periods; const lastP = per[per.length - 1]; const hex = (c) => c.replace('#', '');
  const base = (s, title) => { s.background = { color: 'FFFFFF' }; s.addShape(p.ShapeType.rect, { x: 0, y: 0, w: 13.33, h: 0.9, fill: { color: hex(th.bar) } }); s.addShape(p.ShapeType.rect, { x: 0, y: 0.9, w: 13.33, h: 0.06, fill: { color: hex(th.id === 'sun' ? '#111111' : th.ac) } });
    s.addText(title, { x: 0.5, y: 0.12, w: 12.3, h: 0.66, fontFace: F, fontSize: 24, bold: true, color: hex(th.bart), valign: 'middle' });
    s.addText(`${company.name || ''} · ${A.name} · ${per[0]}–${lastP}`, { x: 0.5, y: 7.1, w: 9, h: 0.3, fontFace: F, fontSize: 9, color: '888888' }); };
  // bìa
  let s = p.addSlide(); s.background = { color: hex(th.cv) };
  const words = String(rep.title || 'Báo cáo tài chính').split(' '); const tail = words.pop();
  s.addText(A.lead.toUpperCase(), { x: 0.8, y: 1.2, w: 11.5, h: 0.4, fontFace: F, fontSize: 13, color: hex(th.cvt), charSpacing: 4, bold: true });
  s.addText([{ text: words.join(' ') + ' ', options: { color: hex(th.cvt) } }, { text: tail, options: { color: hex(th.cem) } }], { x: 0.8, y: 1.8, w: 11.5, h: 1.9, fontFace: F, fontSize: 42, bold: true, valign: 'top' });
  s.addText(rep.subtitle || company.name || '', { x: 0.8, y: 3.8, w: 11.5, h: 0.6, fontFace: F, fontSize: 20, color: hex(th.cvt) });
  s.addText(`${company.name || ''}${company.ticker ? ' · ' + company.ticker : ''} · Kỳ phân tích ${per[0]}–${lastP} · Đơn vị: ${calc.unit || ''}`, { x: 0.8, y: 6.5, w: 11.8, h: 0.4, fontFace: F, fontSize: 12, color: hex(th.cvt) });
  s.addShape(p.ShapeType.rect, { x: 0.8, y: 6.95, w: 11.7, h: 0.05, fill: { color: hex(th.id === 'sun' ? '#111111' : th.ac) } });
  // tóm tắt + KPI
  s = p.addSlide(); base(s, 'Tóm tắt điều hành');
  s.addText(rep.headline || '', { x: 0.5, y: 1.15, w: 12.3, h: 1.0, fontFace: F, fontSize: 16, bold: true, color: hex(th.ink), fill: { color: hex(th.soft) }, valign: 'middle', margin: 10 });
  kpiList(rep, calc, aud).forEach(({ r, note }, i) => { const x = 0.5 + (i % 3) * 4.15, y = 2.35 + Math.floor(i / 3) * 1.95;
    s.addShape(p.ShapeType.rect, { x, y, w: 3.95, h: 1.75, fill: { color: th.id === 'sun' ? hex(th.soft) : 'FFFFFF' }, line: { color: hex(th.line), width: 1 } });
    s.addShape(p.ShapeType.rect, { x, y, w: 0.09, h: 1.75, fill: { color: hex(th.id === 'sun' ? '#111111' : th.ac) } });
    s.addText(`${r.name} (${r.code}) · ${r.last.period}`, { x: x + 0.2, y: y + 0.08, w: 3.6, h: 0.35, fontFace: F, fontSize: 10.5, color: hex(th.mut) });
    s.addText(C.fmtVal(r.last.value, r.fmt), { x: x + 0.2, y: y + 0.42, w: 3.6, h: 0.65, fontFace: F, fontSize: 28, bold: true, color: hex(th.ink) });
    s.addText(deltaTxt(r), { x: x + 0.2, y: y + 1.05, w: 3.6, h: 0.3, fontFace: F, fontSize: 10.5, bold: true, color: hex(deltaCol(r, th)) });
    if (note) s.addText(note, { x: x + 0.2, y: y + 1.3, w: 3.6, h: 0.4, fontFace: F, fontSize: 9.5, color: hex(th.mut) }); });
  // các phần
  for (const sec of rep.sections || []) {
    s = p.addSlide(); base(s, sec.title); s.addText(sec.message || '', { x: 0.5, y: 1.1, w: 12.3, h: 0.6, fontFace: F, fontSize: 15, bold: true, color: hex(th.ink), valign: 'middle' });
    const ch = charts[sec.chart]; const hasBul = (sec.bullets || []).length;
    if (ch) addChartPptx(p, s, ch, { x: 0.5, y: 1.8, w: hasBul ? 7.4 : 12.3, h: 5.0 }, F, th);
    if (hasBul) s.addText(sec.bullets.slice(0, 5).map((b) => ({ text: b, options: { bullet: true, breakLine: true } })), { x: ch ? 8.2 : 0.5, y: 1.95, w: ch ? 4.7 : 12.3, h: 4.8, fontFace: F, fontSize: 14, color: hex(th.ink), valign: 'top', paraSpaceAfter: 8 });
  }
  // hành động + rủi ro
  s = p.addSlide(); base(s, aud === 'owner' ? 'Hành động đề xuất' : 'Luận điểm đầu tư & điểm cần theo dõi');
  const hd = (t) => ({ text: t, options: { bold: true, color: hex(th.bart), fill: { color: hex(th.bar) }, fontFace: F, fontSize: 12 } });
  s.addTable([[hd('#'), hd(aud === 'owner' ? 'Hành động' : 'Luận điểm / việc cần theo dõi'), hd('Lý do')], ...(rep.actions || []).slice(0, 6).map((x, i) => [{ text: String(x.priority || i + 1), options: { fontFace: F, fontSize: 12 } }, { text: x.text, options: { fontFace: F, fontSize: 12 } }, { text: x.why || '', options: { fontFace: F, fontSize: 11, color: hex(th.mut) } }])], { x: 0.5, y: 1.2, w: 12.3, colW: [0.6, 6.5, 5.2], border: { type: 'solid', color: hex(th.line), pt: 0.5 } });
  if ((rep.risks || []).length) s.addText([{ text: 'Rủi ro chính', options: { bold: true, color: hex(th.ink), fontSize: 14, breakLine: true } }, ...rep.risks.slice(0, 4).map((x) => ({ text: `[${{ high: 'Cao', medium: 'TB', low: 'Thấp' }[x.level] || 'TB'}] ${x.text}`, options: { bullet: true, breakLine: true, fontSize: 12 } }))], { x: 0.5, y: 4.6, w: 12.3, h: 2.3, fontFace: F, color: hex(th.ink), valign: 'top' });
  if ((rep.assumptions || []).length) { s = p.addSlide(); base(s, 'Giả định & giới hạn'); s.addText(rep.assumptions.map((x) => ({ text: x, options: { bullet: true, breakLine: true } })), { x: 0.5, y: 1.3, w: 12.3, h: 5.4, fontFace: F, fontSize: 14, color: hex(th.ink), valign: 'top', paraSpaceAfter: 6 }); }
  // phụ lục
  s = p.addSlide(); base(s, 'Phụ lục — Chỉ số và công thức'); const show = last(per, 5); const off = per.length - show.length;
  const rows = calc.ratios.filter((r) => r.available).slice(0, 16);
  s.addTable([[hd('Mã'), hd('Chỉ số'), hd('Công thức'), ...show.map((x) => hd(String(x)))], ...rows.map((r) => [{ text: r.code, options: { fontSize: 9 } }, { text: r.name, options: { fontSize: 9 } }, { text: r.formula, options: { fontSize: 8, color: '666666' } }, ...show.map((x, i) => ({ text: C.fmtVal(r.values[i + off], r.fmt), options: { fontSize: 9, align: 'right' } }))])], { x: 0.4, y: 1.15, w: 12.5, colW: [0.5, 3.1, 4.1, ...show.map(() => 0.96)], fontFace: F, border: { type: 'solid', color: 'EEEEEE', pt: 0.5 } });
  await p.writeFile({ fileName: outFile });
}
function addChartPptx(p, s, ch, box, F, th) {
  const labels = ch.periods.map(String); const fmtCode = ch.fmt === 'pct' ? '0.0%' : ch.fmt === 'x' ? '0.00"x"' : ch.fmt === 'days' ? '0" ngày"' : '#,##0';
  const common = { ...box, showLegend: ch.series.length > 1 || ch.type === 'stack100', legendPos: 't', legendFontFace: F, legendFontSize: 11, catAxisLabelFontFace: F, catAxisLabelFontSize: 11, valAxisHidden: true, valGridLine: { style: 'none' }, catGridLine: { style: 'none' }, showValue: true, dataLabelFontFace: F, dataLabelFontSize: 10, dataLabelFormatCode: fmtCode, chartColors: ch.series.map((x) => x.color.replace('#', '')), showTitle: true, title: ch.title, titleFontFace: F, titleFontSize: 13, titleColor: th.ink.replace('#', '') };
  if (ch.type === 'stack100') {
    const data = ch.series.map((x) => ({ name: x.name, labels, values: x.values.map((v) => (v == null ? 0 : Math.round(v * 1000) / 10)) }));
    s.addChart(p.charts.BAR, data, { ...common, barDir: 'col', barGrouping: 'percentStacked', barGapWidthPct: 35, dataLabelFormatCode: '0"%"', dataLabelColor: 'FFFFFF' });
  } else if (ch.type === 'line') {
    s.addChart(p.charts.LINE, ch.series.map((x) => ({ name: x.name, labels, values: x.values.map((v) => (v == null ? null : v)) })), { ...common, lineSize: 2.5, lineDataSymbol: 'none', dataLabelPosition: 't' });
  } else {
    s.addChart(p.charts.BAR, ch.series.map((x) => ({ name: x.name, labels, values: x.values.map((v) => (v == null ? 0 : v)) })), { ...common, barDir: 'col', barGrouping: 'clustered', barGapWidthPct: 40, dataLabelPosition: 'outEnd' });
  }
}

// ---------- ngữ cảnh, xem trước, xuất ----------
const companyOf = (runDir) => ST.companyOf(runDir);
function loadCtx(runDir, stageDir) {
  const rep = rdJson(path.join(stageDir, 'report.resolved.json')); if (!rep) throw new Error('Chưa có nội dung báo cáo (report.resolved.json) — hãy chạy chặng báo cáo trước.');
  const company = companyOf(runDir); const calc = C.compute(S.load(runDir), company); return { rep, calc, company };
}
function previewHtml(runDir, stageDir, aud, themeId, maxPages) {
  const { rep, calc, company } = loadCtx(runDir, stageDir); return buildHtml(rep, calc, company, aud, themeOf(themeId), { maxPages: Math.max(2, Math.min(4, Number(maxPages) || 4)) });
}
/** Dựng file xuất theo mẫu + định dạng người dùng chọn. Trả về { files, pdf?, pptx? } */
async function exportReport(runDir, stageDir, aud, themeId, formats) {
  const A = AUD[aud]; const th = themeOf(themeId); const fm = (formats && formats.length ? formats : ['pdf', 'pptx']).filter((f) => ['pdf', 'pptx'].includes(f));
  const { rep, calc, company } = loadCtx(runDir, stageDir); const base = A.file;
  for (const ext of ['html', 'pdf', 'pptx']) fs.rmSync(path.join(stageDir, base + '.' + ext), { force: true });
  const hp = path.join(stageDir, base + '.html'); fs.writeFileSync(hp, buildHtml(rep, calc, company, aud, th), 'utf8');
  const out = { theme: th.id, formats: fm, files: [base + '.html'] };
  if (fm.includes('pdf')) { out.pdf = htmlToPdf(hp, path.join(stageDir, base + '.pdf')); if (out.pdf.ok) out.files.push(base + '.pdf'); }
  if (fm.includes('pptx')) { try { await buildPptx(rep, calc, company, aud, th, path.join(stageDir, base + '.pptx')); out.files.push(base + '.pptx'); out.pptx = { ok: true }; } catch (e) { out.pptx = { ok: false, error: e.message }; } }
  const prev = rdJson(path.join(stageDir, 'report-build.json')) || {};
  fs.writeFileSync(path.join(stageDir, 'report-build.json'), JSON.stringify({ ...prev, ...out, exportedAt: new Date().toISOString() }, null, 2));
  out.errors = [fm.includes('pdf') && out.pdf && !out.pdf.ok && 'PDF: ' + out.pdf.error, fm.includes('pptx') && out.pptx && !out.pptx.ok && 'PowerPoint: ' + out.pptx.error].filter(Boolean);
  return out;
}

// ---------- pre / post ----------
function pre(aud, runDir, stageDir) {
  const stmts = S.load(runDir); if (!stmts.bs || !stmts.cf || !stmts.pnl) { console.error('Thiếu dữ liệu một trong 3 báo cáo.'); process.exit(2); }
  const company = companyOf(runDir); const calc = C.compute(stmts, company); const A = AUD[aud];
  fs.mkdirSync(stageDir, { recursive: true });
  fs.writeFileSync(path.join(stageDir, 'metrics.json'), JSON.stringify({ unit: calc.unit, days: calc.days, periods: calc.periods, ratios: calc.ratios.map(ST.slimRatio) }, null, 2));
  const val = require('./fs-validate.js').validateAll(stmts); const rem = [].concat(...Object.values(val.issues)).filter((i) => i.sev !== 'info');
  const out = [];
  out.push(`# BÁO CÁO CHO ${A.name.toUpperCase()} — số liệu tổng hợp 3 báo cáo (do code tính)`, `Kỳ: ${calc.periods.join(', ')} · Đơn vị: ${calc.unit || '(chưa rõ)'}`);
  out.push(`\n## Dữ liệu còn cảnh báo khi người dùng chạy (${rem.length})`, rem.length ? rem.slice(0, 25).map((i) => `- [${i.kind}] ${i.msg}`).join('\n') : '- Không còn cảnh báo.');
  out.push('\n' + C.toMarkdown(calc));
  out.push('\n## Danh mục biểu đồ (chọn trường `chart` của từng mục trong report.json)\n' + Object.entries(CHARTS).map(([k, v]) => `- \`${k}\`: ${v}${chartSpec(k, calc) ? '' : ' — KHÔNG đủ dữ liệu, đừng chọn'}`).join('\n') + '\n- `none`: không dùng biểu đồ');
  out.push(`\nKPI mặc định gợi ý cho ${A.name}: ${A.kpiDefault.map((id) => { const r = calc.ratios.find((x) => x.id === id && x.available); return r ? r.code : null; }).filter(Boolean).join(', ')}.`);
  out.push('\n## Cách trích số\nMọi con số trong report.json phải viết bằng token: `{M12}` (kỳ cuối), `{M12@2015}`, `{M12:prev}`, `{M12:delta}`, `{M12:deltapct}`, `{bs.ta}`, `{pnl.ni@2018}`, `{cf.cfo}`. Script thay bằng số thật. KHÔNG tự gõ con số.');
  console.log(out.join('\n'));
}
const mapStr = (v, f) => (typeof v === 'string' ? f(v) : Array.isArray(v) ? v.map((x) => mapStr(x, f)) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, ['code', 'chart', 'level', 'codes', 'priority', 'audience'].includes(k) ? x : mapStr(x, f)])) : v);

/** Sau model: thay token số, chốt nội dung (report.resolved.json). File xuất (PDF/PPTX) chỉ dựng khi người dùng bấm Xuất. */
async function post(aud, runDir, stageDir) {
  let rep = rdJson(path.join(stageDir, 'report.json'));
  if (!rep) { console.error('Thiếu hoặc sai định dạng report.json — model phải xuất khối <<<FILE: report.json>>> với JSON hợp lệ.'); process.exit(3); }
  const calc = C.compute(S.load(runDir), companyOf(runDir));
  const bad = new Set(); rep = mapStr(rep, (s) => { const r = T.resolve(s, calc); r.bad.forEach((b) => bad.add(b)); return r.text; });
  rep.sections = (rep.sections || []).slice(0, 6); rep.sections.forEach((x) => { x.bullets = (x.bullets || []).slice(0, 5); });
  rep.kpis = (rep.kpis || []).slice(0, 6);
  if (!rep.sections.length) { console.error('report.json không có mục nào (sections).'); process.exit(3); }
  const noChart = rep.sections.filter((x) => x.chart && x.chart !== 'none' && !chartSpec(x.chart, calc)).map((x) => x.chart);
  fs.writeFileSync(path.join(stageDir, 'report.resolved.json'), JSON.stringify(rep, null, 2));
  fs.writeFileSync(path.join(stageDir, 'report-build.json'), JSON.stringify({ audience: aud, status: 'content-ready', badTokens: [...bad], missingCharts: noChart }, null, 2));
  console.log(`Nội dung báo cáo đã chốt (${rep.sections.length} mục)${bad.size ? ' · token lỗi: ' + [...bad].join(', ') : ''}${noChart.length ? ' · thiếu dữ liệu biểu đồ: ' + noChart.join(', ') : ''}. Chờ người dùng chọn mẫu và xuất.`);
}
module.exports = { pre, post, chartSpec, svgChart, buildHtml, previewHtml, exportReport, htmlToPdf, findBrowser, listThemes, themeImage, themeOf, THEMES, CHARTS, AUD, kpiList };
