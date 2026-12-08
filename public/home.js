/* Trang chủ: Workflow các chặng (node graph + hiệu ứng truyền dữ liệu) */
const NS_ICON = { pending: '○', running: '', review: '◐', done: '✓', error: '!' };
const ST_TEXT = { pending: 'Waiting', running: 'Processing…', review: 'Review & confirm', done: 'Confirmed', error: 'Error' };

function closeModal() { document.querySelectorAll('.modal-bg').forEach((m) => m.remove()); document.onkeydown = null; }

function showError(r, i) {
  closeModal();
  const s = r.stages[i], d = s.errorDetail || {};
  const bg = document.createElement('div'); bg.className = 'modal-bg';
  const block = (title, txt) => (txt ? `<div class="m-sec"><b>${title}</b><pre>${esc(txt)}</pre></div>` : '');
  bg.innerHTML = `<div class="modal" role="dialog" aria-modal="true">
    <div class="modal-h"><div><span class="pill err">Lỗi chặng ${i + 1}</span><h3>${esc(s.name)} thất bại</h3></div><button class="icon-btn" data-x aria-label="Đóng">✕</button></div>
    <div class="modal-b">
      <div class="err-box" style="font-size:13px">${esc(s.error || 'Không rõ nguyên nhân')}</div>
      <div class="meta kv"><span>Model <b>${esc(s.model)}</b></span><span>Thời điểm <b>${d.at ? new Date(d.at).toLocaleString('vi-VN') : '—'}</b></span><span>Exit code <b>${d.exitCode ?? '—'}</b></span><span>Prompt ước tính <b>~${fmt(s.promptTokensEst)}</b> token</span><span>Thời gian <b>${dur((s.endedAt || 0) - (s.startedAt || 0))}</b></span></div>
      ${block('Lệnh gọi', d.command)}${block('stderr', d.stderr)}${block('stdout', d.stdout)}${block('Stack', d.stack)}
      <div class="m-sec"><b>File chi tiết</b><div class="files"><a href="/api/runs/${r.id}/stages/${s.id}/error.json" target="_blank">error.json</a><a href="/api/runs/${r.id}/stages/${s.id}/prompt.md" target="_blank">prompt.md</a></div></div>
    </div>
    <div class="modal-f"><select data-model style="width:auto">${modelOptions(s.model)}</select>
      <button class="btn ghost sm" data-copy>Sao chép lỗi</button><button class="btn acc sm" data-retry>↻ Chạy lại từ chặng này</button></div></div>`;
  document.body.appendChild(bg);
  const close = () => closeModal();
  bg.onclick = (e) => { if (e.target === bg) close(); };
  bg.querySelector('[data-x]').onclick = close;
  document.onkeydown = (e) => { if (e.key === 'Escape') close(); };
  bg.querySelector('[data-copy]').onclick = () => { navigator.clipboard?.writeText([s.error, d.stderr, d.stdout].filter(Boolean).join('\n\n')); toast('Đã sao chép'); };
  bg.querySelector('[data-retry]').onclick = async () => {
    try { await jsend(`/api/runs/${r.id}/stages/${i}/rerun`, 'POST', { model: bg.querySelector('[data-model]').value }); close(); location.hash = '#home/' + r.id; vHome(r.id); }
    catch (e) { toast(e.message); }
  };
  bg.querySelector('.modal').focus?.();
}

const fmtDT = (t) => { const d = new Date(t); if (isNaN(d)) return ''; const p = (n) => String(n).padStart(2, '0'); return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`; };

// Các nút trong sơ đồ: 0 đầu vào · 1–4 = Company, BS, CF, P&L · 5–6 = 2 nhánh báo cáo (Chủ doanh nghiệp / Nhà đầu tư)
const AUD_INFO = { owner: { idx: 5, name: 'Business Owner', desc: 'Liquidity, cash flow, working capital and management actions.' }, investor: { idx: 6, name: 'Investor', desc: 'Return on capital (DuPont), earnings quality, capital structure and risks.' } };
const statusPillEn = (s) => ({ done: '<span class="pill ok">Done</span>', running: '<span class="pill run"><span class="spin"></span> Running</span>', error: '<span class="pill err">Error</span>', pending: '<span class="pill mut">Waiting</span>', partial: '<span class="pill mut">Partial</span>', waiting: '<span class="pill warn">⏸ Choose audience</span>', draft: '<span class="pill mut">Draft</span>' }[s] || '');
const askedKey = (r) => 'fsa-asked-' + r.id;

function openAudienceModal(r, opt = {}) {
  closeModal();
  const reps = r.reports || {}; const doneA = (a) => r.stages[AUD_INFO[a].idx] && r.stages[AUD_INFO[a].idx].status === 'done';
  let sel = opt.pick || (doneA('owner') && !doneA('investor') ? 'investor' : 'owner');
    const bg = document.createElement('div'); bg.className = 'modal-bg';
  const left = ['owner', 'investor'].filter((a) => !doneA(a));
  const title = left.length === 2 ? 'Who is the report for?' : left.length === 1 ? `Create the ${AUD_INFO[left[0]].name} report next?` : 'Regenerate a report';
  const sub = left.length === 2 ? 'All five stages are reviewed and confirmed. Pick the audience — you can create the other report afterwards.' : left.length === 1 ? 'The first report is ready. You can create the other one from the same analysis.' : 'Both reports exist. Pick one to regenerate.';
  const body = () => `<p class="sub" style="margin:0 0 12px">${sub}</p><div class="aud-grid">${['owner', 'investor'].map((a) => `<button type="button" class="aud ${sel === a ? 'on' : ''} ${doneA(a) ? 'done' : ''}" data-a="${a}"><b>${AUD_INFO[a].name}</b><span>${AUD_INFO[a].desc}</span><div class="st">${doneA(a) ? '<span class="pill ok">✓ Created</span>' : (reps[a] && reps[a].status === 'error') ? '<span class="pill err">Last attempt failed</span>' : '<span class="pill mut">Not created</span>'}</div></button>`).join('')}</div>
    <p class="sub" style="margin:12px 0 0">Next, you will preview 2–4 pages and choose <b>PDF / PowerPoint</b> before exporting.</p>`;
  bg.innerHTML = `<div class="modal" role="dialog" aria-modal="true" style="max-width:680px"><div class="modal-h"><div><span class="pill warn">Choose audience</span><h3>${title}</h3></div><button class="icon-btn" data-x aria-label="Đóng">✕</button></div><div class="modal-b" id="ab">${body()}</div><div class="modal-f"><select data-model style="width:auto">${modelOptions((r.stages[5] || {}).model || 'sonnet')}</select><button class="btn ghost sm" data-x>Later</button><button class="btn acc sm" data-ok>Create report</button></div></div>`;
  document.body.appendChild(bg);
  const bind = () => { bg.querySelectorAll('.aud').forEach((b) => (b.onclick = () => { sel = b.dataset.a; $('#ab', bg).innerHTML = body(); bind(); }));  };
  bind();
  const close = () => closeModal(); bg.onclick = (e) => { if (e.target === bg) close(); }; bg.querySelectorAll('[data-x]').forEach((b) => (b.onclick = close));
  document.onkeydown = (e) => { if (e.key === 'Escape') close(); };
  bg.querySelector('[data-ok]').onclick = async () => {
        const btn = bg.querySelector('[data-ok]'); btn.disabled = true; btn.textContent = 'Starting…';
    try { await jsend(`/api/runs/${r.id}/report`, 'POST', { audience: sel, model: bg.querySelector('[data-model]').value }); close(); window.refreshActivity && window.refreshActivity(); opt.refresh && opt.refresh(); }
    catch (e) { btn.disabled = false; btn.textContent = 'Create report'; toast(e.message); }
  };
}
window.openAudienceModal = openAudienceModal;

// ---------- Xem trước 2–4 trang (Owner: mẫu 1 Navy & Mint · Investor: mẫu 2, PDF dọc + slide 16:9), xuất PDF / PowerPoint ----------
async function openReviewModal(r, aud, opt = {}) {
  closeModal();
  const idx = AUD_INFO[aud].idx, st = r.stages[idx], rp = (r.reports || {})[aud] || {};
  let pages = 4; const fm = { pdf: (rp.formats || ['pdf', 'pptx']).includes('pdf'), pptx: (rp.formats || ['pdf', 'pptx']).includes('pptx') };
  const sid = st.id; const dl = (f) => `/api/runs/${r.id}/stages/${sid}/${encodeURIComponent(f)}`;
  const bg = document.createElement('div'); bg.className = 'modal-bg';
  bg.innerHTML = `<div class="modal rvw" role="dialog" aria-modal="true"><div class="modal-h"><div><span class="pill warn">Review &amp; export</span><h3>${esc(AUD_INFO[aud].name)} report</h3></div><button class="icon-btn" data-x aria-label="Close">✕</button></div>
    <div class="rvw-b"><aside class="rvw-side"><b class="rvw-t">1 · Preview pages</b><div class="rvw-pg" id="rv-pg"></div><b class="rvw-t">2 · Format</b>
      <div class="fmt-row" style="margin:6px 0 0"><label><input type="checkbox" data-f="pdf"> PDF</label><label><input type="checkbox" data-f="pptx"> PowerPoint</label></div><div id="rv-out" class="rvw-out"></div></aside>
      <section class="rvw-main"><div class="rvw-bar"><span id="rv-cap"></span><a class="btn ghost sm" id="rv-newtab" target="_blank" style="text-decoration:none">Open full preview ↗</a></div><iframe id="rv-frame" title="Report preview"></iframe></section></div>
    <div class="modal-f"><button class="btn ghost sm" data-x>Close</button><button class="btn acc" id="rv-export">⬇ Export report</button></div></div>`;
  document.body.appendChild(bg);
  const frame = $('#rv-frame', bg), out = $('#rv-out', bg);
  const load = () => {
    frame.classList.add('loading'); frame.src = `/api/runs/${r.id}/report/${aud}/preview?pages=${pages}&t=${Date.now()}`;
    $('#rv-newtab', bg).href = `/api/runs/${r.id}/report/${aud}/preview?pages=all`; $('#rv-cap', bg).textContent = `${aud === 'investor' ? 'Noir & Orange template · A4 document (PowerPoint is a 16:9 deck)' : 'Navy & Mint template'} · first ${pages} pages`;
  };
  const drawPages = () => {
    $('#rv-pg', bg).innerHTML = [2, 3, 4].map((n) => `<button type="button" class="${n === pages ? 'on' : ''}" data-n="${n}">${n} pages</button>`).join('');
    $('#rv-pg', bg).querySelectorAll('button').forEach((b) => (b.onclick = () => { pages = +b.dataset.n; drawPages(); load(); }));
  };
  frame.onload = () => frame.classList.remove('loading');
  bg.querySelectorAll('[data-f]').forEach((c) => { c.checked = fm[c.dataset.f]; c.onchange = () => (fm[c.dataset.f] = c.checked); });
  const files = () => (r.reports || {})[aud]?.status === 'done' ? ((r.reports || {})[aud].files || []).filter((f) => /\.(pdf|pptx|html)$/i.test(f) && !f.includes('/')) : [];
  const showFiles = (list) => { out.innerHTML = list.length ? `<b class="rvw-t">Exported files</b>` + list.map((f) => `<a class="zip" href="${dl(f)}?download=1">⬇ ${esc(f)}</a>` + (/\.pdf$/i.test(f) ? ` <a class="zip" href="${dl(f)}?inline=1" target="_blank">👁</a>` : '')).join('') : ''; };
  showFiles(files());
  const close = () => closeModal(); bg.onclick = (e) => { if (e.target === bg) close(); }; bg.querySelectorAll('[data-x]').forEach((b) => (b.onclick = close)); document.onkeydown = (e) => { if (e.key === 'Escape') close(); };
  $('#rv-export', bg).onclick = async () => {
    const formats = Object.keys(fm).filter((k) => fm[k]); if (!formats.length) return toast('Choose at least one format');
    const btn = $('#rv-export', bg); btn.disabled = true; btn.innerHTML = '<span class="spin"></span> Exporting…';
    try {
      const j = await jsend(`/api/runs/${r.id}/report/${aud}/export`, 'POST', { formats });
      showFiles(j.files.filter((f) => /\.(pdf|pptx|html)$/i.test(f))); if (j.errors && j.errors.length) toast(j.errors.join(' · ')); else toast('✓ Exported');
      window.refreshActivity && window.refreshActivity(); opt.refresh && opt.refresh();
    } catch (e) { toast(e.message); }
    btn.disabled = false; btn.textContent = '⬇ Export report';
  };
  drawPages(); load();
}
window.openReviewModal = openReviewModal;

// ---------- Review từng chặng: xem kết quả → "Chốt" → chặng kế tiếp mới chạy ----------
const RK = { good: 'Good', stable: 'Stable', watch: 'Watch', bad: 'Weak', na: 'n/a' };
const fv = (v, f) => (v == null ? '—' : f === 'pct' ? (v * 100).toLocaleString('vi-VN', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + '%' : f === 'x' ? v.toLocaleString('vi-VN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + 'x' : f === 'days' ? Math.round(v).toLocaleString('vi-VN') + ' d' : Math.abs(v) >= 100 ? Math.round(v).toLocaleString('vi-VN') : v.toLocaleString('vi-VN', { maximumFractionDigits: 2 }));
const NEXT_TXT = ['Confirm all three statements to start Company Profile.', null, null, 'Confirm to start the Analysis stage (combines the three statements).', 'Confirm to choose the Owner / Investor report.'];

function ratingTables(tb) {
  return `<div class="rt-sum">${tb.tables.map((t) => `<span class="rt-pill rk ${t.overall}"><b>${esc(t.title.replace(/^Bảng \d — /, ''))}</b> ${esc(RK[t.overall] || '')}</span>`).join('')}<small>Period ${esc(tb.periodLast)} vs ${esc(tb.periodPrev || '—')} · rated by code</small></div>` +
    tb.tables.map((t) => { const s = t.summary;
      return `<div class="rt-card"><div class="rt-h"><div><b>${esc(t.title)}</b><small>${esc(t.sub)}</small></div><span class="rt-cnt"><i class="rk good">${s.good}</i><i class="rk stable">${s.stable}</i><i class="rk watch">${s.watch}</i><i class="rk bad">${s.bad}</i></span></div>
        <div style="overflow:auto"><table class="tbl rt"><tr><th>Indicator</th><th>${esc(tb.periodPrev || 'Prev')}</th><th>${esc(tb.periodLast)}</th><th>Rating</th><th>Why</th></tr>
        ${t.groups.map((g) => `<tr class="rt-g"><td colspan="5">${esc(g.group)}</td></tr>` + g.rows.map((r) => `<tr><td><span class="rt-code">${esc(r.code)}</span> ${esc(r.name)}</td><td>${esc(r.prev)}</td><td><b>${esc(r.last)}</b>${r.trend ? `<span class="rt-tr">${r.trend === 'up' ? '▲' : r.trend === 'down' ? '▼' : '■'}</span>` : ''}</td><td><span class="rk ${r.rating}">${esc(RK[r.rating])}</span></td><td class="rt-why">${esc(r.note)}</td></tr>`).join('')).join('')}</table></div></div>`; }).join('');
}
function readChecks(dc, mt) {
  let h = '';
  if (dc) {
    const bad = (dc.issues || []).filter((i) => i.sev !== 'info');
    h += `<div class="rv-box"><div class="rv-h"><b>Data check</b><span>${esc(dc.file || '')} · sheet “${esc(dc.sheet || '')}” · ${(dc.periods || []).length} periods · unit ${esc(dc.unit || '?')}${dc.edited ? ' · edited by you' : ''}</span>
      <span>${dc.errors ? `<i class="pill err">${dc.errors} errors</i>` : '<i class="pill ok">0 errors</i>'} ${dc.warns ? `<i class="pill warn">${dc.warns} warnings</i>` : ''}</span></div>
      ${bad.length ? `<ul class="rv-iss">${bad.slice(0, 6).map((i) => `<li class="${i.sev}">${esc(i.msg)}</li>`).join('')}${bad.length > 6 ? `<li>… and ${bad.length - 6} more</li>` : ''}</ul>` : '<p class="sub" style="margin:6px 0 0">All balance and cross-statement checks passed.</p>'}</div>`;
  }
  const rows = ((mt && mt.ratios) || []).filter((x) => x.available && x.last).slice(0, 8);
  if (rows.length) h += `<div class="rv-box"><div class="rv-h"><b>Key indicators</b><span>computed by code</span></div><div style="overflow:auto"><table class="tbl rt"><tr><th>Indicator</th><th>${esc(rows[0].prev ? rows[0].prev.period : 'Prev')}</th><th>${esc(rows[0].last.period)}</th><th>Change</th></tr>
    ${rows.map((x) => { const d = x.prev ? x.last.value - x.prev.value : null; const good = d == null || x.better === 'none' ? null : (x.better === 'down' ? d < 0 : d > 0);
      return `<tr><td><span class="rt-code">${esc(x.code)}</span> ${esc(x.name)}</td><td>${x.prev ? fv(x.prev.value, x.fmt) : '—'}</td><td><b>${fv(x.last.value, x.fmt)}</b></td><td>${d == null ? '—' : `<span class="rt-tr ${good == null ? 'flat' : good ? 'up' : 'down'}">${d > 0 ? '▲' : d < 0 ? '▼' : '■'}</span>`}</td></tr>`; }).join('')}</table></div></div>`;
  return h;
}

async function openStageReview(r, i, opt = {}) {
  closeModal();
  const s = r.stages[i], meta = META.stages[i] || {}, en = meta.en || s.name, base = `/api/runs/${r.id}/stages/${s.id}/`;
  const confirmed = s.review === 'confirmed', last = i === META.flowEnd, kind = meta.kind;
  const bg = document.createElement('div'); bg.className = 'modal-bg';
  bg.innerHTML = `<div class="modal rv-st" role="dialog" aria-modal="true"><div class="modal-h"><div><span class="pill ${confirmed ? 'ok' : 'warn'}">${confirmed ? '✓ Confirmed' : 'Review'} · stage ${i + 1} of ${META.flowEnd + 1}</span><h3>${esc(en)}</h3></div><button class="icon-btn" data-x aria-label="Close">✕</button></div>
    <div class="modal-b" id="rvb"><p class="sub"><span class="spin"></span> Loading…</p></div>
    <div class="modal-f"><select data-model style="width:auto">${modelOptions(s.model)}</select><button class="btn ghost sm" data-redo>↻ Re-run</button><a class="btn ghost sm" href="#run/${r.id}" style="text-decoration:none" data-x>Full results ↗</a>
      ${confirmed ? '<button class="btn ghost sm" data-x>Close</button>' : `<button class="btn acc" data-ok>${last ? 'Confirm &amp; choose report →' : 'Confirm &amp; continue →'}</button>`}</div></div>`;
  document.body.appendChild(bg);
  const close = () => closeModal(); bg.onclick = (e) => { if (e.target === bg) close(); }; bg.querySelectorAll('[data-x]').forEach((b) => (b.onclick = close)); document.onkeydown = (e) => { if (e.key === 'Escape') close(); };
  const get = async (f, json) => { try { const t = await (await api(base + f)).text(); return json ? JSON.parse(t) : t; } catch { return null; } };
  const readStage = ['bs', 'pnl', 'cf'].includes(kind);
  const [txt, dc, mt, tb] = await Promise.all([get('result.md'), readStage ? get('data-checks.json', true) : null, readStage ? get('metrics.json', true) : null, kind === 'analysis' ? get('tables.json', true) : null]);
  const body = $('#rvb', bg); if (!body) return;
  body.innerHTML = `${NEXT_TXT[i] && !confirmed ? `<p class="sub rv-next">${esc(NEXT_TXT[i])}</p>` : ''}${tb ? ratingTables(tb) : ''}${readStage ? readChecks(dc, mt) : ''}
    <div class="rv-box"><div class="rv-h"><b>${kind === 'analysis' ? 'Insights from the three tables' : 'Model analysis'}</b><span>${esc(s.usedModel || s.model || '')}</span></div><div class="rv-md md">${txt ? md(txt) : '<p class="sub">No result yet.</p>'}</div></div>`;
  const ok = bg.querySelector('[data-ok]');
  if (ok) ok.onclick = async () => {
    ok.disabled = true; ok.innerHTML = '<span class="spin"></span> Confirming…';
    try { await jsend(`/api/runs/${r.id}/stages/${i}/confirm`, 'POST', {}); close(); toast('✓ Confirmed — ' + en); window.refreshActivity && window.refreshActivity(); opt.refresh && opt.refresh(); }
    catch (e) { ok.disabled = false; ok.innerHTML = last ? 'Confirm &amp; choose report →' : 'Confirm &amp; continue →'; toast(e.message); }
  };
  bg.querySelector('[data-redo]').onclick = async () => {
    const later = r.stages.filter((q, k) => k > i && k <= META.flowEnd && q.status !== 'pending').length;
    if (later && !confirm(`Re-running "${en}" resets ${later} later stage(s) — they must be run and confirmed again.\n\nOK = re-run · Cancel = keep`)) return;
    try { await jsend(`/api/runs/${r.id}/stages/${i}/rerun`, 'POST', { model: bg.querySelector('[data-model]').value }); close(); window.refreshActivity && window.refreshActivity(); opt.refresh && opt.refresh(); }
    catch (e) { toast(e.message); }
  };
}
window.openStageReview = openStageReview;

const HICO = {
  tok: '<svg viewBox="0 0 24 24"><path d="M4 19V5M4 19h16M8 15l3-4 3 3 5-7"/></svg>',
  ctx: '<svg viewBox="0 0 24 24"><path d="M12 3v9h9"/><circle cx="12" cy="12" r="9"/></svg>',
  ok: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M8 12.5l2.7 2.7L16 9.5"/></svg>',
  cost: '<svg viewBox="0 0 24 24"><path d="M12 3v18M16.5 7.5C15.5 6.3 14 5.7 12 5.7c-2.6 0-4.2 1.2-4.2 3 0 4.2 8.6 2 8.6 6.3 0 1.8-1.7 3.3-4.4 3.3-2.1 0-3.8-.7-4.8-2"/></svg>',
};
// Hiệu ứng "hiện ra lần lượt" mọi phần tử khi vào Home
function revealHome(fromInner) {
  const sel = ['.lp-nav', '.lp-pill', '.lp-stage h2', '.lp-stage > p', '.lp-cta', '.lp-globe', '.lp-card', '.lp-bar', '.homebar', '#repbar .rep-banner', '.hf-head', '.hf-canvas .hn', '.hf-legend', '.hf-table'];
  if (fromInner) {
    // Quay về từ trang khác: quả cầu hiện trước → 4 thẻ "bung" ra từ quả cầu về hai bên → các phần còn lại hiện sau
    const globe = view.querySelector('.lp-globe'); const gr = globe ? globe.getBoundingClientRect() : null;
    const gx = gr ? gr.left + gr.width / 2 : innerWidth / 2, gy = gr ? gr.top + gr.height / 2 : innerHeight / 2;
    if (globe) { globe.classList.add('rv', 'first'); }
    const cards = [...view.querySelectorAll('.lp-card')], rects = cards.map((c) => c.getBoundingClientRect());   // đọc hết trước, ghi sau (tránh ép layout nhiều lần)
    cards.forEach((c, k) => {
      const r = rects[k]; c.style.setProperty('--dx', Math.round(gx - (r.left + r.width / 2)) + 'px'); c.style.setProperty('--dy', Math.round(gy - (r.top + r.height / 2)) + 'px'); c.style.setProperty('--bi', k);
      c.classList.add('rv-burst');
    });
    let i = 0;
    sel.filter((s) => !['.lp-nav', '.lp-globe', '.lp-card'].includes(s)).forEach((s) => view.querySelectorAll(s).forEach((el) => { el.classList.add('rv', 'rv-late'); el.dataset.rv = '1'; el.style.setProperty('--i', i++); }));
    return;
  }
  let i = 0; sel.forEach((s) => view.querySelectorAll(s).forEach((el) => { el.classList.add('rv'); el.dataset.rv = '1'; el.style.setProperty('--i', i++); }));
}

async function vHome(id) {
  stopPoll();
  $('#title').textContent = 'Home · Workflow';
  const runs = await jget('/api/runs');
  if (!id && runs.length) id = runs[0].id;
  const ST = META.stages;   // 7 chặng
  const TAGS = ['INPUT', 'BRANCH 1', 'BRANCH 2', 'BRANCH 3', 'MERGE', 'ANALYSIS', 'OUTPUT A', 'OUTPUT B'];
  const NK = ['in', 'bs', 'pnl', 'cf', 'company', 'analysis', 'owner', 'investor'];
  const POS = [[1, 2], [2, 1], [2, 2], [2, 3], [3, 2], [4, 2], [5, 1], [5, 3]];   // [cột, hàng] trên lưới
  const nodes = [{ k: 'in', name: 'Input Data' }, ...ST.map((s, k) => ({ k: s.id, name: s.en || s.name, branch: k >= 5 }))];
  const EDGES = [[0, 1], [0, 2], [0, 3], [1, 4], [2, 4], [3, 4], [4, 5], [5, 6], [5, 7]];   // Input → 3 nhánh đọc → Company Profile → Analysis → 2 báo cáo
  const flowStages = (r) => META.stages.slice(0, META.flowEnd + 1).map((_, k) => r?.stages?.[k]);
  const confirmedAll = (r) => !!r && flowStages(r).every((q) => q && q.status === 'done' && q.review === 'confirmed');
  const nodeHtml = (n, i) => `<div class="hn pending ${n.branch ? 'branch' : ''}" data-i="${i}" style="grid-column:${POS[i][0]};grid-row:${POS[i][1]}" ${i > 0 ? 'tabindex="0" role="button"' : ''}><i class="port l"></i><i class="port r"></i>
    <div class="hn-top"><span class="hn-i">${sico(NK[i], 16)}</span><span class="hn-t">${TAGS[i]}</span><span class="hn-ico"></span></div><b class="hn-n">${esc(n.name)}</b><div class="hn-s"></div><div class="hn-x"></div><button class="hn-err" hidden>Details</button></div>`;
  view.innerHTML = homeHero() + `
  <div class="card homebar">
    <div class="hb-strip">
      <div class="hb-cur"><span class="hb-lbl">Current run</span><b id="hb-title">No runs yet</b><span id="hb-sub">Upload the three statements to begin.</span></div>
      <div class="hb-ctl"><span id="hb-pill"></span>
        ${runs.length ? `<label class="hb-sel"><span>Switch run</span><select id="runsel" aria-label="Switch run">${runs.map((x) => `<option value="${x.id}" ${x.id === id ? 'selected' : ''}>${fmtDT(x.createdAt)} · ${esc(x.file || 'unnamed')}${{ done: ' · ✓', error: ' · ✗', running: ' · …', waiting: ' · ⏸' }[x.status] || ''}</option>`).join('')}</select></label>` : ''}
        <a class="btn acc sm" href="#analysis" style="text-decoration:none">＋ New analysis</a></div>
    </div>
  </div>
  <div id="repbar"></div>
  <div class="card hf">
    <div class="hf-head"><div><small>RUN WORKFLOW</small><h2>Financial Statement Pipeline</h2></div><div class="hf-imp" id="hstats"></div></div>
    <div class="hf-canvas" id="flow"><svg id="edges" aria-hidden="true"></svg>
      <div class="hf-nodes" id="nodes">${nodes.map(nodeHtml).join('')}</div></div>
    <div class="hf-legend"><span><i class="lg pending"></i>Waiting</span><span><i class="lg running"></i>Running</span><span><i class="lg review"></i>Review</span><span><i class="lg done"></i>Confirmed</span><span><i class="lg error"></i>Error</span></div>
  </div>
  <div class="card hf-table"><h2>Stage overview</h2><div style="overflow:auto"><table class="tbl" id="htbl"></table></div></div>`;

  const flow = $('#flow'), svg = $('#edges'), nodeEls = [...view.querySelectorAll('.hn')];
  let run = null, prev = {}, lastStates = [], lastSig = '';
  const states = (r) => nodes.map((n, i) => { if (i === 0) return r ? 'done' : 'pending'; const q = r?.stages?.[i - 1]; if (!q) return 'pending'; return q.status === 'done' && i - 1 <= META.flowEnd && q.review !== 'confirmed' ? 'review' : q.status; });
  let edgeRaf = 0; const scheduleEdges = () => { if (!edgeRaf) edgeRaf = requestAnimationFrame(() => { edgeRaf = 0; drawEdges(); }); };
  const drawEdges = () => {
    svg.setAttribute('width', flow.scrollWidth); svg.setAttribute('height', flow.scrollHeight);
    // toạ độ theo offsetLeft/offsetTop (không bị ảnh hưởng bởi transform của hiệu ứng hiện ra) → đường nối luôn thẳng hàng
    const off = (el) => { let x = 0, y = 0, e = el; while (e && e !== flow) { x += e.offsetLeft; y += e.offsetTop; e = e.offsetParent; } return { x, y, w: el.offsetWidth, h: el.offsetHeight }; };
    let h = '';
    EDGES.forEach(([ia, ib], i) => {
      const a = off(nodeEls[ia]), b = off(nodeEls[ib]);
      const x1 = a.x + a.w, y1 = Math.round(a.y + a.h / 2), x2 = b.x, y2 = Math.round(b.y + b.h / 2), xm = (x1 + x2) / 2;
      const d = Math.abs(y1 - y2) < 1 ? `M${x1},${y1} L${x2},${y2}` : `M${x1},${y1} C${xm},${y1} ${xm},${y2} ${x2},${y2}`;
      h += `<g class="he idle" data-e="${i}"><path class="base" d="${d}"/>${[0, 1, 2, 3, 4].map((k) => `<circle class="dot p${k}" r="${k === 0 ? 3.4 : 2.6 - k * .35}"><animateMotion dur="${k < 2 ? 2.2 : 1.5}s" begin="${(k * .16 + i * .3).toFixed(2)}s" repeatCount="indefinite" calcMode="spline" keyTimes="0;1" keySplines=".4 0 .3 1" path="${d}"/></circle>`).join('')}<path class="arrow" d="M${x2 - 9},${y2 - 5} L${x2 - 1},${y2} L${x2 - 9},${y2 + 5}z"/></g>`;
    });
    svg.innerHTML = h; applyEdges();
  };
  const applyEdges = () => {
    const st = lastStates; if (!st.length) return;
    svg.querySelectorAll('.he').forEach((g) => {
      const [ia, ib] = EDGES[+g.dataset.e]; const a = st[ia], b = st[ib]; let c = 'idle';
      if (b === 'running' && a === 'done') c = 'flow'; else if (b === 'error' || a === 'error') c = 'err'; else if (a === 'done' && b === 'done') c = 'done'; else if (a === 'done') c = 'ready';
      g.setAttribute('class', 'he ' + c);
    });
  };
  const update = (r) => {
    run = r; lastStates = states(r); const now = Date.now();
    const waiting = !!(r && r.status === 'waiting' && r.waitFor === 'audience' && !r.running);
    nodeEls.forEach((el, i) => {
      const s = lastStates[i], st = i > 0 ? r?.stages?.[i - 1] : null;
      el.className = `hn ${s} ${nodes[i].branch ? 'branch' : ''}` + (el.dataset.rv ? ' rv' : '') + (prev[i] && prev[i] !== 'done' && s === 'done' && i > 0 ? ' pop' : '') + (prev[i] && prev[i] !== 'error' && s === 'error' ? ' shake' : '') + (waiting && nodes[i].branch && s !== 'done' ? ' ask' : '');
      $('.hn-ico', el).innerHTML = s === 'running' ? '<span class="spin"></span>' : NS_ICON[s];
      let sline = '', x = '';
      if (i === 0) { sline = r ? 'Ready' : 'Waiting'; x = r ? esc(r.file || 'Three statements') : 'No data yet'; }
      else {
        const sec = st?.startedAt && s === 'running' ? ` · ${Math.floor((now - st.startedAt) / 1000)}s` : '';
        sline = (waiting && nodes[i].branch && s === 'pending') ? 'Click to create' : ST_TEXT[s] + sec;
        x = esc(st?.model || '—');
        if (s === 'done' || s === 'review') { x = `${esc(st.model)} · ${fmt(st.usage.input + st.usage.output + st.usage.cacheRead + st.usage.cacheCreate)} tok · ${dur(st.ms)}`; if (nodes[i].branch) x += ' · ' + ((r.reports?.[i === 6 ? 'owner' : 'investor']?.formats || []).join('+').toUpperCase()); }
        if (s === 'error') x = esc((st.error || '').slice(0, 50));
      }
      { const bad = i > 0 && window.SK && window.SK[i - 1] && !window.SK[i - 1].ok; el.classList.toggle('noskill', !!bad); if (bad && s !== 'running') { sline = '⚠ SKILL missing'; x = esc(window.SK[i - 1].reason); } }
      $('.hn-s', el).textContent = sline; $('.hn-x', el).innerHTML = x;
      const eb = $('.hn-err', el); eb.hidden = s !== 'error'; eb.onclick = (e) => { e.stopPropagation(); showError(r, i - 1); };
      el.onclick = () => {
        if (!r || i === 0) return;
        const refresh = () => window.__homeRefresh && window.__homeRefresh();
        if (s === 'error') showError(r, i - 1);
        else if (nodes[i].branch) {
          const aud = i === 6 ? 'owner' : 'investor';
          if (s === 'done') openReviewModal(r, aud, { refresh });
          else if (s !== 'running' && confirmedAll(r)) openAudienceModal(r, { pick: aud, refresh });
          else if (s !== 'running') toast('Review and confirm all five stages first.');
        } else if (s === 'done' || s === 'review') openStageReview(r, i - 1, { refresh });
      };
      if (el.className.includes(' pop') || el.className.includes(' shake')) setTimeout(() => el.classList.remove('pop', 'shake'), 1400);
      prev[i] = s;
    });
    { const sig = nodeEls.map((e) => e.offsetHeight + ':' + e.offsetWidth).join(','); if (sig !== lastSig) { lastSig = sig; scheduleEdges(); } else applyEdges(); }
    // thanh báo cáo: (1) báo cáo vừa tạo xong → xem trước & xuất  (2) chưa tạo đủ → chọn đối tượng
    const bar = $('#repbar'); const genA = (a) => !!r && r.stages?.[AUD_INFO[a].idx]?.status === 'done';
    const ready = ['owner', 'investor'].filter((a) => genA(a) && r.reports?.[a]?.status === 'ready'), both = genA('owner') && genA('investor');
    const refresh = () => window.__homeRefresh && window.__homeRefresh();
    const pendRev = r ? flowStages(r).map((q, k) => (q && q.status === 'done' && q.review !== 'confirmed' ? k : -1)).filter((k) => k >= 0) : [];
    if (pendRev.length) {
      const k0 = pendRev[0], nm = (k) => META.stages[k].en || META.stages[k].name;
      bar.innerHTML = `<div class="rep-banner ${bar.firstChild ? '' : 'rv'}"><div><b>${pendRev.length === 1 ? nm(k0) : pendRev.map(nm).join(' · ')} — ready for your review</b><div class="sub" style="margin:2px 0 0">Open each stage, check the result and press Confirm. The next stage starts only after you confirm.</div></div><button class="btn acc" id="pickrev">Review ${esc(nm(k0))} →</button></div>`;
      $('#pickrev').onclick = () => openStageReview(r, k0, { refresh });
      const key = 'fsa-sr-' + r.id + '-' + k0 + '-' + (r.stages[k0].endedAt || ''); let asked = false; try { asked = sessionStorage.getItem(key) === '1'; } catch {}
      if (!asked) { try { sessionStorage.setItem(key, '1'); } catch {} if (!document.querySelector('.modal-bg')) openStageReview(r, k0, { refresh }); }
    } else if (r && !r.running && ready.length) {
      const a = ready[0];
      bar.innerHTML = `<div class="rep-banner ${bar.firstChild ? '' : 'rv'}"><div><b>✓ ${AUD_INFO[a].name} report is ready — review it before exporting</b><div class="sub" style="margin:2px 0 0">Preview 2–4 pages (Navy &amp; Mint template) and export PDF / PowerPoint.</div></div><button class="btn acc" id="pickaud">Review &amp; export</button></div>`;
      $('#pickaud').onclick = () => openReviewModal(r, a, { refresh });
      const k = 'fsa-rv-' + r.id + a + (r.reports[a].endedAt || ''); let asked = false; try { asked = sessionStorage.getItem(k) === '1'; } catch {}
      if (!asked) { try { sessionStorage.setItem(k, '1'); } catch {} if (!document.querySelector('.modal-bg')) openReviewModal(r, a, { refresh }); }
    } else if (waiting && !both) {
      const done = ['owner', 'investor'].filter(genA), other = done.length ? (done[0] === 'owner' ? 'investor' : 'owner') : null;
      bar.innerHTML = `<div class="rep-banner ${bar.firstChild ? '' : 'rv'}"><div><b>${done.length ? `✓ ${AUD_INFO[done[0]].name} report is ready. Create the ${AUD_INFO[other].name} report next?` : 'Analysis confirmed — who is the report for?'}</b><div class="sub" style="margin:2px 0 0">Choose Business Owner or Investor — then preview and pick a format.</div></div><button class="btn acc" id="pickaud">${done.length ? 'Create next report' : 'Choose report audience'}</button></div>`;
      $('#pickaud').onclick = () => openAudienceModal(r, { refresh });
      let asked = false; const k = askedKey(r) + ':' + done.length; try { asked = sessionStorage.getItem(k) === '1'; } catch {}
      if (!asked) { try { sessionStorage.setItem(k, '1'); } catch {} if (!document.querySelector('.modal-bg')) openAudienceModal(r, { refresh }); }
    } else bar.innerHTML = '';
    const t = r?.totals; setMeter(t);
    $('#hb-title').textContent = r ? (r.file || 'Unnamed run') : 'No runs yet';
    $('#hb-sub').textContent = r ? [fmtDT(r.startedAt || r.createdAt), `${(r.stages || []).filter((x) => x.status === 'done').length}/${(r.stages || []).length || 7} stages done`].filter(Boolean).join(' · ') : 'Upload the three statements to begin.';
    $('#hb-pill').innerHTML = r ? (!r.running && r.waitFor === 'review' ? '<span class="pill warn">⏸ Awaiting your review</span>' : statusPillEn(r.running ? 'running' : r.status)) : '';
    const pct = t?.contextWindow ? Math.min(100, (t.maxContext / t.contextWindow) * 100) : 0;
    const setH = (el, html) => { if (el.__h !== html) { el.__h = html; el.innerHTML = html; } };
    const chip = (ico, label, val, tip) => `<span class="hi" title="${esc(tip)}"><i>${ico}</i><span><small>${label}</small><b>${val}</b></span></span>`;
    setH($('#hstats'),
      chip(HICO.tok, 'TOKENS', fmt(t?.total), `in ${fmt(t?.input)} · out ${fmt(t?.output)} · cache ${fmt((t?.cacheRead || 0) + (t?.cacheCreate || 0))}`) +
      chip(HICO.ctx, 'CONTEXT', pct.toFixed(1) + '%', `${fmt(t?.maxContext)} / ${fmt(t?.contextWindow)} token`) +
      chip(HICO.ok, 'STAGES', `${r ? r.stages.filter((s) => s.status === 'done').length : 0}/${ST.length}`, r?.stages?.some((s) => s.status === 'error') ? 'A stage failed' : 'No errors') +
      chip(HICO.cost, 'COST', '$' + (t?.cost || 0).toFixed(3), `${dur(t?.ms)} model time`));
    setH($('#htbl'), `<tr><th>Stage</th><th>Model</th><th>Status</th><th>Input</th><th>Output</th><th>Context</th><th>Time</th></tr>` +
      ST.map((sg, i) => { const s = r?.stages?.[i]; const u = s?.usage; const ctx = u ? u.input + u.output + u.cacheRead + u.cacheCreate : 0;
        return `<tr class="${s?.status === 'error' ? 'click' : ''}" data-err="${i}"><td><b>${i + 1}. ${esc(sg.en || sg.name)}</b>${i >= 5 ? ' <span class="pill mut">output</span>' : ''}</td><td>${esc(s?.model || '—')}</td><td>${s?.status === 'done' && i <= META.flowEnd && s.review !== 'confirmed' ? '<span class="pill warn">Review</span>' : statusPillEn(s?.status || 'pending')}</td><td>${u ? fmt(u.input + u.cacheRead + u.cacheCreate) : '—'}</td><td>${u ? fmt(u.output) : '—'}</td><td>${u ? ((ctx / s.contextWindow) * 100).toFixed(1) + '%' : '—'}</td><td>${s?.ms ? dur(s.ms) : '—'}</td></tr>`; }).join(''));
    view.querySelectorAll('#htbl tr[data-err].click').forEach((tr) => (tr.onclick = () => showError(r, +tr.dataset.err)));
  };
  revealHome(!!window.__prevView && window.__prevView !== 'home');
  window.__lpSlider && window.__lpSlider();
  const rs = $('#runsel'); if (rs) rs.onchange = () => (location.hash = '#home/' + rs.value);
  window.onresize = scheduleEdges;
  const fetchRun = async () => { const r = await jget('/api/runs/' + id); update(r); return r; };
  flow.addEventListener('animationend', (e) => { if (e.target.classList && e.target.classList.contains('hn')) scheduleEdges(); });   // vị trí thật chỉ ổn định khi hiệu ứng hiện ra xong
  drawEdges(); if (document.fonts && document.fonts.ready) document.fonts.ready.then(scheduleEdges);
  if (!id) { update(null); return; }
  let r = await fetchRun();
  const startPoll = () => { stopPoll(); poll = setInterval(async () => { try { const x = await fetchRun(); if (!x.running) stopPoll(); } catch { stopPoll(); } }, 1000); };
  window.__homeRefresh = async () => { const x = await fetchRun(); if (x.running) startPoll(); scheduleEdges(); return x; };
  if (r.running) startPoll();
}
