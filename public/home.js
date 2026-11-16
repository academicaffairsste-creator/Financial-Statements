/* Trang chủ: Workflow các chặng (node graph + hiệu ứng truyền dữ liệu) */
const NS_ICON = { pending: '○', running: '', done: '✓', error: '!' };
const ST_TEXT = { pending: 'Đang chờ', running: 'Đang xử lý…', done: 'Hoàn thành', error: 'Lỗi' };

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
    try { await jsend(`/api/runs/${r.id}/stages/${i}/rerun`, 'POST', { model: bg.querySelector('[data-model]').value, only: false }); close(); location.hash = '#home/' + r.id; vHome(r.id); }
    catch (e) { toast(e.message); }
  };
  bg.querySelector('.modal').focus?.();
}

const fmtDT = (t) => { const d = new Date(t); if (isNaN(d)) return ''; const p = (n) => String(n).padStart(2, '0'); return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`; };

// Các nút trong sơ đồ: 0 đầu vào · 1–4 = Company, BS, CF, P&L · 5–6 = 2 nhánh báo cáo (Chủ doanh nghiệp / Nhà đầu tư)
const AUD_INFO = { owner: { idx: 4, name: 'Chủ doanh nghiệp', desc: 'Thanh khoản, dòng tiền, vốn lưu động, hành động điều hành.' }, investor: { idx: 5, name: 'Nhà đầu tư', desc: 'Sinh lời trên vốn (DuPont), chất lượng lợi nhuận, cấu trúc vốn, rủi ro.' } };
const askedKey = (r) => 'fsa-asked-' + r.id;

function openAudienceModal(r, opt = {}) {
  closeModal();
  const reps = r.reports || {}; const doneA = (a) => r.stages[AUD_INFO[a].idx] && r.stages[AUD_INFO[a].idx].status === 'done';
  let sel = opt.pick || (doneA('owner') && !doneA('investor') ? 'investor' : 'owner');
  const fm = { pdf: true, pptx: true };
  const bg = document.createElement('div'); bg.className = 'modal-bg';
  const left = ['owner', 'investor'].filter((a) => !doneA(a));
  const title = left.length === 2 ? 'Bạn muốn tạo báo cáo cho ai?' : left.length === 1 ? `Tạo tiếp báo cáo cho ${AUD_INFO[left[0]].name}?` : 'Tạo lại báo cáo';
  const sub = left.length === 2 ? 'Đã đọc xong Balance Sheet, Cash Flow và P&L. Chọn đối tượng và định dạng — xong bạn có thể tạo tiếp báo cáo còn lại.' : left.length === 1 ? 'Báo cáo đầu tiên đã xong. Bạn có thể tạo ngay báo cáo cho đối tượng còn lại từ cùng bộ phân tích.' : 'Cả hai báo cáo đã có. Chọn một đối tượng để tạo lại.';
  const body = () => `<p class="sub" style="margin:0 0 12px">${sub}</p><div class="aud-grid">${['owner', 'investor'].map((a) => `<button type="button" class="aud ${sel === a ? 'on' : ''} ${doneA(a) ? 'done' : ''}" data-a="${a}"><b>${AUD_INFO[a].name}</b><span>${AUD_INFO[a].desc}</span><div class="st">${doneA(a) ? '<span class="pill ok">✓ Đã tạo</span>' : (reps[a] && reps[a].status === 'error') ? '<span class="pill err">Lỗi lần trước</span>' : '<span class="pill mut">Chưa tạo</span>'}</div></button>`).join('')}</div>
    <div class="fmt-row"><b style="align-self:center">Định dạng:</b><label><input type="checkbox" data-f="pdf" ${fm.pdf ? 'checked' : ''}> PDF</label><label><input type="checkbox" data-f="pptx" ${fm.pptx ? 'checked' : ''}> PowerPoint (.pptx)</label></div>`;
  bg.innerHTML = `<div class="modal" role="dialog" aria-modal="true" style="max-width:680px"><div class="modal-h"><div><span class="pill warn">Chọn đối tượng</span><h3>${title}</h3></div><button class="icon-btn" data-x aria-label="Đóng">✕</button></div><div class="modal-b" id="ab">${body()}</div><div class="modal-f"><select data-model style="width:auto">${modelOptions((r.stages[4] || {}).model || 'sonnet')}</select><button class="btn ghost sm" data-x>Để sau</button><button class="btn acc sm" data-ok>Tạo báo cáo</button></div></div>`;
  document.body.appendChild(bg);
  const bind = () => { bg.querySelectorAll('.aud').forEach((b) => (b.onclick = () => { sel = b.dataset.a; $('#ab', bg).innerHTML = body(); bind(); })); bg.querySelectorAll('[data-f]').forEach((c) => (c.onchange = () => (fm[c.dataset.f] = c.checked))); };
  bind();
  const close = () => closeModal(); bg.onclick = (e) => { if (e.target === bg) close(); }; bg.querySelectorAll('[data-x]').forEach((b) => (b.onclick = close));
  document.onkeydown = (e) => { if (e.key === 'Escape') close(); };
  bg.querySelector('[data-ok]').onclick = async () => {
    const formats = Object.keys(fm).filter((k) => fm[k]); if (!formats.length) return toast('Chọn ít nhất 1 định dạng');
    const btn = bg.querySelector('[data-ok]'); btn.disabled = true; btn.textContent = 'Đang khởi động…';
    try { await jsend(`/api/runs/${r.id}/report`, 'POST', { audience: sel, formats, model: bg.querySelector('[data-model]').value }); close(); window.refreshActivity && window.refreshActivity(); opt.refresh && opt.refresh(); }
    catch (e) { btn.disabled = false; btn.textContent = 'Tạo báo cáo'; toast(e.message); }
  };
}
window.openAudienceModal = openAudienceModal;

async function vHome(id) {
  stopPoll();
  $('#title').textContent = 'Trang chủ · Workflow';
  const runs = await jget('/api/runs');
  if (!id && runs.length) id = runs[0].id;
  const ST = META.stages;   // 6 chặng
  const nodes = [{ k: 'in', name: 'Dữ liệu đầu vào' }, ...ST.slice(0, 4).map((s) => ({ k: s.id, name: s.name })), ...ST.slice(4).map((s) => ({ k: s.id, name: s.name, branch: true }))];
  const EDGES = [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [4, 6]];
  const nodeHtml = (n, i) => `<div class="fnode pending ${n.branch ? 'fn-branch' : ''}" data-i="${i}" ${i > 0 ? 'tabindex="0" role="button"' : ''}>${i === 0 ? '<span class="fn-trig" aria-hidden="true">⇩</span>' : ''}
    <div class="fn-h"><span class="fn-badge">${i === 0 ? '⇩' : i <= 4 ? i : i === 5 ? 'A' : 'B'}</span><b>${esc(n.name)}</b><span class="fn-ico"></span></div>
    <div class="fn-m"></div><div class="fn-s"></div><div class="fn-x"></div><button class="fn-err" hidden>Xem lỗi chi tiết</button></div>`;
  view.innerHTML = homeHero() + `
  <div class="card homebar">
    <div class="hb-strip">
      <div class="hb-cur"><span class="hb-lbl">Lần chạy hiện tại</span><b id="hb-title">Chưa có lần chạy nào</b><span id="hb-sub">Nạp 3 báo cáo tài chính để bắt đầu.</span></div>
      <div class="hb-ctl"><span id="hb-pill"></span>
        ${runs.length ? `<label class="hb-sel"><span>Chuyển lần chạy</span><select id="runsel" aria-label="Chuyển lần chạy">${runs.map((x) => `<option value="${x.id}" ${x.id === id ? 'selected' : ''}>${fmtDT(x.createdAt)} · ${esc(x.file || 'chưa có tên')}${{ done: ' · ✓', error: ' · ✗', running: ' · …', waiting: ' · ⏸' }[x.status] || ''}</option>`).join('')}</select></label>` : ''}
        <a class="btn acc sm" href="#analysis" style="text-decoration:none">＋ Analysis mới</a></div>
    </div>
  </div>
  <div id="repbar"></div>
  <div class="card wf">
    <div class="wf-head"><small>RUN WORKFLOW</small><h2>Financial Statement<br>Pipeline</h2><p>Công ty → Balance Sheet → Cash Flow → P&amp;L, rồi tách 2 hướng: báo cáo cho Chủ doanh nghiệp hoặc Nhà đầu tư.</p><span class="wf-goal"><i></i>GOAL: 3 BÁO CÁO → 2 BÁO CÁO</span></div>
    <div class="wf-grid">
      <div class="wf-left"><div class="flow" id="flow"><svg id="edges" aria-hidden="true"></svg>
        <div class="nodes" id="nodes">${nodes.slice(0, 5).map((n, i) => nodeHtml(n, i)).join('')}<div class="fbranch">${nodes.slice(5).map((n, k) => nodeHtml(n, k + 5)).join('')}</div></div></div>
        <div class="legend"><span><i class="lg pending"></i>Chờ</span><span><i class="lg running"></i>Đang chạy</span><span><i class="lg done"></i>Hoàn thành</span><span><i class="lg error"></i>Lỗi (bấm để xem)</span></div></div>
      <aside class="wf-impact"><h3>RUN IMPACT</h3><div id="hstats"></div></aside>
    </div></div>
  <div class="card"><h2>Tổng quan các chặng</h2><p class="sub">Cập nhật theo thời gian thực.</p><div style="overflow:auto"><table class="tbl" id="htbl"></table></div></div>`;

  const flow = $('#flow'), svg = $('#edges'), nodeEls = [...view.querySelectorAll('.fnode')];
  let run = null, prev = {}, lastStates = [], lastSig = '';
  const states = (r) => nodes.map((n, i) => (i === 0 ? (r ? 'done' : 'pending') : (r?.stages?.[i - 1]?.status || 'pending')));
  const drawEdges = () => {
    svg.setAttribute('width', 0); svg.setAttribute('height', 0);
    const fr = flow.getBoundingClientRect(); svg.setAttribute('width', flow.scrollWidth); svg.setAttribute('height', flow.scrollHeight);
    let h = '<defs><filter id="gl" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="3" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>';
    EDGES.forEach(([ia, ib], i) => {
      const a = nodeEls[ia].getBoundingClientRect(), b = nodeEls[ib].getBoundingClientRect();
      const x1 = a.left + a.width / 2 - fr.left + flow.scrollLeft, y1 = a.bottom - fr.top + flow.scrollTop, x2 = b.left + b.width / 2 - fr.left + flow.scrollLeft, y2 = b.top - fr.top + flow.scrollTop, ym = (y1 + y2) / 2, xm = (x1 + x2) / 2;
      const d = Math.abs(x1 - x2) < 1 ? `M${x1},${y1} L${x2},${y2}` : `M${x1},${y1} C${x1},${ym} ${x2},${ym} ${x2},${y2}`;
      h += `<g class="edge idle" data-e="${i}"><path class="base" d="${d}"/><path class="glow" d="${d}" filter="url(#gl)"/>
        ${[0, 0.5].map((o) => [0, 1, 2, 3].map((k) => `<circle class="dot t${k}" r="${[3.4, 2.8, 2.2, 1.6][k]}"><animateMotion dur="1.8s" begin="${(o * 1.8 + k * 0.07).toFixed(2)}s" repeatCount="indefinite" calcMode="spline" keyTimes="0;1" keySplines=".45 0 .35 1" path="${d}"/><animate attributeName="opacity" dur="1.8s" begin="${(o * 1.8 + k * 0.07).toFixed(2)}s" repeatCount="indefinite" values="0;1;1;0" keyTimes="0;.12;.88;1"/></circle>`).join('')).join('')}
        <circle class="pt" cx="${x1}" cy="${y1}" r="4"/><circle class="pt" cx="${x2}" cy="${y2}" r="4"/><circle class="pt mid" cx="${xm}" cy="${ym}" r="6.5"/><circle class="ring" cx="${xm}" cy="${ym}" r="6" fill="none"><animate attributeName="r" values="6;18" dur="2.6s" begin="${(i * 0.5).toFixed(1)}s" repeatCount="indefinite"/><animate attributeName="opacity" values=".75;0" dur="2.6s" begin="${(i * 0.5).toFixed(1)}s" repeatCount="indefinite"/></circle>
        ${ia === 4 ? '' : `<g class="chip" transform="translate(${xm + 22} ${ym - 15})"><rect width="76" height="30" rx="8"/><text class="chip-t" x="38" y="19" text-anchor="middle"></text></g>`}</g>`;
    });
    svg.innerHTML = h; applyEdges();
  };
  const applyEdges = () => {
    const st = lastStates; if (!st.length) return;
    svg.querySelectorAll('.edge').forEach((g) => {
      const [ia, ib] = EDGES[+g.dataset.e]; const a = st[ia], b = st[ib]; let c = 'idle';
      if (b === 'running' && a === 'done') c = 'flow'; else if (b === 'error' || a === 'error') c = 'err'; else if (a === 'done' && b === 'done') c = 'done'; else if (a === 'done') c = 'ready';
      g.setAttribute('class', 'edge ' + c);
      const t = g.querySelector('.chip-t'); if (t) t.textContent = { flow: 'RUNNING', done: 'DONE', err: 'ERROR', ready: 'READY', idle: 'WAIT' }[c];
    });
  };
  const update = (r) => {
    run = r; lastStates = states(r); const now = Date.now();
    const waiting = !!(r && r.status === 'waiting' && r.waitFor === 'audience' && !r.running);
    nodeEls.forEach((el, i) => {
      const s = lastStates[i], st = i > 0 ? r?.stages?.[i - 1] : null;
      el.className = `fnode ${s} ${nodes[i].branch ? 'fn-branch' : ''}` + (prev[i] && prev[i] !== 'done' && s === 'done' && i > 0 ? ' pop' : '') + (prev[i] && prev[i] !== 'error' && s === 'error' ? ' shake' : '') + (waiting && nodes[i].branch && s !== 'done' ? ' ask' : '');
      $('.fn-ico', el).innerHTML = s === 'running' ? '<span class="spin"></span>' : NS_ICON[s];
      let m = '', x = '';
      if (i === 0) { m = r ? esc(r.file || 'Dữ liệu 3 báo cáo') : 'Chưa nạp dữ liệu'; x = r ? 'Đã đọc, kiểm tra & sửa' : ''; el.querySelector('.fn-s').textContent = r ? 'Sẵn sàng' : 'Đang chờ'; }
      else {
        m = esc(st?.model || '—'); const sec = st?.startedAt && s === 'running' ? ` · ${Math.floor((now - st.startedAt) / 1000)}s` : '';
        el.querySelector('.fn-s').textContent = (waiting && nodes[i].branch && s === 'pending') ? 'Bấm để chọn tạo báo cáo' : ST_TEXT[s] + sec;
        if (s === 'done') { x = `${fmt(st.usage.input + st.usage.output + st.usage.cacheRead + st.usage.cacheCreate)} token · ${dur(st.ms)}`; if (nodes[i].branch) x += ' · ' + ((r.reports?.[i === 5 ? 'owner' : 'investor']?.formats || []).join(' + ').toUpperCase()); }
        if (s === 'error') x = esc((st.error || '').slice(0, 60));
      }
      { const bad = i > 0 && window.SK && window.SK[i - 1] && !window.SK[i - 1].ok; el.classList.toggle('noskill', !!bad); if (bad && s !== 'running') { el.querySelector('.fn-s').textContent = '⚠ Thiếu SKILL'; x = esc(window.SK[i - 1].reason); } }
      $('.fn-m', el).innerHTML = m; $('.fn-x', el).innerHTML = x;
      const eb = $('.fn-err', el); eb.hidden = s !== 'error'; eb.onclick = (e) => { e.stopPropagation(); showError(r, i - 1); };
      el.onclick = () => {
        if (!r || i === 0) return;
        if (s === 'error') showError(r, i - 1);
        else if (nodes[i].branch && s !== 'running' && s !== 'done' && r.stages.slice(0, 4).every((q) => q.status === 'done')) openAudienceModal(r, { pick: i === 5 ? 'owner' : 'investor', refresh: () => window.__homeRefresh && window.__homeRefresh() });
        else if (s === 'done') location.hash = '#run/' + r.id;
      };
      if (el.className.includes(' pop') || el.className.includes(' shake')) setTimeout(() => el.classList.remove('pop', 'shake'), 1400);
      prev[i] = s;
    });
    { const sig = nodeEls.map((e) => e.offsetHeight + ':' + e.offsetWidth).join(','); if (sig !== lastSig) { lastSig = sig; requestAnimationFrame(drawEdges); } else applyEdges(); }
    // thanh chọn đối tượng báo cáo
    const bar = $('#repbar'); const both = !!r && ['owner', 'investor'].every((a) => r.reports?.[a]?.status === 'done');
    if (waiting && !both) {
      const done = ['owner', 'investor'].filter((a) => r.reports?.[a]?.status === 'done'), other = done.length ? (done[0] === 'owner' ? 'investor' : 'owner') : null;
      bar.innerHTML = `<div class="rep-banner"><div><b>${done.length ? `✓ Đã xong báo cáo cho ${AUD_INFO[done[0]].name}. Tạo tiếp cho ${AUD_INFO[other].name}?` : 'Đã đọc xong 3 báo cáo — bạn muốn tạo báo cáo cho ai?'}</b><div class="sub" style="margin:2px 0 0">Chọn Chủ doanh nghiệp hoặc Nhà đầu tư, và định dạng PDF / PowerPoint.</div></div><button class="btn acc" id="pickaud">${done.length ? 'Tạo tiếp báo cáo' : 'Chọn đối tượng báo cáo'}</button></div>`;
      $('#pickaud').onclick = () => openAudienceModal(r, { refresh: () => window.__homeRefresh && window.__homeRefresh() });
      let asked = false; const k = askedKey(r) + ':' + done.length; try { asked = sessionStorage.getItem(k) === '1'; } catch {}
      if (!asked) { try { sessionStorage.setItem(k, '1'); } catch {} if (!document.querySelector('.modal-bg')) openAudienceModal(r, { refresh: () => window.__homeRefresh && window.__homeRefresh() }); }
    } else bar.innerHTML = '';
    const t = r?.totals; setMeter(t);
    $('#hb-title').textContent = r ? (r.file || 'Lần chạy không tên') : 'Chưa có lần chạy nào';
    $('#hb-sub').textContent = r ? [fmtDT(r.startedAt || r.createdAt), `${(r.stages || []).filter((x) => x.status === 'done').length}/${(r.stages || []).length || 6} chặng xong`].filter(Boolean).join(' · ') : 'Nạp 3 báo cáo tài chính để bắt đầu.';
    $('#hb-pill').innerHTML = r ? statusPill(r.running ? 'running' : r.status) : '';
    const pct = t?.contextWindow ? Math.min(100, (t.maxContext / t.contextWindow) * 100) : 0;
    const setH = (el, html) => { if (el.__h !== html) { el.__h = html; el.innerHTML = html; } };
    setH($('#hstats'), `
      <div class="imp"><span class="imp-i"><svg viewBox="0 0 24 24"><path d="M4 19V5M4 19h16M8 15l3-4 3 3 5-7"/></svg></span><div><small>TỔNG TOKEN</small><b>${fmt(t?.total)}</b><em>in ${fmt(t?.input)} · out ${fmt(t?.output)} · cache ${fmt((t?.cacheRead || 0) + (t?.cacheCreate || 0))}</em></div></div>
      <div class="imp"><span class="imp-i"><svg viewBox="0 0 24 24"><path d="M12 3v9h9"/><circle cx="12" cy="12" r="9"/></svg></span><div><small>CONTEXT WINDOW</small><b>${pct.toFixed(1)}%</b><div class="ctxbar"><i style="width:${pct}%"></i></div><em>${fmt(t?.maxContext)} / ${fmt(t?.contextWindow)}</em></div></div>
      <div class="imp"><span class="imp-i"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M8 12.5l2.7 2.7L16 9.5"/></svg></span><div><small>CHẶNG HOÀN THÀNH</small><b>${r ? r.stages.filter((s) => s.status === 'done').length : 0}/${ST.length}</b><em>${r?.stages?.some((s) => s.status === 'error') ? '<span style="color:var(--err)">Có chặng lỗi</span>' : 'Không lỗi'}${r && r.stages.some((s) => s.evaluation) ? ` · Evaluator đạt ${r.stages.filter((s) => s.evaluation && s.evaluation.verdict === 'PASS').length}/${r.stages.filter((s) => s.evaluation).length}` : ''}</em></div></div>
      <div class="imp"><span class="imp-i"><svg viewBox="0 0 24 24"><path d="M12 3v18M16.5 7.5C15.5 6.3 14 5.7 12 5.7c-2.6 0-4.2 1.2-4.2 3 0 4.2 8.6 2 8.6 6.3 0 1.8-1.7 3.3-4.4 3.3-2.1 0-3.8-.7-4.8-2"/></svg></span><div><small>CHI PHÍ · THỜI GIAN</small><b>$${(t?.cost || 0).toFixed(3)}</b><em>${dur(t?.ms)} model</em></div></div>`);
    setH($('#htbl'), `<tr><th>Chặng</th><th>Model</th><th>Trạng thái</th><th>Input</th><th>Output</th><th>Context</th><th>Thời gian</th></tr>` +
      ST.map((sg, i) => { const s = r?.stages?.[i]; const u = s?.usage; const ctx = u ? u.input + u.output + u.cacheRead + u.cacheCreate : 0;
        return `<tr class="${s?.status === 'error' ? 'click' : ''}" data-err="${i}"><td><b>${i + 1}. ${esc(sg.name)}</b>${i >= 4 ? ' <span class="pill mut">nhánh</span>' : ''}</td><td>${esc(s?.model || '—')}</td><td>${statusPill(s?.status || 'pending')}</td><td>${u ? fmt(u.input + u.cacheRead + u.cacheCreate) : '—'}</td><td>${u ? fmt(u.output) : '—'}</td><td>${u ? ((ctx / s.contextWindow) * 100).toFixed(1) + '%' : '—'}</td><td>${s?.ms ? dur(s.ms) : '—'}</td></tr>`; }).join(''));
    view.querySelectorAll('#htbl tr[data-err].click').forEach((tr) => (tr.onclick = () => showError(r, +tr.dataset.err)));
  };
  window.__lpSlider && window.__lpSlider();
  const rs = $('#runsel'); if (rs) rs.onchange = () => (location.hash = '#home/' + rs.value);
  window.onresize = drawEdges;
  const fetchRun = async () => { const r = await jget('/api/runs/' + id); update(r); return r; };
  drawEdges();
  if (!id) { update(null); return; }
  let r = await fetchRun(); requestAnimationFrame(drawEdges);
  const startPoll = () => { stopPoll(); poll = setInterval(async () => { try { const x = await fetchRun(); if (!x.running) stopPoll(); } catch { stopPoll(); } }, 1000); };
  window.__homeRefresh = async () => { const x = await fetchRun(); if (x.running) startPoll(); requestAnimationFrame(drawEdges); return x; };
  if (r.running) startPoll();
}
