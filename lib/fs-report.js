'use strict';
/**
 * Dựng báo cáo cho 2 đối tượng (Chủ doanh nghiệp / Nhà đầu tư) từ report.json do model viết + số liệu do code tính.
 *   pre(audience):  in số liệu 3 báo cáo + danh mục biểu đồ vào prompt
 *   post(audience): thay token số → dựng report.html, PDF (Edge/Chrome headless) và PowerPoint (.pptx, biểu đồ gốc)
 * Biểu đồ theo IBCS: không trục Y, nhãn trực tiếp, gốc 0, không lưới, ≤4 phân đoạn; màu theo bảng màu thương hiệu.
 */
const fs = require('fs');
const path = require('path');
const cp = require('child_process');
const S = require('./fs-store.js');
const C = require('./fs-calc.js');
const T = require('./fs-tokens.js');
const ST = require('./fs-stage.js');

const COL = { ink: '#3B010B', maroon: '#560B18', burg: '#75162D', gold: '#C9A24A', sand: '#F2D9A0', champ: '#F2E5C6', grey: '#8C8279', lgrey: '#D9D1C4', ok: '#38A169', bad: '#E53E3E' };
const SERIES = [COL.maroon, COL.gold, COL.grey, COL.burg];
const AUD = {
  owner: { name: 'Chủ doanh nghiệp', file: 'Bao-cao-Chu-doanh-nghiep', lead: 'Báo cáo quản trị — để ra quyết định điều hành', kpiDefault: ['g_rev', 'ros', 'current_ratio', 'debt_ratio', 'fcf', 'dso'], chartDefault: ['rev_ni', 'margins', 'liquidity', 'cash_flow', 'turnover_days'] },
  investor: { name: 'Nhà đầu tư', file: 'Bao-cao-Nha-dau-tu', lead: 'Báo cáo đầu tư — để đánh giá chất lượng, rủi ro và giá trị', kpiDefault: ['roe', 'roa', 'ros', 'debt_to_equity', 'fcf_rate', 'g_ni'], chartDefault: ['rev_ni', 'dupont_roe', 'funding_struct', 'fcf', 'growth'] },
};
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const rdJson = (p) => { try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch { return null; } };

// ---------- danh mục biểu đồ ----------
const CHARTS = {
  rev_ni: 'Doanh số thuần và Lãi sau thuế theo kỳ (cột)', margins: 'Biên lợi nhuận gộp / EBIT / ròng (đường)', assets_struct: 'Cơ cấu tài sản (cột xếp chồng 100%)', funding_struct: 'Cơ cấu nguồn vốn: nợ ngắn hạn / nợ dài hạn / vốn chủ (cột xếp chồng 100%)',
  liquidity: 'Hệ số thanh toán hiện hành (cột)', leverage: 'Hệ số nợ và Vay/Vốn chủ (đường)', cash_flow: 'CFO / CFI / CFF theo kỳ (cột nhóm)', fcf: 'Dòng tiền tự do FCF (cột)',
  dupont_roe: 'ROE phân rã DuPont: biên ròng, vòng quay TS, đòn bẩy (đường)', turnover_days: 'Kỳ thu tiền bình quân & số ngày tồn kho (cột nhóm)', growth: 'Tăng trưởng doanh số & lãi sau thuế (cột nhóm)',
};
const last = (arr, n) => arr.slice(Math.max(0, arr.length - n));
function chartSpec(id, calc) {
  const R = (rid) => calc.ratios.find((r) => r.id === rid && r.available);
  const B = (k, key) => (calc.base[k] && calc.base[k][key]) || null;
  const per = calc.periods; const n = per.length;
  const mk = (type, title, series, opt = {}) => {
    series = series.filter((s) => s.values && s.values.some((v) => v != null)); if (!series.length) return null;
    const idx = per.map((_, i) => i).filter((i) => series.some((s) => s.values[i] != null)); const keep = last(idx, opt.max || 8);
    return { id, type, title, fmt: opt.fmt || 'money', periods: keep.map((i) => per[i]), series: series.map((s, k) => ({ name: s.name, color: s.color || SERIES[k % SERIES.length], values: keep.map((i) => s.values[i]) })), unit: calc.unit, note: opt.note || '' };
  };
  const rs = (rid, name, color) => { const r = R(rid); return r ? { name: name || r.name, values: r.values, color } : { name, values: null }; };
  const frac = (parts, total) => per.map((_, i) => (parts.some((p) => p[i] != null) && total[i] ? parts.reduce((a, p) => a + (p[i] || 0), 0) / total[i] : null));
  switch (id) {
    case 'rev_ni': return mk('col', 'Doanh số thuần và Lãi sau thuế', [{ name: 'Doanh số thuần', values: B('pnl', 'nrev') || B('pnl', 'rev'), color: COL.maroon }, { name: 'Lãi sau thuế', values: B('pnl', 'ni'), color: COL.gold }], { note: 'Đơn vị: ' + (calc.unit || '') });
    case 'margins': return mk('line', 'Biên lợi nhuận', [rs('gross_margin', 'Biên gộp', COL.maroon), rs('op_margin', 'Biên EBIT', COL.gold), rs('ros', 'Biên ròng', COL.grey)], { fmt: 'pct' });
    case 'assets_struct': { const ta = B('bs', 'ta'); if (!ta) return null; const z = (a) => a || Array(n).fill(null);
      const cash = per.map((_, i) => ((B('bs', 'cash') || [])[i] ?? null) == null && ((B('bs', 'sti') || [])[i] ?? null) == null ? null : ((B('bs', 'cash') || [])[i] || 0) + ((B('bs', 'sti') || [])[i] || 0));
      const arinv = per.map((_, i) => ((B('bs', 'ar') || [])[i] ?? null) == null && ((B('bs', 'inv') || [])[i] ?? null) == null ? null : ((B('bs', 'ar') || [])[i] || 0) + ((B('bs', 'inv') || [])[i] || 0));
      const ppe = z(B('bs', 'ppe')); const other = per.map((_, i) => (ta[i] == null ? null : ta[i] - (cash[i] || 0) - (arinv[i] || 0) - (ppe[i] || 0)));
      return mk('stack100', 'Cơ cấu tài sản (% tổng tài sản)', [{ name: 'Tài sản cố định', values: frac([ppe], ta) , color: COL.maroon }, { name: 'Phải thu & Tồn kho', values: frac([arinv], ta), color: '#8E3B4C' }, { name: 'Tiền & đầu tư NH', values: frac([cash], ta), color: COL.gold }, { name: 'Khác', values: frac([other], ta), color: COL.lgrey }], { fmt: 'pct' }); }
    case 'funding_struct': { const tle = B('bs', 'tle') || B('bs', 'ta'); if (!tle) return null;
      return mk('stack100', 'Cơ cấu nguồn vốn (% tổng nguồn vốn)', [{ name: 'Vốn chủ sở hữu', values: frac([B('bs', 'eq') || Array(n).fill(null)], tle), color: COL.maroon }, { name: 'Nợ dài hạn', values: frac([B('bs', 'ltl') || Array(n).fill(null)], tle), color: '#8E3B4C' }, { name: 'Nợ ngắn hạn', values: frac([B('bs', 'cl') || Array(n).fill(null)], tle), color: COL.gold }], { fmt: 'pct' }); }
    case 'liquidity': return mk('col', 'Hệ số thanh toán hiện hành', [rs('current_ratio', 'Hệ số thanh toán hiện hành', COL.maroon)], { fmt: 'x', note: 'Ngưỡng tham chiếu: 1,0x' });
    case 'leverage': return mk('line', 'Đòn bẩy tài chính', [rs('debt_ratio', 'Hệ số nợ', COL.maroon), rs('debt_to_assets', 'Vay / Tổng tài sản', COL.gold)], { fmt: 'pct' });
    case 'cash_flow': return mk('col', 'Lưu chuyển tiền thuần theo hoạt động', [{ name: 'CFO', values: B('cf', 'cfo'), color: COL.maroon }, { name: 'CFI', values: B('cf', 'cfi'), color: COL.gold }, { name: 'CFF', values: B('cf', 'cff'), color: COL.grey }], { note: 'Đơn vị: ' + (calc.unit || '') });
    case 'fcf': return mk('col', 'Dòng tiền tự do (FCF)', [rs('fcf', 'FCF', COL.maroon), { name: 'CFO', values: B('cf', 'cfo'), color: COL.gold }], { note: 'Đơn vị: ' + (calc.unit || '') });
    case 'dupont_roe': return mk('line', 'ROE theo DuPont', [rs('dp_roe3', 'ROE', COL.maroon), rs('dp_npm', 'Biên ròng', COL.gold)], { fmt: 'pct' });
    case 'turnover_days': return mk('col', 'Kỳ thu tiền & số ngày tồn kho', [rs('dso', 'Kỳ thu tiền (ngày)', COL.maroon), rs('dio', 'Ngày tồn kho', COL.gold)], { fmt: 'days' });
    case 'growth': return mk('col', 'Tăng trưởng so với kỳ trước', [rs('g_rev', 'Doanh số thuần', COL.maroon), rs('g_ni', 'Lãi sau thuế', COL.gold)], { fmt: 'pct' });
    default: return null;
  }
}

// ---------- SVG (HTML/PDF) ----------
const lab = (v, fmt) => (v == null ? '' : C.fmtVal(v, fmt));
function svgChart(spec, W = 560, H = 250) {
  const P = { l: 14, r: 14, t: 34, b: 28 }; const iw = W - P.l - P.r, ih = H - P.t - P.b; const N = spec.periods.length, K = spec.series.length;
  let g = '';
  const legend = spec.series.map((s, k) => `<g transform="translate(${P.l + k * 150},14)"><rect width="10" height="10" rx="2" fill="${s.color}"/><text x="15" y="9" font-size="11" fill="#444">${esc(s.name)}</text></g>`).join('');
  const xlab = (i, cx) => `<text x="${cx}" y="${H - 8}" text-anchor="middle" font-size="11" fill="#555">${esc(spec.periods[i])}</text>`;
  if (spec.type === 'stack100') {
    const bw = Math.min(54, (iw / N) * 0.62); const slot = iw / N;
    for (let i = 0; i < N; i++) {
      let y = P.t + ih; const vals = spec.series.map((s) => s.values[i] || 0); const sum = vals.reduce((a, b) => a + b, 0) || 1;
      spec.series.forEach((s, k) => { const h = (vals[k] / sum) * ih; y -= h; if (h > 0.5) { g += `<rect x="${P.l + slot * i + (slot - bw) / 2}" y="${y}" width="${bw}" height="${h}" fill="${s.color}" stroke="#fff" stroke-width="1"/>`; if (h > 14) g += `<text x="${P.l + slot * i + slot / 2}" y="${y + h / 2 + 4}" text-anchor="middle" font-size="10" fill="${['#C9A24A', '#D9D1C4'].includes(s.color) ? '#222' : '#fff'}">${(vals[k] / sum * 100).toFixed(0)}%</text>`; } });
      g += xlab(i, P.l + slot * i + slot / 2);
    }
  } else if (spec.type === 'line') {
    const all = spec.series.flatMap((s) => s.values).filter((v) => v != null); const mn = Math.min(0, ...all), mx = Math.max(...all, 0.0001); const y = (v) => P.t + ih - ((v - mn) / (mx - mn || 1)) * ih; const slot = iw / Math.max(1, N - 1); const x = (i) => P.l + 24 + (iw - 48) * (N === 1 ? 0.5 : i / (N - 1));
    if (mn < 0) g += `<line x1="${P.l}" x2="${W - P.r}" y1="${y(0)}" y2="${y(0)}" stroke="#222" stroke-width="1"/>`;
    spec.series.forEach((s) => {
      const pts = s.values.map((v, i) => (v == null ? null : [x(i), y(v)])); let seg = [];
      const flush = () => { if (seg.length > 1) g += `<polyline points="${seg.map((p) => p.join(',')).join(' ')}" fill="none" stroke="${s.color}" stroke-width="2.2"/>`; seg = []; };
      pts.forEach((p) => { if (p) seg.push(p); else flush(); }); flush();
      s.values.forEach((v, i) => { if (v != null) g += `<text x="${x(i)}" y="${y(v) - 7}" text-anchor="middle" font-size="10" fill="${s.color === COL.lgrey ? '#777' : s.color}">${esc(lab(v, spec.fmt))}</text>`; });
    });
    for (let i = 0; i < N; i++) g += xlab(i, x(i));
  } else {
    const all = spec.series.flatMap((s) => s.values).filter((v) => v != null); const mx = Math.max(...all, 0), mn = Math.min(...all, 0); const span = (mx - mn) || 1;
    const y = (v) => P.t + ih * ((mx - v) / span); const y0 = y(0); const slot = iw / N; const gw = slot * 0.7; const bw = gw / K;
    for (let i = 0; i < N; i++) {
      spec.series.forEach((s, k) => {
        const v = s.values[i]; if (v == null) return; const x0 = P.l + slot * i + (slot - gw) / 2 + bw * k; const yy = y(v); const h = Math.abs(yy - y0);
        g += `<rect x="${x0}" y="${Math.min(yy, y0)}" width="${bw * 0.92}" height="${Math.max(h, 1)}" fill="${s.color}"/>`;
        const ty = v >= 0 ? yy - 4 : yy + 12; g += `<text x="${x0 + bw * 0.46}" y="${ty}" text-anchor="middle" font-size="${K > 2 ? 8.5 : 10}" fill="${s.color === COL.sand ? COL.gold : s.color}">${esc(lab(v, spec.fmt))}</text>`;
      });
      g += xlab(i, P.l + slot * i + slot / 2);
    }
    g += `<line x1="${P.l}" x2="${W - P.r}" y1="${y0}" y2="${y0}" stroke="#222" stroke-width="1"/>`;
  }
  return `<svg viewBox="0 0 ${W} ${H}" width="100%" xmlns="http://www.w3.org/2000/svg" font-family="Segoe UI, Arial, sans-serif" role="img" aria-label="${esc(spec.title)}">${spec.series.length > 1 || spec.type === 'stack100' ? legend : ''}${g}</svg>`;
}

// ---------- KPI ----------
function kpiList(rep, calc, aud) {
  const out = []; const seen = new Set(); const byCode = Object.fromEntries(calc.ratios.map((r) => [r.code, r]));
  for (const k of rep.kpis || []) { const r = byCode[String(k.code || '').toUpperCase()]; if (r && r.available && !seen.has(r.code)) { seen.add(r.code); out.push({ r, note: String(k.note || '') }); } }
  for (const id of AUD[aud].kpiDefault) { if (out.length >= 4) break; const r = calc.ratios.find((x) => x.id === id && x.available); if (r && !seen.has(r.code)) { seen.add(r.code); out.push({ r, note: '' }); } }
  return out.slice(0, 6);
}
const deltaTxt = (r) => { if (!r.prev || r.delta == null) return ''; const d = r.fmt === 'pct' ? (r.delta * 100).toLocaleString('vi-VN', { maximumFractionDigits: 1, minimumFractionDigits: 1, signDisplay: 'exceptZero' }) + ' điểm %' : r.deltaPct != null ? (r.deltaPct * 100).toLocaleString('vi-VN', { maximumFractionDigits: 1, minimumFractionDigits: 1, signDisplay: 'exceptZero' }) + '%' : ''; return `${d} so với ${r.prev.period}`; };
const deltaCol = (r) => (r.favorable === true ? COL.ok : r.favorable === false ? COL.bad : COL.grey);

// ---------- HTML ----------
function buildHtml(rep, calc, company, aud, charts) {
  const A = AUD[aud]; const kp = kpiList(rep, calc, aud); const per = calc.periods; const lastP = per[per.length - 1];
  const css = `
  @import url('https://fonts.googleapis.com/css2?family=Quicksand:wght@400;500;600;700&display=swap');
  @page{size:A4;margin:12mm}*{box-sizing:border-box}html{-webkit-print-color-adjust:exact;print-color-adjust:exact}
  body{margin:0;font:13px/1.55 'Quicksand','Segoe UI',Arial,sans-serif;color:#2a1a1d;background:#fff}
  .page{page-break-after:always;min-height:272mm;padding:6mm 4mm;position:relative}.page:last-child{page-break-after:auto}
  .cover{background:${COL.ink};color:${COL.champ};padding:26mm 18mm;display:flex;flex-direction:column;justify-content:space-between;border-radius:6px}
  .cover .eye{letter-spacing:.18em;text-transform:uppercase;color:${COL.sand};font-size:12px}.cover h1{font-size:38px;line-height:1.15;margin:14px 0 8px;color:#fff}.cover .sub{font-size:18px;color:${COL.sand}}
  .cover .meta{border-top:1px solid ${COL.burg};padding-top:12px;font-size:12px;color:${COL.sand}}
  h2{font-size:22px;color:${COL.maroon};margin:0 0 4px;border-bottom:2px solid ${COL.sand};padding-bottom:6px}h3{font-size:15px;color:${COL.burg};margin:16px 0 6px}
  .msg{font-size:15px;font-weight:600;color:${COL.ink};margin:8px 0 10px}
  .head{background:${COL.champ};border-left:5px solid ${COL.maroon};padding:12px 16px;border-radius:4px;font-size:15px;margin:10px 0 14px}
  .kpis{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin:12px 0}.kpi{border:1px solid ${COL.sand};border-radius:8px;padding:10px 12px;background:#fffdf7}
  .kpi small{color:#6b5a5d;display:block;font-size:11px}.kpi b{font-size:24px;color:${COL.maroon};display:block;line-height:1.2}.kpi em{font-style:normal;font-size:11px}.kpi p{margin:4px 0 0;font-size:11px;color:#555}
  ul{margin:6px 0;padding-left:18px}li{margin:3px 0}.chart{border:1px solid ${COL.lgrey};border-radius:8px;padding:8px 10px;margin:8px 0}.chart .t{font-weight:600;color:${COL.maroon};font-size:12px}.chart .n{font-size:10.5px;color:#777}
  table{border-collapse:collapse;width:100%;font-size:11px}th{text-align:left;border-bottom:1.5px solid ${COL.maroon};padding:4px 6px;color:${COL.maroon}}td{padding:3px 6px;border-bottom:1px solid #eee}td.n,th.n{text-align:right;font-variant-numeric:tabular-nums}
  .tag{display:inline-block;padding:1px 8px;border-radius:99px;font-size:10.5px;font-weight:700;color:#fff}.high{background:${COL.bad}}.medium{background:${COL.gold}}.low{background:${COL.grey}}
  .foot{position:absolute;left:4mm;right:4mm;bottom:2mm;font-size:10px;color:#888;display:flex;justify-content:space-between;border-top:1px solid #eee;padding-top:4px}
  .two{display:grid;grid-template-columns:1fr 1fr;gap:12px}.assume{font-size:11px;color:#555}`;
  const foot = (n) => `<div class="foot"><span>${esc(company.name || '')} · ${esc(A.name)} · ${esc(rep.period || (per[0] + '–' + lastP))}</span><span>Số liệu tính bằng công thức trong file Excel mẫu · trang ${n}</span></div>`;
  let pg = 1; const pages = [];
  pages.push(`<section class="page cover"><div><div class="eye">${esc(A.lead)}</div><h1>${esc(rep.title || 'Báo cáo tài chính')}</h1><div class="sub">${esc(rep.subtitle || company.name || '')}</div></div><div class="meta">${esc(company.name || '')}${company.ticker ? ' · ' + esc(company.ticker) : ''} · Kỳ phân tích ${esc(per[0])}–${esc(lastP)} · Đơn vị: ${esc(calc.unit || '')}<br>Dành cho: ${esc(A.name)}</div></section>`);
  pg++;
  pages.push(`<section class="page"><h2>Tóm tắt điều hành</h2><div class="head">${esc(rep.headline || '')}</div><div class="kpis">${kp.map(({ r, note }) => `<div class="kpi"><small>${esc(r.name)} (${esc(r.code)}) · ${esc(r.last.period)}</small><b>${esc(C.fmtVal(r.last.value, r.fmt))}</b><em style="color:${deltaCol(r)}">${esc(deltaTxt(r))}</em>${note ? `<p>${esc(note)}</p>` : ''}</div>`).join('')}</div>${(rep.risks || []).length ? `<h3>Rủi ro chính</h3><ul>${(rep.risks || []).slice(0, 4).map((x) => `<li><span class="tag ${esc(x.level || 'medium')}">${esc({ high: 'Cao', medium: 'Trung bình', low: 'Thấp' }[x.level] || 'Trung bình')}</span> ${esc(x.text)}</li>`).join('')}</ul>` : ''}${foot(pg)}</section>`);
  (rep.sections || []).forEach((sec) => {
    pg++; const ch = charts[sec.chart];
    pages.push(`<section class="page"><h2>${esc(sec.title)}</h2><div class="msg">${esc(sec.message || '')}</div>${ch ? `<div class="chart"><div class="t">${esc(ch.title)}</div>${svgChart(ch)}${ch.note ? `<div class="n">${esc(ch.note)}</div>` : ''}</div>` : ''}${(sec.bullets || []).length ? `<ul>${sec.bullets.slice(0, 5).map((b) => `<li>${esc(b)}</li>`).join('')}</ul>` : ''}${foot(pg)}</section>`);
  });
  pg++;
  pages.push(`<section class="page"><h2>${aud === 'owner' ? 'Hành động đề xuất' : 'Luận điểm đầu tư & điểm cần theo dõi'}</h2><table><tr><th>#</th><th>${aud === 'owner' ? 'Hành động' : 'Luận điểm / việc cần theo dõi'}</th><th>Lý do</th></tr>${(rep.actions || []).map((x, i) => `<tr><td>${esc(x.priority || i + 1)}</td><td>${esc(x.text)}</td><td>${esc(x.why || '')}</td></tr>`).join('')}</table>${(rep.risks || []).length ? `<h3>Rủi ro</h3><table><tr><th>Mức</th><th>Rủi ro</th><th>Mã</th></tr>${rep.risks.map((x) => `<tr><td><span class="tag ${esc(x.level || 'medium')}">${esc({ high: 'Cao', medium: 'Trung bình', low: 'Thấp' }[x.level] || 'Trung bình')}</span></td><td>${esc(x.text)}</td><td>${esc((x.codes || []).join(', '))}</td></tr>`).join('')}</table>` : ''}${(rep.assumptions || []).length ? `<h3>Giả định & giới hạn</h3><ul class="assume">${rep.assumptions.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}${foot(pg)}</section>`);
  pg++;
  const rows = calc.ratios.filter((r) => r.available);
  const show = last(per, 6); const off = per.length - show.length;
  pages.push(`<section class="page"><h2>Phụ lục — Bảng chỉ số và công thức</h2><table><tr><th>Mã</th><th>Chỉ số</th><th>Công thức</th>${show.map((p) => `<th class="n">${esc(p)}</th>`).join('')}</tr>${rows.map((r) => `<tr><td>${esc(r.code)}</td><td>${esc(r.name)}</td><td>${esc(r.formula)}</td>${show.map((p, i) => `<td class="n">${esc(C.fmtVal(r.values[i + off], r.fmt))}</td>`).join('')}</tr>`).join('')}</table>${foot(pg)}</section>`);
  return `<!doctype html><html lang="vi"><head><meta charset="utf-8"><title>${esc(rep.title || 'Báo cáo')}</title><style>${css}</style></head><body>${pages.join('\n')}</body></html>`;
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
async function buildPptx(rep, calc, company, aud, charts, outFile) {
  const PptxGenJS = require('pptxgenjs'); const A = AUD[aud]; const p = new PptxGenJS(); p.layout = 'LAYOUT_WIDE'; p.title = rep.title || 'Báo cáo'; p.company = company.name || '';
  const F = 'Quicksand'; const per = calc.periods; const lastP = per[per.length - 1]; const hex = (c) => c.replace('#', '');
  const base = (s, title) => { s.background = { color: 'FFFFFF' }; s.addShape(p.ShapeType.rect, { x: 0, y: 0, w: 13.33, h: 0.9, fill: { color: hex(COL.maroon) } }); s.addText(title, { x: 0.5, y: 0.12, w: 12.3, h: 0.66, fontFace: F, fontSize: 24, bold: true, color: hex(COL.champ), valign: 'middle' });
    s.addText(`${company.name || ''} · ${A.name} · ${per[0]}–${lastP}`, { x: 0.5, y: 7.1, w: 9, h: 0.3, fontFace: F, fontSize: 9, color: '888888' }); };
  // bìa
  let s = p.addSlide(); s.background = { color: hex(COL.ink) };
  s.addText(A.lead.toUpperCase(), { x: 0.8, y: 1.2, w: 11.5, h: 0.4, fontFace: F, fontSize: 13, color: hex(COL.sand), charSpacing: 4 });
  s.addText(rep.title || 'Báo cáo tài chính', { x: 0.8, y: 1.8, w: 11.5, h: 1.8, fontFace: F, fontSize: 40, bold: true, color: 'FFFFFF', valign: 'top' });
  s.addText(rep.subtitle || company.name || '', { x: 0.8, y: 3.7, w: 11.5, h: 0.6, fontFace: F, fontSize: 20, color: hex(COL.sand) });
  s.addText(`${company.name || ''}${company.ticker ? ' · ' + company.ticker : ''} · Kỳ phân tích ${per[0]}–${lastP} · Đơn vị: ${calc.unit || ''}`, { x: 0.8, y: 6.5, w: 11.8, h: 0.4, fontFace: F, fontSize: 12, color: hex(COL.sand) });
  // tóm tắt + KPI
  s = p.addSlide(); base(s, 'Tóm tắt điều hành');
  s.addText(rep.headline || '', { x: 0.5, y: 1.1, w: 12.3, h: 1.0, fontFace: F, fontSize: 16, bold: true, color: hex(COL.ink), fill: { color: hex(COL.champ) }, valign: 'middle', margin: 10 });
  const kp = kpiList(rep, calc, aud);
  kp.forEach(({ r, note }, i) => { const x = 0.5 + (i % 3) * 4.15, y = 2.35 + Math.floor(i / 3) * 1.95;
    s.addShape(p.ShapeType.roundRect, { x, y, w: 3.95, h: 1.75, fill: { color: 'FFFDF7' }, line: { color: hex(COL.sand), width: 1 }, rectRadius: 0.08 });
    s.addText(`${r.name} (${r.code}) · ${r.last.period}`, { x: x + 0.15, y: y + 0.08, w: 3.65, h: 0.35, fontFace: F, fontSize: 10.5, color: '6B5A5D' });
    s.addText(C.fmtVal(r.last.value, r.fmt), { x: x + 0.15, y: y + 0.42, w: 3.65, h: 0.65, fontFace: F, fontSize: 28, bold: true, color: hex(COL.maroon) });
    s.addText(deltaTxt(r), { x: x + 0.15, y: y + 1.05, w: 3.65, h: 0.3, fontFace: F, fontSize: 10.5, color: hex(deltaCol(r)) });
    if (note) s.addText(note, { x: x + 0.15, y: y + 1.3, w: 3.65, h: 0.4, fontFace: F, fontSize: 9.5, color: '555555' }); });
  // các phần
  for (const sec of rep.sections || []) {
    s = p.addSlide(); base(s, sec.title); s.addText(sec.message || '', { x: 0.5, y: 1.05, w: 12.3, h: 0.6, fontFace: F, fontSize: 15, bold: true, color: hex(COL.ink), valign: 'middle' });
    const ch = charts[sec.chart]; const hasBul = (sec.bullets || []).length;
    if (ch) addChartPptx(p, s, ch, { x: 0.5, y: 1.75, w: hasBul ? 7.4 : 12.3, h: 5.1 }, F);
    if (hasBul) s.addText(sec.bullets.slice(0, 5).map((b) => ({ text: b, options: { bullet: true, breakLine: true } })), { x: ch ? 8.2 : 0.5, y: 1.9, w: ch ? 4.7 : 12.3, h: 4.8, fontFace: F, fontSize: 14, color: '2A1A1D', valign: 'top', paraSpaceAfter: 8 });
  }
  // hành động + rủi ro
  s = p.addSlide(); base(s, aud === 'owner' ? 'Hành động đề xuất' : 'Luận điểm đầu tư & điểm cần theo dõi');
  const hd = (t) => ({ text: t, options: { bold: true, color: hex(COL.champ), fill: { color: hex(COL.burg) }, fontFace: F, fontSize: 12 } });
  s.addTable([[hd('#'), hd(aud === 'owner' ? 'Hành động' : 'Luận điểm / việc cần theo dõi'), hd('Lý do')], ...(rep.actions || []).slice(0, 6).map((x, i) => [{ text: String(x.priority || i + 1), options: { fontFace: F, fontSize: 12 } }, { text: x.text, options: { fontFace: F, fontSize: 12 } }, { text: x.why || '', options: { fontFace: F, fontSize: 11, color: '555555' } }])], { x: 0.5, y: 1.15, w: 12.3, colW: [0.6, 6.5, 5.2], border: { type: 'solid', color: 'E5DCC8', pt: 0.5 } });
  if ((rep.risks || []).length) s.addText([{ text: 'Rủi ro chính', options: { bold: true, color: hex(COL.burg), fontSize: 14, breakLine: true } }, ...rep.risks.slice(0, 4).map((x) => ({ text: `[${{ high: 'Cao', medium: 'TB', low: 'Thấp' }[x.level] || 'TB'}] ${x.text}`, options: { bullet: true, breakLine: true, fontSize: 12 } }))], { x: 0.5, y: 4.6, w: 12.3, h: 2.3, fontFace: F, color: '2A1A1D', valign: 'top' });
  if ((rep.assumptions || []).length) { s = p.addSlide(); base(s, 'Giả định & giới hạn'); s.addText(rep.assumptions.map((x) => ({ text: x, options: { bullet: true, breakLine: true } })), { x: 0.5, y: 1.2, w: 12.3, h: 5.4, fontFace: F, fontSize: 14, color: '2A1A1D', valign: 'top', paraSpaceAfter: 6 }); }
  // phụ lục
  s = p.addSlide(); base(s, 'Phụ lục — Chỉ số và công thức'); const show = last(per, 5); const off = per.length - show.length;
  const rows = calc.ratios.filter((r) => r.available).slice(0, 16);
  s.addTable([[hd('Mã'), hd('Chỉ số'), hd('Công thức'), ...show.map((x) => hd(String(x)))], ...rows.map((r) => [{ text: r.code, options: { fontSize: 9 } }, { text: r.name, options: { fontSize: 9 } }, { text: r.formula, options: { fontSize: 8, color: '666666' } }, ...show.map((x, i) => ({ text: C.fmtVal(r.values[i + off], r.fmt), options: { fontSize: 9, align: 'right' } }))])], { x: 0.4, y: 1.05, w: 12.5, colW: [0.5, 3.1, 4.1, ...show.map(() => 0.96)], fontFace: F, border: { type: 'solid', color: 'EEEEEE', pt: 0.5 } });
  await p.writeFile({ fileName: outFile });
}
function addChartPptx(p, s, ch, box, F) {
  const labels = ch.periods.map(String); const fmtCode = ch.fmt === 'pct' ? '0.0%' : ch.fmt === 'x' ? '0.00"x"' : ch.fmt === 'days' ? '0" ngày"' : '#,##0';
  const common = { ...box, showLegend: ch.series.length > 1 || ch.type === 'stack100', legendPos: 't', legendFontFace: F, legendFontSize: 11, catAxisLabelFontFace: F, catAxisLabelFontSize: 11, valAxisHidden: true, valGridLine: { style: 'none' }, catGridLine: { style: 'none' }, showValue: true, dataLabelFontFace: F, dataLabelFontSize: 10, dataLabelFormatCode: fmtCode, chartColors: ch.series.map((x) => x.color.replace('#', '')), showTitle: true, title: ch.title, titleFontFace: F, titleFontSize: 13, titleColor: COL.maroon.replace('#', '') };
  if (ch.type === 'stack100') {
    const data = ch.series.map((x) => ({ name: x.name, labels, values: x.values.map((v) => (v == null ? 0 : Math.round(v * 1000) / 10)) }));
    s.addChart(p.charts.BAR, data, { ...common, barDir: 'col', barGrouping: 'percentStacked', barGapWidthPct: 35, dataLabelFormatCode: '0"%"', dataLabelColor: 'FFFFFF' });
  } else if (ch.type === 'line') {
    const data = ch.series.map((x) => ({ name: x.name, labels, values: x.values.map((v) => (v == null ? null : v)) }));
    s.addChart(p.charts.LINE, data, { ...common, lineSize: 2.5, lineDataSymbol: 'none', dataLabelPosition: 't' });
  } else {
    const data = ch.series.map((x) => ({ name: x.name, labels, values: x.values.map((v) => (v == null ? 0 : v)) }));
    s.addChart(p.charts.BAR, data, { ...common, barDir: 'col', barGrouping: 'clustered', barGapWidthPct: 40, dataLabelPosition: 'outEnd' });
  }
}

// ---------- pre / post ----------
function companyOf(runDir) { return ST.companyOf(runDir); }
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
  out.push(`\nGợi ý mặc định cho ${A.name}: biểu đồ ${A.chartDefault.join(', ')}; KPI ${A.kpiDefault.map((id) => { const r = calc.ratios.find((x) => x.id === id && x.available); return r ? r.code : null; }).filter(Boolean).join(', ')}.`);
  out.push('\n## Cách trích số\nMọi con số trong report.json phải viết bằng token: `{M12}` (kỳ cuối), `{M12@2015}`, `{M12:prev}`, `{M12:delta}`, `{M12:deltapct}`, `{bs.ta}`, `{pnl.ni@2018}`, `{cf.cfo}`. Script thay bằng số thật. KHÔNG tự gõ con số.');
  console.log(out.join('\n'));
}
const mapStr = (v, f) => (typeof v === 'string' ? f(v) : Array.isArray(v) ? v.map((x) => mapStr(x, f)) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, k === 'code' || k === 'chart' || k === 'level' || k === 'codes' || k === 'priority' || k === 'audience' ? x : mapStr(x, f)])) : v);

async function post(aud, runDir, stageDir) {
  const A = AUD[aud]; const opt = rdJson(path.join(stageDir, 'options.json')) || {}; const formats = (opt.formats && opt.formats.length ? opt.formats : ['pdf', 'pptx']);
  const rf = path.join(stageDir, 'report.json'); let rep = rdJson(rf);
  if (!rep) { console.error('Thiếu hoặc sai định dạng report.json — model phải xuất khối <<<FILE: report.json>>> với JSON hợp lệ.'); process.exit(3); }
  const stmts = S.load(runDir); const company = companyOf(runDir); const calc = C.compute(stmts, company);
  const bad = new Set(); rep = mapStr(rep, (s) => { const r = T.resolve(s, calc); r.bad.forEach((b) => bad.add(b)); return r.text; });
  rep.sections = (rep.sections || []).slice(0, 6); rep.sections.forEach((x) => { x.bullets = (x.bullets || []).slice(0, 5); });
  rep.kpis = (rep.kpis || []).slice(0, 6);
  if (!rep.sections.length) { console.error('report.json không có mục nào (sections).'); process.exit(3); }
  const charts = {}; const used = new Set(rep.sections.map((x) => x.chart).filter(Boolean)); A.chartDefault.forEach((c) => used.add(c));
  for (const id of used) { const sp = chartSpec(id, calc); if (sp) charts[id] = sp; }
  const noChart = rep.sections.filter((x) => x.chart && x.chart !== 'none' && !charts[x.chart]).map((x) => x.chart);
  fs.writeFileSync(path.join(stageDir, 'report.resolved.json'), JSON.stringify(rep, null, 2));
  const html = buildHtml(rep, calc, company, aud, charts); const base = A.file;
  const hp = path.join(stageDir, base + '.html'); fs.writeFileSync(hp, html, 'utf8');
  const summary = { audience: aud, formats, badTokens: [...bad], missingCharts: noChart, files: [base + '.html'] };
  if (formats.includes('pdf')) { const r = htmlToPdf(hp, path.join(stageDir, base + '.pdf')); summary.pdf = r; if (r.ok) summary.files.push(base + '.pdf'); }
  if (formats.includes('pptx')) { try { await buildPptx(rep, calc, company, aud, charts, path.join(stageDir, base + '.pptx')); summary.files.push(base + '.pptx'); summary.pptx = { ok: true }; } catch (e) { summary.pptx = { ok: false, error: e.message }; } }
  fs.writeFileSync(path.join(stageDir, 'report-build.json'), JSON.stringify(summary, null, 2));
  console.log(`Đã dựng: ${summary.files.join(', ')}${bad.size ? ' · token lỗi: ' + [...bad].join(', ') : ''}${noChart.length ? ' · thiếu dữ liệu biểu đồ: ' + noChart.join(', ') : ''}`);
  const failed = [formats.includes('pdf') && summary.pdf && !summary.pdf.ok && 'PDF: ' + summary.pdf.error, formats.includes('pptx') && summary.pptx && !summary.pptx.ok && 'PowerPoint: ' + summary.pptx.error].filter(Boolean);
  if (failed.length) { console.error(failed.join('\n')); if (formats.length === failed.length) process.exit(4); }
}
module.exports = { pre, post, chartSpec, svgChart, buildHtml, htmlToPdf, findBrowser, CHARTS, AUD, kpiList };
