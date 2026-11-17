/* Thanh bên trái cho mọi trang trừ Home: rail icon tối + panel kính (kiểu mẫu Reagle). Trang Analysis hiển thị các bước ngay trong panel. */
const SIDE_ICONS = {
  home: '<path d="M4 11l8-7 8 7v9a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z"/>',
  analysis: '<path d="M12 3l2.2 5.8L20 11l-5.8 2.2L12 19l-2.2-5.8L4 11l5.8-2.2z"/>',
  run: '<path d="M7 3h8l4 4v14H7z"/><path d="M15 3v4h4M10 12h6M10 16h6"/>',
  skills: '<path d="M12 3l9 5-9 5-9-5z"/><path d="M3 13l9 5 9-5"/>',
  memory: '<rect x="4" y="3" width="16" height="6" rx="2"/><rect x="4" y="13" width="16" height="6" rx="2"/><path d="M8 6h.01M8 16h.01"/>',
  history: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3h0a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5h0a1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8v0a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  moon: '<path d="M21 13A9 9 0 1 1 11 3a7 7 0 0 0 10 10z"/>',
};
const sico = (k, s = 20) => `<svg viewBox="0 0 24 24" width="${s}" height="${s}" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${SIDE_ICONS[k]}</svg>`;
const SIDE_NAV = [['home', 'Home', 'Workflow & overview'], ['analysis', 'Analysis', 'New analysis'], ['run', 'Results', 'Reports & outputs'], ['skills', 'Stages & SKILLs', 'Load skills'], ['memory', 'Memory', 'CLAUDE.md · MEMORY.md'], ['history', 'History', 'All runs']];
const toggleTheme = () => { const r = document.documentElement; const next = r.getAttribute('data-theme') === 'dark' ? 'light' : 'dark'; r.setAttribute('data-theme', next); try { localStorage.setItem('fsa-theme', next); } catch {} };
window.toggleTheme = toggleTheme;

function renderSide(active) {
  const host = document.getElementById('side'); if (!host) return;
  if (active === 'home') { host.innerHTML = ''; return; }
  let name = ''; try { name = localStorage.getItem('fsa-user') || ''; } catch {}
  const who = name || 'FinLens user', ini = who.split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase();
  host.innerHTML = `<div class="rail"><a class="rail-logo" href="#home" aria-label="FinLens home" title="FinLens">${LOGO_SVG}</a><i class="rail-sep"></i>
      ${SIDE_NAV.map(([v, t]) => `<a class="rail-i ${v === active ? 'on' : ''}" href="#${v}" title="${esc(t)}" aria-label="${esc(t)}">${sico(v === 'analysis' ? 'analysis' : v, 21)}</a>`).join('')}
      <span class="rail-grow"></span><i class="rail-sep"></i>
      <button type="button" class="rail-i" id="rail-theme" title="Light / dark mode" aria-label="Toggle light or dark mode"><span class="t-sun">${sico('sun', 20)}</span><span class="t-moon">${sico('moon', 20)}</span></button></div>
    <div class="spanel"><div class="sp-user"><span class="sp-av">${esc(ini)}</span><div><b>${esc(who)}</b><small>Financial Statement Analyzer</small></div></div>
      <div class="sp-sec">Workspace</div>
      <nav class="sp-nav">${SIDE_NAV.map(([v, t, d]) => `<a class="sp-item ${v === active ? 'on' : ''}" href="#${v}">${sico(v, 18)}<span>${esc(t)}</span><em data-cnt="${v}"></em></a>`).join('')}</nav>
      ${active === 'analysis' ? '<div class="sp-sec">Analysis steps</div><div id="side-steps" class="sp-steps"></div>' : ''}
      <div class="sp-sec">Recent runs</div><div id="side-runs" class="sp-runs"><small class="sp-empty">Loading…</small></div>
      <div class="sp-foot"><span class="sp-dot"></span><small>Formulas computed by code · IBCS charts</small></div></div>`;
  document.getElementById('rail-theme').onclick = toggleTheme;
  if (active === 'analysis' && typeof drawSteps === 'function') drawSteps();
  fillSideRuns();
}
async function fillSideRuns() {
  try {
    const runs = await jget('/api/runs'); const box = document.getElementById('side-runs'); if (!box) return;
    const c = document.querySelector('[data-cnt="run"]'); if (c) c.textContent = runs.length || '';
    const dot = { done: 'ok', error: 'err', running: 'run', waiting: 'warn' };
    box.innerHTML = runs.length ? runs.slice(0, 4).map((r) => `<a class="sp-run" href="#run/${r.id}"><i class="d ${dot[r.status] || ''}"></i><span><b>${esc(r.file || 'Untitled run')}</b><small>${fmtDT(r.createdAt)}</small></span></a>`).join('') : '<small class="sp-empty">No runs yet</small>';
  } catch { /* sidebar là phụ */ }
}
