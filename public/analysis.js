/* Analysis: Thông tin công ty → Balance Sheet → Cash Flow → P&L → Chạy.
   Mỗi báo cáo: tải file → (chọn 1 bảng/sheet nếu file có nhiều) → đọc → cảnh báo thiếu/sai → SỬA TRỰC TIẾP trong lưới → kiểm tra lại. */
const KINDS = ['bs', 'cf', 'pnl'];
const KNAME = { bs: 'Balance Sheet', cf: 'Cash Flow', pnl: 'P&L' };
const KSUB = { bs: 'Bảng cân đối kế toán', cf: 'Lưu chuyển tiền tệ', pnl: 'Kết quả kinh doanh' };
const WSTEPS = [{ name: 'Thông tin công ty', sub: 'Tên, ngành, điều cần biết' }, ...KINDS.map((k) => ({ name: KNAME[k], sub: KSUB[k] })), { name: 'Chạy workflow', sub: 'Kiểm tra & chạy' }];
const BASIS = ['', 'Hợp nhất', 'Riêng lẻ'];
const freshA = () => {
  let models = null; try { models = JSON.parse(localStorage.getItem('fsa-models7') || 'null'); } catch {}
  return {
    runId: null, step: 0, ctxFile: null, saveT: null, hit: null,
    company: { name: '', ticker: '', industry: '', activity: '', founded: '', hq: '', employees: '', currency: 'VND', basis: '', fyEnd: '', auditor: '', listed: 'listed', shares: '', sharePrice: '', ownerGoals: '', investorGoals: '', notes: '' },
    fs: { bs: null, cf: null, pnl: null },   // { file, candidates, suggested, st, keys, issues, busy, err, dirty }
    totals: { errors: 0, warns: 0 },
    models: models && models.length === 7 ? models : Array(7).fill('sonnet'),
    gate: (() => { try { const g = JSON.parse(localStorage.getItem('fsa-gate') || 'null'); if (g && typeof g === 'object') return { enabled: !!g.enabled, model: g.model || 'sonnet' }; } catch {} return { enabled: false, model: 'sonnet' }; })(),
  };
};
let A = freshA();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const fsize = (n) => (n < 1024 ? n + ' B' : n < 1048576 ? (n / 1024).toFixed(1) + ' KB' : (n / 1048576).toFixed(1) + ' MB');
const REQ = '<span class="req" title="Bắt buộc">*</span>';
const num = (v) => (typeof v === 'number' ? v.toLocaleString('vi-VN', { maximumFractionDigits: 4 }) : v && typeof v === 'object' ? v.raw : '');
async function ensureRun() { if (!A.runId) A.runId = (await (await api('/api/runs', { method: 'POST' })).json()).runId; return A.runId; }

// ---------- trạng thái từng bước ----------
const kStat = (k) => { const f = A.fs[k]; if (!f || !f.st) return 'todo'; const e = f.issues.filter((i) => i.sev === 'error').length; return e ? 'bad' : f.issues.some((i) => i.sev === 'warn') ? 'warn' : 'ok'; };
const stepState = (i) => (i === 0 ? (A.company.industry.trim() ? 'ok' : 'todo') : i <= 3 ? kStat(KINDS[i - 1]) : (stepState(0) === 'ok' && KINDS.every((k) => kStat(k) !== 'todo') ? 'ok' : 'todo'));
const missing = () => { const m = []; if (!A.company.industry.trim()) m.push('Nhập ngành nghề của công ty (bước 1)'); KINDS.forEach((k, i) => { if (!A.fs[k] || !A.fs[k].st) m.push(`Nạp ${KNAME[k]} (bước ${i + 2})`); else if (A.fs[k].picking) m.push(`Chọn bảng cho ${KNAME[k]}`); }); return m; };

// ---------- khung wizard ----------
function vAnalysis() {
  $('#title').textContent = 'Phân tích mới'; setMeter(null);
  view.innerHTML = `<div id="panel"></div>`;
  drawSteps(); drawPanel();
}
function drawSteps() {
  const host = document.getElementById('side-steps'); if (!host) return;
  host.innerHTML = WSTEPS.map((s, i) => `<button type="button" class="sp-step ${i === A.step ? 'on' : ''} ${stepState(i)}" data-i="${i}"><span class="n">${stepState(i) === 'ok' ? '✓' : stepState(i) === 'bad' ? '!' : i + 1}</span><span class="lbl"><b>${esc(s.name)}</b><small>${esc(s.sub)}</small></span></button>`).join('');
  host.querySelectorAll('.sp-step').forEach((b) => (b.onclick = () => { A.step = +b.dataset.i; drawSteps(); drawPanel(); window.scrollTo({ top: 0, behavior: 'smooth' }); }));
}
function nav(next) { return `<div class="fs-tools" style="justify-content:space-between;margin-top:16px"><button class="btn ghost" data-go="${A.step - 1}" ${A.step === 0 ? 'disabled' : ''}>← Quay lại</button>${next || ''}</div>`; }
function bindNav() { view.querySelectorAll('[data-go]').forEach((b) => (b.onclick = () => { A.step = +b.dataset.go; drawSteps(); drawPanel(); window.scrollTo({ top: 0, behavior: 'smooth' }); })); }
function drawPanel() {
  const host = $('#panel'); if (!host) return;
  if (A.step === 0) drawCompany(host); else if (A.step <= 3) drawStatement(host, KINDS[A.step - 1]); else drawRun(host);
}

// ---------- 1. Thông tin công ty ----------
function drawCompany(host) {
  const c = A.company;
  const f = (k, label, o = {}) => `<div class="fld ${o.full ? 'full' : ''}"><label>${label}${o.req ? ' ' + REQ : ''}</label>${o.area ? `<textarea data-c="${k}" placeholder="${esc(o.ph || '')}">${esc(c[k])}</textarea>` : o.sel ? `<select data-c="${k}">${o.sel.map(([v, t]) => `<option value="${v}" ${c[k] === v ? 'selected' : ''}>${t}</option>`).join('')}</select>` : `<input data-c="${k}" value="${esc(c[k])}" placeholder="${esc(o.ph || '')}" ${o.type ? `type="${o.type}"` : ''}>`}</div>`;
  const sec = (ico, title, sub, body) => `<section class="fsec"><div class="fsec-h"><span class="fsec-i">${sico(ico, 18)}</span><div><b>${title}</b><small>${sub}</small></div></div><div class="fs-form">${body}</div></section>`;
  host.innerHTML = `<div class="pg-head"><span class="pg-step">Bước 1/5</span><h2>Thông tin công ty</h2><p>Chỉ cần cho biết ngành nghề của công ty. Mục nào để trống, báo cáo sẽ ghi rõ <b>[Thiếu thông tin]</b> chứ không tự bịa.</p></div>
    ${sec('home', 'Ngành nghề', 'Công ty hoạt động trong lĩnh vực nào', f('industry', 'Ngành nghề / lĩnh vực', { req: 1, full: 1, ph: 'VD: Năng lượng, bán lẻ, bất động sản, sản xuất…' }) + f('activity', 'Mô tả hoạt động kinh doanh', { area: 1, full: 1, ph: 'Công ty làm gì, bán cho ai, kiếm tiền bằng cách nào…' }) + f('listed', 'Tình trạng niêm yết', { sel: [['listed', 'Đã niêm yết'], ['unlisted', 'Chưa niêm yết']] }) + f('employees', 'Số nhân sự (không bắt buộc)'))}
    ${sec('history', 'Cách lập báo cáo', 'Không bắt buộc', f('basis', 'Loại báo cáo', { sel: BASIS.map((b) => [b, b || '— chưa rõ —']) }) + f('fyEnd', 'Kết thúc năm tài chính', { ph: 'VD: 31/12' }) + f('founded', 'Năm thành lập'))}
    ${sec('run', 'Dữ liệu thị trường', 'Không bắt buộc — để tính P/E và P/B', f('shares', 'Số cổ phiếu lưu hành', { ph: 'Số cổ phiếu', type: 'text' }) + f('sharePrice', 'Giá cổ phiếu hiện tại', { ph: 'Để trống nếu bỏ qua phần định giá', type: 'text' }))}
    ${sec('analysis', 'Mỗi người đọc muốn biết điều gì', 'Quyết định nội dung của 2 báo cáo cuối', f('ownerGoals', 'Chủ doanh nghiệp', { area: 1, full: 1, ph: 'VD: Năm sau có đủ tiền trả nợ không? Chi phí nào đang ăn lợi nhuận?' }) + f('investorGoals', 'Nhà đầu tư', { area: 1, full: 1, ph: 'VD: ROE có bền vững không? Lợi nhuận có thành tiền không?' }) + f('notes', 'Ghi chú thêm', { area: 1, full: 1 }))}
    <section class="fsec"><div class="fsec-h"><span class="fsec-i">${sico('run', 18)}</span><div><b>File mô tả công ty</b><small>Không bắt buộc · .docx .pdf .md .txt</small></div></div><div id="ctxdz"></div></section>
    ${nav(`<button class="btn acc" data-go="1">Tiếp: Balance Sheet →</button>`)}`;
  host.querySelectorAll('[data-c]').forEach((el) => { el.oninput = el.onchange = () => { A.company[el.dataset.c] = el.value; saveCompanySoon(); if (el.dataset.c === 'industry') drawSteps(); }; });
  ctxDrop($('#ctxdz')); bindNav();
}
function saveCompanySoon() { clearTimeout(A.saveT); A.saveT = setTimeout(async () => { if (!A.runId && !A.company.industry.trim()) return; try { await jsend(`/api/runs/${await ensureRun()}/company`, 'PUT', { company: { ...A.company, contextFileName: A.ctxFile ? A.ctxFile.name : '' } }); } catch {} }, 700); }
function ctxDrop(host) {
  const draw = () => {
    if (A.ctxFile) { host.innerHTML = `<div class="fcard"><div class="fc-ico"><span class="ext">${esc((A.ctxFile.name.split('.').pop() || '').toUpperCase())}</span></div><div class="fc-main"><b>${esc(A.ctxFile.name)}</b><span>${fsize(A.ctxFile.size)} · ${fmt(A.ctxFile.chars)} chars · ~${fmt(A.ctxFile.tokens)} token${A.ctxFile.truncated ? ' · truncated' : ''}</span><div class="fc-prev">${esc(A.ctxFile.preview || '')}</div></div><button class="icon-btn sm" data-rm aria-label="Gỡ file">✕</button></div>`; host.querySelector('[data-rm]').onclick = async () => { try { await fetch(`/api/runs/${A.runId}/files/context`, { method: 'DELETE' }); } catch {} A.ctxFile = null; saveCompanySoon(); draw(); }; return; }
    host.innerHTML = `<div class="drop" tabindex="0" role="button"><b>Thả file mô tả công ty vào đây</b><span>hoặc bấm để chọn</span></div><input type="file" hidden accept=".docx,.pdf,.md,.txt">`;
    const d = host.querySelector('.drop'), inp = host.querySelector('input');
    const go = async (f) => { const fd = new FormData(); fd.append('file', f, f.name); host.innerHTML = `<div class="fcard busy"><div class="fc-ico"><span class="spin"></span></div><div class="fc-main"><b>${esc(f.name)}</b><span>Đang đọc file…</span></div></div>`; try { const r = await fetch(`/api/runs/${await ensureRun()}/files/context`, { method: 'POST', body: fd }); const j = await r.json(); if (!r.ok) throw new Error(j.error); A.ctxFile = j; saveCompanySoon(); } catch (e) { toast('Lỗi: ' + e.message); } draw(); };
    d.onclick = () => inp.click(); inp.onchange = () => inp.files[0] && go(inp.files[0]);
    d.ondragover = (e) => { e.preventDefault(); d.classList.add('over'); }; d.ondragleave = () => d.classList.remove('over'); d.ondrop = (e) => { e.preventDefault(); d.classList.remove('over'); e.dataTransfer.files[0] && go(e.dataTransfer.files[0]); };
  };
  draw();
}

// ---------- 2–4. Một báo cáo ----------
function drawStatement(host, kind) {
  const F = A.fs[kind]; const i = KINDS.indexOf(kind) + 2;
  const head = `<div class="pg-head"><span class="pg-step">Bước ${i}/5</span><h2>${KNAME[kind]}</h2><p>${KSUB[kind]} — tải file, kiểm tra và sửa dữ liệu ngay tại đây.</p></div><div class="card fcard-wrap">`;
  const next = A.step < 4 ? `<button class="btn acc" data-go="${A.step + 1}" ${F && F.st && !F.picking ? '' : 'disabled'}>Tiếp: ${WSTEPS[A.step + 1].name} →</button>` : '';
  if (!F || (!F.st && !F.picking)) {
    host.innerHTML = head + `<p class="sub">Tải file Excel (.xlsx, .xls) hoặc .csv chứa ${KNAME[kind]}. Nếu file có nhiều sheet hoặc nhiều bảng, bạn sẽ được hỏi dùng <b>đúng 1</b> bảng.</p><div id="dz"></div>${F && F.err ? `<div class="err-box" style="margin-top:10px">${esc(F.err)}</div>` : ''}${nav(next)}</div>`;
    stmtDrop($('#dz'), kind); bindNav(); return;
  }
  if (F.picking) { host.innerHTML = head + `<p class="sub">File <b>${esc(F.file)}</b> có ${F.candidates.length} bảng — hãy chọn 1 bảng.</p>${nav('')}</div>`; bindNav(); openPicker(kind); return; }
  host.innerHTML = head + `<div id="body"></div>${nav(next)}</div>`; bindNav(); drawGrid(kind);
}
function stmtDrop(host, kind) {
  host.innerHTML = `<div class="drop" tabindex="0" role="button"><b>Thả file ${KNAME[kind]} vào đây</b><span>.xlsx · .xls · .csv — hoặc bấm để chọn</span></div><input type="file" hidden accept=".xlsx,.xls,.xlsm,.csv,.tsv">`;
  const d = host.querySelector('.drop'), inp = host.querySelector('input');
  const go = async (f) => {
    const ext = f.name.split('.').pop().toLowerCase();
    if (!['xlsx', 'xls', 'xlsm', 'csv', 'tsv'].includes(ext)) { toast(`"${f.name}" không hợp lệ — chỉ nhận Excel hoặc .csv`); return; }
    host.innerHTML = `<div class="fcard busy"><div class="fc-ico"><span class="spin"></span></div><div class="fc-main"><b>${esc(f.name)}</b><span>Đang tải & dò các bảng trong file…</span><div class="bar"><i></i></div></div></div>`;
    try {
      const fd = new FormData(); fd.append('file', f, f.name);
      const r = await fetch(`/api/runs/${await ensureRun()}/fs/${kind}/file`, { method: 'POST', body: fd }); const j = await r.json(); if (!r.ok) throw new Error(j.error || r.statusText);
      A.fs[kind] = { file: j.name, candidates: j.candidates, suggested: j.suggested, st: null, keys: null, issues: [], picking: j.needPick, err: '' };
      if (j.parsed) applyParsed(kind, j.parsed);
    } catch (e) { A.fs[kind] = { err: e.message }; toast('Lỗi: ' + e.message); }
    drawSteps(); drawPanel();
  };
  d.onclick = () => inp.click(); inp.onchange = () => inp.files[0] && go(inp.files[0]);
  d.ondragover = (e) => { e.preventDefault(); d.classList.add('over'); }; d.ondragleave = () => d.classList.remove('over'); d.ondrop = (e) => { e.preventDefault(); d.classList.remove('over'); e.dataTransfer.files[0] && go(e.dataTransfer.files[0]); };
}
function applyParsed(kind, p) { const F = A.fs[kind]; F.st = p.statement; F.keys = p.keys; F.issues = p.issues || []; F.picking = false; A.totals = { errors: p.errors, warns: p.warns }; }

// Hộp chọn bảng/sheet — chỉ được chọn 1
function openPicker(kind) {
  closeModal(); const F = A.fs[kind]; let sel = F.st ? F.st.candidateId : F.suggested;
  F.candidates = F.candidates.slice().sort((x, y) => (y.id === F.suggested) - (x.id === F.suggested) || (x.hidden - y.hidden) || (x.calculated - y.calculated));
  const bg = document.createElement('div'); bg.className = 'modal-bg';
  const tag = (c) => [c.id === F.suggested ? '<span class="tag rec">Đề xuất</span>' : '', c.hidden ? '<span class="tag">Sheet ẩn</span>' : '', c.calculated ? '<span class="tag calc" title="Các ô là công thức tính sẵn, không phải số liệu gốc">Bảng tính sẵn</span>' : '', c.guess ? `<span class="tag">trông giống ${esc(KNAME[c.guess])}</span>` : ''].join('');
  const body = () => `<div class="pick-list">${F.candidates.map((c) => `<button type="button" class="pick ${c.id === sel ? 'on' : ''}" data-id="${esc(c.id)}" role="radio" aria-checked="${c.id === sel}"><div class="t"><b>${esc(c.sheet)}</b><span class="tag">${c.kind === 'table' ? 'Excel Table ' + esc(c.title) : c.kind === 'block' ? esc(c.title) : 'cả sheet'}</span><span class="tag">${esc(c.ref)} · ${c.rows} dòng × ${c.cols} cột</span>${tag(c)}</div><table>${c.preview.map((r) => `<tr>${r.map((v) => `<td>${esc(v)}</td>`).join('')}</tr>`).join('')}</table></button>`).join('')}</div>`;
  bg.innerHTML = `<div class="modal" role="dialog" aria-modal="true" style="max-width:900px"><div class="modal-h"><div><span class="pill">${esc(KNAME[kind])}</span><h3>Chọn 1 bảng trong file “${esc(F.file)}”</h3></div><button class="icon-btn" data-x aria-label="Đóng">✕</button></div><div class="modal-b"><p class="sub" style="margin:0 0 10px">File có ${F.candidates.length} bảng/sheet. Mỗi ô chỉ dùng <b>1 bảng</b> — chọn bảng chứa <b>${esc(KNAME[kind])}</b> (số liệu gốc, các kỳ nằm ngang).</p><div id="pk">${body()}</div></div><div class="modal-f"><button class="btn ghost sm" data-x>Hủy</button><button class="btn acc sm" data-ok>Dùng bảng này</button></div></div>`;
  document.body.appendChild(bg);
  const bind = () => bg.querySelectorAll('.pick').forEach((b) => (b.onclick = () => { sel = b.dataset.id; $('#pk', bg).innerHTML = body(); bind(); }));
  bind();
  const close = () => { closeModal(); if (!F.st) { A.fs[kind] = null; drawSteps(); drawPanel(); } else { F.picking = false; drawPanel(); } };
  bg.onclick = (e) => { if (e.target === bg) close(); }; bg.querySelectorAll('[data-x]').forEach((b) => (b.onclick = close));
  bg.querySelector('[data-ok]').onclick = async () => {
    const btn = bg.querySelector('[data-ok]'); btn.disabled = true; btn.textContent = 'Đang đọc…';
    try { const p = await jsend(`/api/runs/${A.runId}/fs/${kind}/select`, 'POST', { candidateId: sel }); applyParsed(kind, p); closeModal(); drawSteps(); drawPanel(); await refreshAllIssues(); }
    catch (e) { btn.disabled = false; btn.textContent = 'Dùng bảng này'; toast('Lỗi: ' + e.message); }
  };
}
// Sau khi 1 báo cáo đổi: đối chiếu chéo làm thay đổi cảnh báo của các báo cáo kia
async function refreshAllIssues() {
  try { const all = await jget(`/api/runs/${A.runId}/fs`); A.totals = { errors: all.errors, warns: all.warns }; for (const k of KINDS) if (A.fs[k] && A.fs[k].st) { A.fs[k].issues = all.kinds[k].issues; A.fs[k].keys = all.kinds[k].keys; } drawSteps(); if (A.step >= 1 && A.step <= 3) paintIssues(KINDS[A.step - 1]); } catch {}
}

// ----- lưới dữ liệu có thể sửa -----
function drawGrid(kind) {
  const F = A.fs[kind], st = F.st, host = $('#body'); if (!host) return;
  const cand = F.candidates.length > 1;
  host.innerHTML = `<div class="fcard"><div class="fc-ico"><span class="ext">XLS</span></div><div class="fc-main"><b>${esc(F.file)}</b><span>Sheet “${esc(st.sheet)}” · vùng ${esc(st.ref)} · ${st.rows.length} dòng × ${st.periods.length} kỳ${st.edited ? ' · <b style="color:var(--acct)">edited</b>' : ''}${st.source ? ' · nguồn: ' + esc(st.source) : ''}</span></div>${cand ? '<button class="btn ghost sm" data-pickagain>Đổi bảng</button>' : ''}<button class="icon-btn sm" data-rm title="Gỡ file" aria-label="Gỡ file">✕</button></div>
    ${(st.notes || []).length ? `<div class="sub" style="margin:8px 0 0">ℹ ${esc(st.notes.join(' '))}</div>` : ''}
    <div id="sum" class="fs-sum"></div><div id="issues" class="issues"></div>
    <div class="fs-tools"><label class="fs-unit"><span>Đơn vị</span><input id="unit" value="${esc(st.unit)}" placeholder="triệu VNĐ"></label><button class="btn ghost sm" id="addrow">＋ Thêm dòng</button><button class="btn ghost sm" id="save">Kiểm tra lại</button><span class="sub" id="saved" style="margin:0"></span></div>
    <div class="grid-wrap"><table class="fsg" id="grid"></table></div>
    <p class="sub" style="margin:8px 0 0">Bấm vào ô để sửa (số hoặc để trống). Bấm một cảnh báo để nhảy tới ô liên quan. Thay đổi tự lưu và kiểm tra lại ngay.</p>`;
  const bt = host.querySelector('[data-pickagain]'); if (bt) bt.onclick = () => { F.picking = true; drawPanel(); };
  host.querySelector('[data-rm]').onclick = async () => { try { await fetch(`/api/runs/${A.runId}/fs/${kind}`, { method: 'DELETE' }); } catch {} A.fs[kind] = null; drawSteps(); drawPanel(); refreshAllIssues(); };
  buildGrid(kind); paintIssues(kind);
  $('#unit').onchange = () => { st.unit = $('#unit').value; saveSoon(kind, 0); };
  $('#addrow').onclick = () => { st.rows.push({ label: '(chưa đặt tên)', values: st.periods.map(() => null), heading: false, level: 1 }); buildGrid(kind); saveSoon(kind, 0); const t = $('#grid tr:last-child .lab input'); t && (t.focus(), t.select()); };
  $('#save').onclick = () => saveSoon(kind, 0);
}
function buildGrid(kind) {
  const st = A.fs[kind].st, g = $('#grid'); if (!g) return;
  g.innerHTML = `<thead><tr><th class="lab">Chỉ tiêu</th>${st.periods.map((p, c) => `<th><input class="ph" data-pc="${c}" value="${esc(p.label)}" style="width:64px;text-align:right;border:0;background:transparent;font:inherit;font-weight:700;color:inherit"><button class="del" data-dc="${c}" title="Xóa kỳ này">×</button></th>`).join('')}</tr></thead><tbody>${st.rows.map((r, i) => `<tr class="${r.heading ? 'h' : ''}" data-r="${i}"><td class="lab"><input data-lab="${i}" value="${esc(r.label)}" title="${esc(r.label)}"></td>${st.periods.map((p, c) => `<td class="c" data-cell="${i}:${c}"><input data-r="${i}" data-c="${c}" value="${esc(num(r.values[c]))}" inputmode="decimal"></td>`).join('')}<td style="border:0;background:transparent"><button class="del" data-dr="${i}" title="Xóa dòng">×</button></td></tr>`).join('')}</tbody>`;
  g.querySelectorAll('input[data-c]').forEach((el) => {
    const r = +el.dataset.r, c = +el.dataset.c;
    el.onfocus = () => { const v = st.rows[r].values[c]; el.value = typeof v === 'number' ? String(v).replace('.', ',') : v && v.raw != null ? v.raw : ''; el.select(); };
    el.onchange = () => { const t = el.value.trim(); st.rows[r].values[c] = t === '' ? null : parseCell(t); st.rows[r].heading = !st.rows[r].values.some((v) => v != null); el.value = num(st.rows[r].values[c]); saveSoon(kind, 500); };
    el.onblur = () => { el.value = num(st.rows[r].values[c]); };
    el.onkeydown = (e) => { if (e.key === 'Enter' || e.key === 'ArrowDown') { const n = g.querySelector(`input[data-r="${r + 1}"][data-c="${c}"]`); if (n) { e.preventDefault(); n.focus(); } } else if (e.key === 'ArrowUp') { const n = g.querySelector(`input[data-r="${r - 1}"][data-c="${c}"]`); if (n) { e.preventDefault(); n.focus(); } } };
  });
  g.querySelectorAll('input[data-lab]').forEach((el) => (el.onchange = () => { st.rows[+el.dataset.lab].label = el.value; saveSoon(kind, 300); }));
  g.querySelectorAll('input[data-pc]').forEach((el) => (el.onchange = () => { st.periods[+el.dataset.pc].label = el.value; const y = parseInt(el.value, 10); st.periods[+el.dataset.pc].year = y >= 1990 && y <= 2100 ? y : undefined; saveSoon(kind, 300); }));
  g.querySelectorAll('[data-dr]').forEach((b) => (b.onclick = () => { if (!confirm(`Xóa dòng “${st.rows[+b.dataset.dr].label}”?`)) return; st.rows.splice(+b.dataset.dr, 1); buildGrid(kind); saveSoon(kind, 0); }));
  g.querySelectorAll('[data-dc]').forEach((b) => (b.onclick = () => { const c = +b.dataset.dc; if (!confirm(`Xóa cả cột kỳ ${st.periods[c].label}?`)) return; st.periods.splice(c, 1); st.rows.forEach((r) => r.values.splice(c, 1)); buildGrid(kind); saveSoon(kind, 0); }));
}
function parseCell(t) {
  let s = t.replace(/[\s %]/g, ''), neg = false; if (/^\(.*\)$/.test(s)) { neg = true; s = s.slice(1, -1); }
  if (/^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(s)) s = s.replace(/\./g, '').replace(',', '.'); else if (/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) s = s.replace(/,/g, ''); else if (/^-?\d+,\d+$/.test(s)) s = s.replace(',', '.');
  const n = Number(s); return /^[-+]?\d+(\.\d+)?(e[-+]?\d+)?$/i.test(s) && Number.isFinite(n) ? (neg ? -n : n) : { raw: t };
}
function saveSoon(kind, ms) {
  const F = A.fs[kind]; clearTimeout(F.t); const label = $('#saved'); if (label) label.textContent = 'Đang lưu…';
  F.t = setTimeout(async () => {
    try {
      const p = await jsend(`/api/runs/${A.runId}/fs/${kind}`, 'PUT', { statement: { periods: F.st.periods, rows: F.st.rows, unit: F.st.unit } });
      F.st.edited = true; F.issues = p.issues; F.keys = p.keys; A.totals = { errors: p.errors, warns: p.warns };
      const l = $('#saved'); if (l) l.textContent = '✓ Đã lưu ' + new Date().toLocaleTimeString('vi-VN');
      paintIssues(kind); drawSteps(); refreshAllIssues();
    } catch (e) { const l = $('#saved'); if (l) l.textContent = ''; toast('Lỗi lưu: ' + e.message); }
  }, ms);
}
function paintIssues(kind) {
  const F = A.fs[kind]; if (!F || !F.st) return; const sum = $('#sum'), box = $('#issues'), g = $('#grid'); if (!sum || !box) return;
  const e = F.issues.filter((i) => i.sev === 'error').length, w = F.issues.filter((i) => i.sev === 'warn').length, n = F.issues.filter((i) => i.sev === 'info').length;
  sum.innerHTML = F.issues.length ? `<span class="chip ${e ? 'e' : 'o'}">${e} lỗi</span><span class="chip ${w ? 'w' : 'o'}">${w} cảnh báo</span>${n ? `<span class="chip i">${n} lưu ý</span>` : ''}` : '<span class="chip o">✓ Dữ liệu khớp mọi phép kiểm tra</span>';
  const ic = { error: '❌', warn: '⚠️', info: 'ℹ️' };
  box.innerHTML = F.issues.map((i, k) => `<button type="button" class="issue ${i.sev}" data-k="${k}"><span class="ico">${ic[i.sev]}</span><span>${esc(i.msg)}${i.hint ? `<small>${esc(i.hint)}</small>` : ''}</span></button>`).join('');
  box.querySelectorAll('.issue').forEach((b) => (b.onclick = () => { const it = F.issues[+b.dataset.k]; const c = (it.cells || [])[0]; if (!c) return; const td = g.querySelector(`[data-cell="${c.row}:${c.col}"]`); if (!td) return; td.scrollIntoView({ block: 'center', inline: 'center', behavior: 'smooth' }); td.classList.remove('hit'); void td.offsetWidth; td.classList.add('hit'); const inp = td.querySelector('input'); setTimeout(() => inp && inp.focus(), 350); }));
  g.querySelectorAll('td.c').forEach((td) => td.classList.remove('err', 'warn', 'info'));
  const rank = { error: 3, warn: 2, info: 1 }, best = {};
  F.issues.forEach((i) => (i.cells || []).forEach((c) => { const k = `${c.row}:${c.col}`; if (!best[k] || rank[i.sev] > rank[best[k]]) best[k] = i.sev; }));
  for (const [k, s] of Object.entries(best)) { const td = g.querySelector(`[data-cell="${k}"]`); if (td) td.classList.add(s === 'error' ? 'err' : s); }
}

// ---------- 5. Chạy ----------
function drawRun(host) {
  const miss = missing();
  const st = A.step; const row = (k) => { const F = A.fs[k]; const e = F && F.issues ? F.issues.filter((i) => i.sev === 'error').length : 0, w = F && F.issues ? F.issues.filter((i) => i.sev === 'warn').length : 0; return `<tr><td><b>${KNAME[k]}</b></td><td>${F && F.st ? esc(F.file) + ' · ' + esc(F.st.sheet) : '<span style="color:var(--err)">chưa nạp</span>'}</td><td>${F && F.st ? F.st.periods.length + ' kỳ · ' + F.st.rows.length + ' rows' : '—'}</td><td>${F && F.st ? `<span class="chip ${e ? 'e' : 'o'}">${e} lỗi</span> <span class="chip ${w ? 'w' : 'o'}">${w} cảnh báo</span>` : '—'}</td></tr>`; };
  const labels = ['Balance Sheet', 'P&L', 'Cash Flow', 'Thông tin công ty', 'Phân tích tổng hợp', 'Báo cáo Chủ doanh nghiệp', 'Báo cáo Nhà đầu tư'];
  host.innerHTML = `<div class="pg-head"><span class="pg-step">Bước 5/5</span><h2>Kiểm tra &amp; chạy</h2><p>Xem lại 3 báo cáo, chọn model rồi bắt đầu chạy workflow.</p></div><div class="card"><p class="sub">Luồng: <b>Input → 3 nhánh đọc (Balance Sheet · P&amp;L · Cash Flow) → Thông tin công ty → Phân tích tổng hợp → tách 2 báo cáo</b>. Mỗi chặng chạy xong sẽ dừng ở <b>màn hình Review</b>: bạn xem kết quả và bấm <b>Chốt</b> thì chặng kế tiếp mới chạy. Sau khi chốt phần phân tích tổng hợp (3 bảng nhóm chỉ số tốt/xấu), bạn chọn tạo báo cáo cho <b>Chủ doanh nghiệp</b> hoặc <b>Nhà đầu tư</b>.</p>
    <div class="sec"><b>Ngành nghề:</b> ${esc(A.company.industry || '— chưa nhập —')}</div>
    <div style="overflow:auto;margin-top:10px"><table class="tbl"><tr><th>Báo cáo</th><th>File / bảng</th><th>Quy mô</th><th>Kiểm tra</th></tr>${KINDS.map(row).join('')}</table></div>
    ${A.totals.errors ? `<div class="err-box" style="margin-top:10px">⚠ Còn <b>${A.totals.errors}</b> lỗi dữ liệu. Bạn vẫn chạy được, nhưng chỉ số liên quan sẽ bị gắn nhãn [Dữ liệu chưa chắc chắn]. Nên quay lại bước tương ứng và sửa trực tiếp trong lưới.</div>` : ''}
    ${miss.length ? `<div class="err-box" style="margin-top:10px"><b>Còn thiếu:</b><ul style="margin:6px 0 0">${miss.map((m) => `<li>${esc(m)}</li>`).join('')}</ul></div>` : ''}
    <div class="sec" style="margin-top:14px"><div class="sec-h"><b>Model cho từng chặng</b></div><div class="fs-form" style="grid-template-columns:repeat(3,minmax(0,1fr))">${labels.map((l, i) => `<div><label>${i + 1}. ${l}</label><select data-m="${i}">${modelOptions(A.models[i])}</select></div>`).join('')}</div></div>
    <div class="sec" style="margin-top:14px"><label style="display:flex;gap:10px;align-items:center;cursor:pointer"><input type="checkbox" id="gate" ${A.gate.enabled ? 'checked' : ''}> <b>Bật cổng kiểm chứng (Evaluator độc lập)</b> <small style="color:var(--mut)">— chấm từng chặng theo tiêu chí nghiệm thu, trượt thì tự chạy lại tối đa 2 lần (tốn thêm token)</small></label></div>
    ${nav(`<button class="btn acc" id="go" ${miss.length ? 'disabled' : ''}>▶ Chạy workflow</button>`)}</div>`;
  bindNav();
  host.querySelectorAll('[data-m]').forEach((s) => (s.onchange = () => { A.models[+s.dataset.m] = s.value; try { localStorage.setItem('fsa-models7', JSON.stringify(A.models)); } catch {} }));
  $('#gate').onchange = () => { A.gate.enabled = $('#gate').checked; try { localStorage.setItem('fsa-gate', JSON.stringify(A.gate)); } catch {} };
  $('#go').onclick = async () => {
    if (A.totals.errors && !confirm(`Còn ${A.totals.errors} lỗi dữ liệu chưa sửa.\n\nOK = vẫn chạy · Hủy = quay lại sửa`)) return;
    const b = $('#go'); b.disabled = true; b.textContent = 'Đang khởi động…';
    try { await jsend(`/api/runs/${A.runId}/start`, 'POST', { company: A.company, models: A.models, gate: A.gate }); const id = A.runId; A = freshA(); window.refreshActivity && window.refreshActivity(); location.hash = '#home/' + id; }
    catch (e) { b.disabled = false; b.textContent = '▶ Chạy workflow'; toast(e.message); }
  };
}
