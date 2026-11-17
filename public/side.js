/* Thanh bên MỘT khối cho mọi trang trừ Home: thu gọn (chỉ icon) / mở rộng (icon + chữ), nhớ lựa chọn. Trang Analysis hiển thị các bước ngay trong thanh. */
const SIDE_ICONS = {
  home: '<path d="M4 11l8-7 8 7v9a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z"/>',
  analysis: '<path d="M12 3l2.2 5.8L20 11l-5.8 2.2L12 19l-2.2-5.8L4 11l5.8-2.2z"/>',
  run: '<path d="M7 3h8l4 4v14H7z"/><path d="M15 3v4h4M10 12h6M10 16h6"/>',
  skills: '<path d="M12 3l9 5-9 5-9-5z"/><path d="M3 13l9 5 9-5"/>',
  memory: '<rect x="4" y="3" width="16" height="6" rx="2"/><rect x="4" y="13" width="16" height="6" rx="2"/><path d="M8 6h.01M8 16h.01"/>',
  history: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  in: '<path d="M12 16V4M7 9l5-5 5 5M4 20h16"/>', company: '<path d="M4 21V8l8-5 8 5v13M9 21v-6h6v6M8 11h.01M12 11h.01M16 11h.01"/>', bs: '<path d="M4 20V10M10 20V4M16 20v-8M22 20H2"/>',
    cf: '<path d="M3 12h4l3-8 4 16 3-8h4"/>', pnl: '<path d="M3 17l6-6 4 4 8-9M15 6h6v6"/>', owner: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 13h18"/>', investor: '<circle cx="12" cy="12" r="9"/><path d="M12 3v9l6 6"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  moon: '<path d="M21 13A9 9 0 1 1 11 3a7 7 0 0 0 10 10z"/>',
  chev: '<path d="M15 6l-6 6 6 6"/>',
};
const sico = (k, s = 20) => `<svg viewBox="0 0 24 24" width="${s}" height="${s}" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${SIDE_ICONS[k]}</svg>`;
const SIDE_NAV = [['home', 'Home'], ['analysis', 'Analysis'], ['run', 'Results'], ['skills', 'Stages & SKILLs'], ['memory', 'Memory'], ['history', 'History']];
const toggleTheme = () => { const r = document.documentElement; const next = r.getAttribute('data-theme') === 'dark' ? 'light' : 'dark'; r.setAttribute('data-theme', next); try { localStorage.setItem('fsa-theme', next); } catch {} };
window.toggleTheme = toggleTheme;
const sideCollapsed = () => { try { return localStorage.getItem('fsa-side') === '1'; } catch { return false; } };

function renderSide(active) {
  const host = document.getElementById('side'); if (!host) return;
  if (active === 'home') { host.innerHTML = ''; return; }
  const col = sideCollapsed(); host.classList.toggle('collapsed', col);
  let name = ''; try { name = localStorage.getItem('fsa-user') || ''; } catch {}
  const who = name || 'FinLens user', ini = who.split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase();
  host.innerHTML = `<div class="sb">
    <div class="sb-top"><a class="sb-logo" href="#home" title="FinLens — Home">${LOGO_SVG}<span class="lbl">Fin<b>Lens</b></span></a>
      <button type="button" class="sb-toggle" id="sb-toggle" title="Collapse / expand sidebar" aria-label="Collapse or expand sidebar">${sico('chev', 18)}</button></div>
    <div class="sb-user" title="${esc(who)}"><span class="sb-av">${esc(ini)}</span><div class="lbl"><b>${esc(who)}</b><small>Financial Statement Analyzer</small></div></div>
    <div class="sb-sec lbl">Workspace</div>
    <nav class="sb-nav">${SIDE_NAV.map(([v, t]) => `<a class="sb-item ${v === active ? 'on' : ''}" href="#${v}" title="${esc(t)}">${sico(v, 19)}<span class="lbl">${esc(t)}</span><em class="lbl" data-cnt="${v}"></em></a>` + (v === 'analysis' && active === 'analysis' ? '<div id="side-steps" class="sb-sub"></div>' : '')).join('')}</nav>
    <div class="sb-sec lbl">Recent runs</div><div id="side-runs" class="sb-runs lbl"><small class="sb-empty">Loading…</small></div>
    <div class="sb-foot"><button type="button" class="sb-item" id="sb-theme" title="Light / dark mode"><span class="t-sun">${sico('sun', 19)}</span><span class="t-moon">${sico('moon', 19)}</span><span class="lbl">Light / dark mode</span></button></div></div>`;
  document.getElementById('sb-theme').onclick = toggleTheme;
  document.getElementById('sb-toggle').onclick = () => { const c = !host.classList.contains('collapsed'); host.classList.toggle('collapsed', c); try { localStorage.setItem('fsa-side', c ? '1' : '0'); } catch {} setTimeout(() => window.dispatchEvent(new Event('resize')), 320); };
  if (active === 'analysis' && typeof drawSteps === 'function') drawSteps();
  fillSideRuns();
}
async function fillSideRuns() {
  try {
    const runs = await jget('/api/runs'); const box = document.getElementById('side-runs'); if (!box) return;
    const c = document.querySelector('[data-cnt="run"]'); if (c) c.textContent = runs.length || '';
    const dot = { done: 'ok', error: 'err', running: 'run', waiting: 'warn' };
    box.innerHTML = runs.length ? runs.slice(0, 4).map((r) => `<a class="sb-run" href="#run/${r.id}"><i class="d ${dot[r.status] || ''}"></i><span><b>${esc(r.file || 'Untitled run')}</b><small>${fmtDT(r.createdAt)}</small></span></a>`).join('') : '<small class="sb-empty">No runs yet</small>';
  } catch { /* sidebar là phụ */ }
}
