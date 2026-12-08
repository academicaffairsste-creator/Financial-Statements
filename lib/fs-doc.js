'use strict';
/**
 * Báo cáo Nhà đầu tư — tài liệu A4 DỌC (HTML/PDF) theo "Image/report template/template 2.jpg":
 * bìa tối có thanh chéo, thư tóm tắt, mục lục nền tối, chương đánh số 01…, tiêu đề hai màu (cam + đen),
 * số liệu lớn màu cam, bảng kẻ mảnh, khối nhấn nền tối, bìa sau. Biểu đồ theo IBCS.
 * Nội dung chảy tự do rồi được script trong trang chia vào các trang A4 (không giới hạn số trang, bảng dài tự tách).
 */
const C = require('./fs-calc.js');
const RT = require('./fs-rate.js');
const D = require('./fs-deck.js');
const { esc, clip, money, inkOn, lastN, stmtRows, cashBridge, equityBridge, wfSpec, scaleMoneySpec, vlab } = D.data;
const P = D.PALETTE;
const F = 'Quicksand, Segoe UI, sans-serif';

// ---------- biểu đồ SVG ----------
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
    return `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" xmlns="http://www.w3.org/2000/svg" font-family="${F}">${g}</svg>`;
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
    return `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" xmlns="http://www.w3.org/2000/svg" font-family="${F}">${legend(4)}${g}</svg>`;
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
      s.values.forEach((v, i) => { if (v != null && keep.has(i)) g += t(x(i), y(v) - 9, vlab(v, spec.fmt), { fs: 11.5, c: s.color }); });
      const li = s.values.map((v, i) => (v == null ? -1 : i)).filter((i) => i >= 0).pop(); if (li != null) ends.push({ y: y(s.values[li]) + 4, name: s.name, c: s.color });
    });
    ends.sort((a, b) => a.y - b.y).forEach((e, k, arr) => { if (k && e.y - arr[k - 1].y < 15) e.y = arr[k - 1].y + 15; g += t(w - pad.r + 14, e.y, clip(e.name, 20), { a: 'start', fs: 12.5, c: e.c }); });
    for (let i = 0; i < N; i++) g += xl(i, x(i));
    return `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" xmlns="http://www.w3.org/2000/svg" font-family="${F}">${g}</svg>`;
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
      const v = s.values[i]; if (v == null) return; const x0 = pad.l + slot * i + (slot - gw) / 2 + bw * k; const yy = y(v); const c = s.color;
      g += `<rect x="${x0}" y="${Math.min(yy, y0)}" width="${bw * .9}" height="${Math.max(1, Math.abs(yy - y0))}" fill="${s.color}"/>`;
      if (Math.abs(v) > cap) { const yb = v > 0 ? yy + 14 : yy - 14; g += `<path d="M${x0 - 2} ${yb + 4} L${x0 + bw * .9 + 2} ${yb - 4} M${x0 - 2} ${yb + 9} L${x0 + bw * .9 + 2} ${yb + 1}" stroke="#fff" stroke-width="3"/>`; }
      const L = vlab(v, spec.fmt), cx = x0 + bw * .45;
      if (rot) { const ty = v >= 0 ? yy - 5 : yy + 5; g += `<text transform="rotate(-90 ${cx + 4} ${ty})" x="${cx + 4}" y="${ty}" text-anchor="${v >= 0 ? 'start' : 'end'}" font-size="${fs}" font-weight="600" fill="${c}">${esc(L)}</text>`; }
      else g += t(cx, v >= 0 ? yy - 6 : yy + 15, L, { fs, c });
    });
    g += xl(i, pad.l + slot * i + slot / 2);
  }
  g += `<line x1="${pad.l}" x2="${w - pad.r}" y1="${y0}" y2="${y0}" stroke="${P.ink}" stroke-width="1"/>`;
  return `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" xmlns="http://www.w3.org/2000/svg" font-family="${F}">${K > 1 ? legend(4) : ''}${g}</svg>`;
}

// ---------- khối nội dung ----------
const arr = (v) => (Array.isArray(v) ? v : v ? [v] : []).filter(Boolean);
const h2 = (t) => { const w = String(t).split(' '); const first = w.shift(); return `<h2 class="keep"><em>${esc(first)}</em> ${esc(w.join(' '))}</h2>`; };
const h3 = (t) => `<h3 class="keep">${esc(t)}</h3>`;
const paras = (list) => arr(list).map((x) => `<p>${esc(x)}</p>`).join('');
const bullets = (list) => arr(list).map((x) => `<p class="li">${esc(x)}</p>`).join('');
const lead = (t) => (t ? `<p class="lead">${esc(t)}</p>` : '');
const fig = (ch, h = 250) => (ch ? `<figure><figcaption><b>${esc(ch.title)}</b>${ch.note ? `<span>${esc(ch.note)}</span>` : ''}</figcaption>${svg(ch, 682, h)}</figure>` : '');
const table = (head, rows, note) => `<table class="split"><thead><tr>${head.map((h) => `<th class="${h[1] || ''}">${esc(h[0])}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table>${note ? `<p class="note">${esc(note)}</p>` : ''}`;
const LV = { high: 'Cao', medium: 'Trung bình', low: 'Thấp' };

/** bảng đầy đủ các kỳ của một báo cáo (tối đa 6 kỳ gần nhất) */
function fullStmt(calc, kind) {
  const NAMES = require('./fs-parse.js').NAMES[kind]; const B = calc.base[kind] || {}; const keys = Object.keys(NAMES).filter((k) => B[k] && B[k].some((v) => v != null)); if (!keys.length) return '';
  const s = stmtRows(calc, kind, keys.map((k) => [k, 'none'])); if (!s) return '';
  const show = lastN(calc.periods, 6), off = calc.periods.length - show.length;
  return table([['Khoản mục'], ...show.map((p) => [p, 'n'])], keys.map((k) => `<tr><td>${esc(NAMES[k])}</td>${show.map((_, i) => `<td class="n">${money(B[k][i + off], s.sc.k)}</td>`).join('')}</tr>`), s.sc.note);
}
/** lời của một phần: phân tích → nhận xét → khuyến nghị */
function narrative(x) {
  let h = '';
  if (arr(x.analysis).length) h += h3('Phân tích chi tiết') + paras(x.analysis);
  const as = [...arr(x.assessment), ...arr(x.bullets)]; if (as.length) h += h3('Nhận xét') + bullets(as);
  const rc = arr(x.recommendations); if (rc.length) h += h3('Khuyến nghị theo dõi') + rc.map((r, i) => `<div class="rec"><b>${String(i + 1).padStart(2, '0')}</b><div><strong>${esc(r.text || r)}</strong>${r.why ? `<span>Căn cứ: ${esc(r.why)}</span>` : ''}${r.trigger ? `<span>Dấu hiệu cần hành động: ${esc(r.trigger)}</span>` : ''}</div></div>`).join('');
  return h;
}
/** diễn biến từng chỉ số của một nhóm, do code viết từ bảng chấm */
function ratingBlock(t) {
  const rows = t.groups.flatMap((g) => [`<tr class="grp"><td colspan="5">${esc(g.group)}</td></tr>`, ...g.rows.map((r) => `<tr><td><b>${esc(r.name)}</b><small>${esc(r.code)} · ${esc(r.note || '')}</small></td><td class="n">${esc(r.prev)}</td><td class="n">${esc(r.last)}</td><td class="n">${r.deltaPct == null ? '—' : (r.deltaPct > 0 ? '+' : '') + r.deltaPct.toLocaleString('vi-VN') + '%'}</td><td><i class="chip ${r.rating}">${esc(r.ratingLabel)}</i></td></tr>`)]);
  return table([['Chỉ số và lý do chấm'], ['Kỳ trước', 'n'], ['Kỳ cuối', 'n'], ['Thay đổi', 'n'], ['Mức']], rows);
}

function chapters(rep, calc, company, H_) {
  const per = calc.periods; const period = `${per[0]}–${per[per.length - 1]}`;
  const theme = { ...H_.THEME, series: D.SERIES, stack: D.STACK };
  const chart = (id) => scaleMoneySpec(H_.chartSpec(id, calc, theme));
  const st = rep.statements || {}; const S = (k) => st[k] || {};
  const rated = RT.rateAll(calc);
  const kp = H_.kpiList(rep, calc, 'investor');
  const stats = `<div class="stats">${kp.map(({ r, note }) => `<div><small>${esc(r.name)} · ${esc(r.code)}</small><b>${esc(C.fmtVal(r.last.value, r.fmt))}</b><span style="color:${r.favorable === true ? P.good : r.favorable === false ? P.bad : P.mut}">${esc(H_.deltaTxt(r))}</span>${note ? `<p>${esc(note)}</p>` : ''}</div>`).join('')}</div>`;
  const facts = [['Ngành', company.industry], ['Mã cổ phiếu', company.ticker], ['Thành lập', company.founded], ['Trụ sở', company.hq], ['Kỳ phân tích', `${period} (${per.length} kỳ)`], ['Đơn vị tiền', calc.unit || company.currency], ['Kiểm toán', company.auditor], ['Chuẩn mực', company.basis]].filter(([, v]) => v);
  const out = []; const add = (a, b, sub, html) => out.push({ a, b, sub, html, subs: [...html.matchAll(/<h2 class="keep"><em>(.*?)<\/em> (.*?)<\/h2>/g)].map((m) => `${m[1]} ${m[2]}`) });

  const purpose = arr(rep.purpose).slice(0, 3);
  add('Hồ sơ', 'doanh nghiệp', 'Doanh nghiệp là ai, kiếm tiền thế nào và báo cáo này trả lời điều gì',
    h2('Tổng quan doanh nghiệp') + paras(arr(rep.profile).length ? rep.profile : company.activity || '[Thiếu thông tin] Chưa có mô tả hoạt động.')
    + `<div class="facts">${facts.map(([k, v]) => `<div><span>${esc(k)}</span><b>${esc(v)}</b></div>`).join('')}</div>`
    + (company.investorGoals ? `<div class="dark"><b>Điều nhà đầu tư quan tâm</b><p>${esc(company.investorGoals)}</p></div>` : '')
    + (purpose.length ? h2('Mục đích báo cáo') + purpose.map((x) => `<p><strong>${esc(x.title)}.</strong> ${esc(x.text)}</p>`).join('') : ''));

  add('Tóm tắt', 'điều hành', 'Kết luận chính, chỉ số then chốt và đánh giá ba nhóm chỉ số',
    lead(rep.headline) + stats + h2('Đánh giá ba nhóm chỉ số') + table([['Nhóm'], ['Tổng quan'], ['Tốt', 'n'], ['Ổn định', 'n'], ['Cần theo dõi', 'n'], ['Yếu', 'n']], rated.tables.map((t) => `<tr><td><b>${esc(t.title.replace(/^Bảng \d — /, ''))}</b></td><td><i class="chip ${t.overall}">${esc(t.overallLabel)}</i></td><td class="n">${t.summary.good}</td><td class="n">${t.summary.stable}</td><td class="n">${t.summary.watch}</td><td class="n">${t.summary.bad}</td></tr>`), 'Mức chấm do code, so sánh theo thời gian trước rồi mới so ngưỡng tham khảo.'));

  add('Kết quả', 'kinh doanh', 'Doanh thu, chi phí, biên lợi nhuận và tăng trưởng (P&L)',
    lead(S('pnl').message) + fig(chart('rev_ni')) + paras(S('pnl').detail) + fig(chart('margins'), 230) + fig(chart('growth'), 230)
    + h2('Phân tích P&L') + narrative(S('pnl')) + h2('Báo cáo P&L qua các kỳ') + fullStmt(calc, 'pnl'));

  const cb = cashBridge(calc);
  add('Dòng', 'tiền', 'Lợi nhuận có thành tiền không, tiền đến từ đâu và đi đâu (Cash Flow)',
    lead(S('cf').message) + (cb ? fig(wfSpec(cb, `Cầu nối tiền ${cb.period}`)) : '') + paras(S('cf').detail) + fig(chart('cash_flow'), 240) + fig(chart('fcf'), 230)
    + h2('Phân tích dòng tiền') + narrative(S('cf')) + h2('Cash Flow qua các kỳ') + fullStmt(calc, 'cf'));

  const eb = equityBridge(calc);
  add('Bảng cân đối', '& vốn', 'Cơ cấu tài sản, nguồn vốn, thanh khoản, đòn bẩy và vốn chủ sở hữu (Balance Sheet)',
    lead(S('bs').message) + fig(chart('assets_struct'), 240) + fig(chart('funding_struct'), 240) + paras(S('bs').detail) + fig(chart('liquidity'), 210) + fig(chart('leverage'), 210)
    + h2('Phân tích cân đối') + narrative(S('bs'))
    + (eb ? h2('Biến động vốn chủ sở hữu') + lead(S('equity').message) + fig(wfSpec(eb, `Cầu nối vốn chủ ${eb.period}`), 230) + `<p class="note">*Thay đổi khác = VCSH cuối − VCSH đầu − lãi sau thuế (cổ tức, phát hành, quỹ…).</p>` + narrative(S('equity')) : '')
    + h2('Balance Sheet qua các kỳ') + fullStmt(calc, 'bs'));

  const dps = ['dp_npm', 'dp_at', 'dp_em', 'dp_roe3', 'dp_tax', 'dp_int', 'dp_ebitm', 'dp_roe5'].map((id) => calc.ratios.find((r) => r.id === id && r.available)).filter(Boolean);
  const show = lastN(per, 5), off = per.length - show.length;
  add('Sinh lời', 'trên vốn', 'ROE theo DuPont và chấm điểm từng chỉ số',
    lead(S('dupont').message) + fig(chart('dupont_roe'), 230) + (dps.length ? table([['Thành phần DuPont'], ...show.map((p) => [p, 'n'])], dps.map((r) => `<tr class="${/roe/.test(r.id) ? 'tot' : ''}"><td>${esc(r.name)} (${r.code})</td>${show.map((_, i) => `<td class="n">${esc(C.fmtVal(r.values[i + off], r.fmt))}</td>`).join('')}</tr>`), 'ROE (3 bước) = Biên LN ròng × Vòng quay TS × Đòn bẩy.') : '')
    + narrative(S('dupont')) + rated.tables.map((t) => h2(`Nhóm ${t.title.replace(/^Bảng \d — /, '')}`) + paras(t.sub) + ratingBlock(t)).join(''));

  if (arr(rep.sections).length) add('Chủ đề', 'chuyên sâu', 'Những vấn đề riêng đáng chú ý của doanh nghiệp',
    rep.sections.map((x) => h2(x.title) + lead(x.message) + (x.chart && x.chart !== 'none' ? fig(chart(x.chart), 230) : '') + paras(x.paragraphs) + narrative(x)).join(''));

  add('Luận điểm', '& khuyến nghị', 'Luận điểm đầu tư, rủi ro, việc cần theo dõi và kết luận',
    (arr(rep.theses).length ? h2('Luận điểm đầu tư') + rep.theses.map((x, i) => `<div class="rec"><b>${String(i + 1).padStart(2, '0')}</b><div><strong>${esc(x.title)}</strong><span class="body">${esc(x.text)}</span>${x.breaks ? `<span>Luận điểm sai nếu: ${esc(x.breaks)}</span>` : ''}${arr(x.codes).length ? `<span>Bằng chứng: ${esc(arr(x.codes).join(', '))}</span>` : ''}</div></div>`).join('') : '')
    + (arr(rep.risks).length ? h2('Rủi ro chính') + table([['Mức'], ['Rủi ro, tác động và cách theo dõi'], ['Mã']], rep.risks.map((x) => `<tr><td><i class="chip ${esc(x.level || 'medium')}">${LV[x.level] || LV.medium}</i></td><td><b>${esc(x.text)}</b>${x.detail ? `<small>${esc(x.detail)}</small>` : ''}${x.monitor ? `<small>Theo dõi: ${esc(x.monitor)}</small>` : ''}</td><td>${esc(arr(x.codes).join(', '))}</td></tr>`)) : '')
    + (arr(rep.actions).length ? h2('Khuyến nghị theo dõi') + table([['Ưu tiên', 'n'], ['Việc cần làm'], ['Vì sao và ngưỡng chú ý']], rep.actions.map((x, i) => `<tr><td class="n">${esc(x.priority || i + 1)}</td><td><b>${esc(x.text)}</b></td><td>${esc(x.why || '')}${x.trigger ? `<small>Ngưỡng: ${esc(x.trigger)}</small>` : ''}</td></tr>`)) : '')
    + (arr(rep.conclusion).length ? h2('Kết luận chung') + paras(rep.conclusion) : ''));

  add('Phụ', 'lục', 'Công thức chỉ số, giả định và giới hạn dữ liệu',
    h2('Chỉ số và công thức') + table([['Chỉ số và công thức'], ...show.map((p) => [p, 'n'])], calc.ratios.filter((r) => r.available).map((r) => `<tr><td><b>${esc(r.code)} · ${esc(r.name)}</b><small>${esc(r.formula)}</small></td>${show.map((_, i) => `<td class="n">${esc(C.fmtVal(r.values[i + off], r.fmt))}</td>`).join('')}</tr>`))
    + h2('Giả định và giới hạn') + bullets(arr(rep.assumptions).length ? rep.assumptions : ['Số liệu lấy từ file người dùng nạp; chỉ số do code tính.'])
    + '<div class="dark"><b>Lưu ý</b><p>Tài liệu chỉ nhằm mục đích phân tích, không phải khuyến nghị mua / bán / nắm giữ cổ phiếu và không dự báo giá. Kết quả phụ thuộc chất lượng dữ liệu người dùng cung cấp.</p></div>');
  return out;
}

const CSS = `@import url('https://fonts.googleapis.com/css2?family=Quicksand:wght@400;500;600;700&display=swap');
@page{size:A4;margin:0}*{box-sizing:border-box}html{-webkit-print-color-adjust:exact;print-color-adjust:exact}
body{margin:0;font:500 12.5px/1.65 ${F};color:${P.ink};background:#fff}
.pg{width:210mm;height:296.8mm;position:relative;overflow:hidden;break-after:page;background:#fff;padding:52px 56px 0}.pg:last-of-type{break-after:auto}
.pb{height:1000px;overflow:hidden;display:flow-root}
.ft{position:absolute;left:56px;right:56px;bottom:24px;display:flex;justify-content:space-between;font-size:9.5px;color:${P.mut};border-top:1px solid ${P.line};padding-top:6px}.ft b{color:${P.acc}}
p{margin:0 0 10px;text-align:justify}p.lead{color:${P.acc};font-weight:700;font-size:14.5px;line-height:1.55;text-align:left}
p.li{position:relative;padding-left:18px;margin:0 0 7px}p.li::before{content:"";position:absolute;left:0;top:8px;width:8px;height:3px;background:${P.acc}}
p.note{font-size:10px;color:${P.mut};margin:-2px 0 14px;text-align:left}
h2{font-size:22px;line-height:1.2;margin:18px 0 12px}h2 em,h1 em{font-style:normal;color:${P.acc}}h3{font-size:13.5px;margin:12px 0 8px}
.opener{display:grid;grid-template-columns:130px 1fr;align-items:start;margin:0 0 22px;padding:0 0 18px;border-bottom:2px solid ${P.ink}}
.opener>b{font-size:62px;line-height:1}.opener h1{font-size:36px;line-height:1.12;margin:0;text-align:right}.opener p{grid-column:2;text-align:right;color:${P.mut};margin:8px 0 0}
.opener.inv{background:${P.ink};color:#fff;margin:0 0 24px;padding:22px 24px 24px;border:0}.opener.inv p{color:#C9C6C4}
.stats{display:grid;grid-template-columns:repeat(3,1fr);gap:0 20px;margin:6px 0 14px}.stats>div{border-top:1px solid ${P.line};padding:10px 0 12px}.stats small{display:block;font-weight:700;font-size:10.5px;line-height:1.35}.stats b{display:block;font-size:28px;color:${P.acc};line-height:1.3}.stats span{font-size:10.5px;font-weight:700}.stats p{font-size:10.5px;color:${P.mut};margin:3px 0 0;text-align:left;line-height:1.4}
.facts{display:grid;grid-template-columns:1fr 1fr;gap:0 24px;margin:4px 0 14px}.facts>div{display:flex;justify-content:space-between;gap:10px;border-top:1px solid ${P.line};padding:7px 0}.facts b{color:${P.acc};text-align:right}
.dark{background:${P.ink};color:#fff;padding:16px 20px;margin:10px 0 14px}.dark b{color:${P.acc}}.dark p{margin:4px 0 0}
figure{margin:6px 0 16px;border-top:2px solid ${P.ink};padding-top:6px}figcaption{display:flex;justify-content:space-between;font-size:11.5px;margin-bottom:4px}figcaption span{color:${P.mut};font-size:10px}figure svg{display:block;max-width:100%;height:auto}
table{width:100%;border-collapse:collapse;font-size:10.5px;line-height:1.45;margin:4px 0 10px}th{text-align:left;border-bottom:2px solid ${P.ink};padding:6px}td{border-bottom:1px solid ${P.line};padding:5px 6px;vertical-align:top}th.n,td.n{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}
td small{display:block;color:${P.mut};font-size:9.5px}tr.tot td{font-weight:700;border-bottom:2px solid ${P.ink}}tr.grp td{background:${P.soft};font-weight:700;color:${P.acc}}
.chip{display:inline-block;font-style:normal;font-weight:700;font-size:9.5px;color:#fff;padding:1px 8px;white-space:nowrap}.good{background:${P.good}}.stable,.low{background:#6B7684}.watch,.medium{background:#C98A12}.bad,.high{background:${P.bad}}.na{background:${P.na}}
.rec{display:flex;gap:16px;border-top:1px solid ${P.line};padding:10px 0}.rec>b{font-size:24px;color:${P.acc};line-height:1.1;width:40px;flex:none}.rec strong{display:block;font-size:13px}.rec span{display:block;color:${P.mut};font-size:11px}.rec span.body{color:${P.ink};font-size:12.5px;margin:3px 0}
.pg.cv{background:${P.ink};color:#fff;padding:0}.cv>svg{position:absolute;right:0;top:0}
.cv .logo{position:absolute;left:62px;top:60px;display:flex;gap:12px;align-items:center;font-weight:700;font-size:15px}.cv .logo i{width:28px;height:28px;background:linear-gradient(${P.acc} 0 42%,transparent 42% 58%,${P.acc} 58%)}
.cv .tx{position:absolute;left:62px;right:62px;bottom:150px}.cv .yr{font-size:66px;color:${P.acc};line-height:1}.cv h1{font-size:40px;line-height:1.18;margin:8px 0 22px;max-width:520px}.cv .tx p{font-size:17px;text-align:left}
.cv .rule{position:absolute;left:62px;right:62px;bottom:100px;border-top:1px solid #8F8C8A}.cv .small{position:absolute;right:62px;bottom:52px;display:flex;gap:36px;font-size:10px;color:#C9C6C4}
.pg.toc{background:${P.ink};color:#fff}.toc h1{font-size:34px;margin:10px 0 24px}.toc .g{display:grid;grid-template-columns:1fr 1fr;gap:22px 34px;border-top:1px solid #6B6866;padding-top:24px}.toc .c>b{display:flex;justify-content:space-between;gap:8px;font-size:13px;border-bottom:1px solid #4A4847;padding-bottom:5px;margin-bottom:6px}.toc .c>b i{font-style:normal;color:${P.acc}}.toc .c>span{display:block;font-size:11px;color:#C9C6C4}.toc .ft{border-color:#4A4847}
.msg h1{font-size:34px;line-height:1.15;margin:0 0 20px}.quote{display:flex;gap:14px;font-size:16px;font-weight:700;line-height:1.5;margin:0 0 20px}.quote::before{content:"“";color:${P.acc};font-size:52px;line-height:1}
#src{position:absolute;left:0;top:0;width:682px;visibility:hidden}
body.pv{background:#CFCBC8;padding:16px 0}body.pv .pg{margin:0 auto 16px;box-shadow:0 6px 24px rgba(0,0,0,.22)}`;

const pills = () => `<svg width="560" height="1123" viewBox="0 0 560 1123"><defs><linearGradient id="pill" x1="0" x2="1"><stop offset="0" stop-color="${P.ink}"/><stop offset=".6" stop-color="#3D3C3B"/><stop offset="1" stop-color="#474645"/></linearGradient></defs>${[[250, 90, 300], [60, 300, 300], [300, 250, 300], [120, 450, 520], [60, 620, 300], [300, 560, 300], [120, 790, 520], [60, 950, 300], [300, 880, 300]].map(([x, y, w]) => `<rect x="${x}" y="${y}" width="${w}" height="84" rx="42" fill="url(#pill)" transform="rotate(-28 ${x + w / 2} ${y + 42})"/>`).join('')}</svg>`;

/** chạy trong trang: xếp các khối của từng chương vào trang A4, tách bảng dài, đánh số trang và điền mục lục */
function paginate(max) {
  const src = document.getElementById('src'); const back = document.getElementById('back'); let pb;
  const over = () => pb.scrollHeight > pb.clientHeight + 1;
  const page = () => { const pg = document.createElement('section'); pg.className = 'pg'; pg.innerHTML = '<div class="pb"></div><div class="ft"><span>' + src.dataset.foot + '</span><b></b></div>'; document.body.insertBefore(pg, back); pb = pg.firstChild; };
  const breakPage = () => { const carry = []; while (pb.children.length > 1 && pb.lastElementChild.classList.contains('keep')) { carry.unshift(pb.lastElementChild); pb.lastElementChild.remove(); } page(); carry.forEach((c) => pb.appendChild(c)); };
  [...src.children].forEach((ch) => {
    page();
    [...ch.children].forEach((el) => {
      pb.appendChild(el); if (!over()) return;
      if (!el.matches('table.split')) { el.remove(); breakPage(); pb.appendChild(el); return; }
      const rows = [...el.tBodies[0].rows]; rows.forEach((r) => r.remove()); let t = el;
      if (over()) { el.remove(); breakPage(); pb.appendChild(el); }
      for (const r of rows) {
        t.tBodies[0].appendChild(r); if (!over()) continue;
        r.remove(); const next = el.cloneNode(true); next.tBodies[0].innerHTML = '';
        if (!t.tBodies[0].rows.length) { t.remove(); breakPage(); } else page();
        t = next; pb.appendChild(t); t.tBodies[0].appendChild(r);
      }
    });
  });
  src.remove();
  const all = [...document.querySelectorAll('section.pg')];
  all.forEach((s, i) => { const b = s.querySelector('.ft b'); if (b) b.textContent = i + 1; const o = s.querySelector('.opener'); if (o) { const t = document.querySelector('[data-toc="' + o.dataset.i + '"]'); if (t) t.textContent = i + 1; } });
  if (max) all.slice(max).forEach((s) => s.remove());
}

function docHtml(rep, calc, company, H_, opt = {}) {
  const per = calc.periods; const period = `${per[0]}–${per[per.length - 1]}`; const title = rep.title || 'Báo cáo tài chính dành cho Nhà đầu tư';
  const ch = chapters(rep, calc, company, H_); const foot = `${esc(company.name || '')} · Báo cáo Nhà đầu tư · ${esc(period)}`;
  const letter = rep.letter || {};
  const logo = `<div class="logo"><i></i><span>${esc(company.name || 'FinLens')}</span></div>`;
  const cover = `<section class="pg cv">${pills()}${logo}<div class="tx"><div class="yr">${esc(per[per.length - 1])}</div><h1>${esc(title)}</h1><p>${esc(rep.subtitle || '')}</p></div><div class="rule"></div><div class="small"><span>Kỳ phân tích ${esc(period)}</span><span>Đơn vị: ${esc(calc.unit || '')}</span></div></section>`;
  const msg = `<section class="pg msg"><div class="pb"><h1><em>Thông điệp</em><br>gửi nhà đầu tư</h1><div class="quote"><span>${esc(letter.quote || rep.headline || '')}</span></div>${paras(arr(letter.paragraphs).length ? letter.paragraphs : 'Các chương sau trình bày chi tiết kết quả kinh doanh, dòng tiền, cân đối vốn, khả năng sinh lời, rủi ro và việc cần theo dõi.')}</div><div class="ft"><span>${foot}</span><b>2</b></div></section>`;
  const toc = `<section class="pg toc"><h1>Mục lục</h1><div class="g">${ch.map((c, i) => `<div class="c"><b><span>${String(i + 1).padStart(2, '0')} · ${esc(c.a)} ${esc(c.b)}</span><i data-toc="${i}"></i></b>${c.subs.slice(0, 7).map((s) => `<span>${s}</span>`).join('')}</div>`).join('')}</div><div class="ft"><span>${foot}</span><b>3</b></div></section>`;
  const back = `<section class="pg cv" id="back">${pills()}${logo}<div class="tx"><h1>${esc(company.name || '')}</h1><p>Báo cáo phân tích kỳ ${esc(period)} dành cho nhà đầu tư.</p></div><div class="rule"></div><div class="small"><span>FinLens · Financial Statement Analyzer</span></div></section>`;
  const src = `<div id="src" data-foot="${foot}">${ch.map((c, i) => `<div><div class="opener keep${i % 3 === 1 ? ' inv' : ''}" data-i="${i}"><b>${String(i + 1).padStart(2, '0')}</b><h1><em>${esc(c.a)}</em> ${esc(c.b)}</h1><p>${esc(c.sub)}</p></div>${c.html}</div>`).join('')}</div>`;
  const script = `<script>${paginate.toString()};Promise.all([500,700].map(function(w){return document.fonts.load(w+' 12px Quicksand','Đa')})).catch(function(){}).then(function(){return document.fonts.ready}).then(function(){paginate(${opt.maxPages || 0});${opt.preview ? 'function z(){document.body.style.zoom=Math.min(1,(innerWidth-40)/794)}z();onresize=z' : ''}})</script>`;
  return `<!doctype html><html lang="vi"><head><meta charset="utf-8"><title>${esc(title)}</title><style>${CSS}</style></head><body class="${opt.preview ? 'pv' : ''}">${cover}${msg}${toc}${back}${src}${script}</body></html>`;
}

module.exports = { docHtml };
