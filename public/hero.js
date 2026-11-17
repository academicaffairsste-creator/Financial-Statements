/* Thanh điều hướng ngang dùng chung + hero trang chủ (quả cầu xoay, tín hiệu sáng) */
const NAV_ITEMS = [['home', 'Home'], ['analysis', 'Analysis'], ['run', 'Results'], ['skills', 'Stages & SKILLs'], ['memory', 'Memory'], ['history', 'History']];
const LOGO_SVG = '<svg viewBox="0 0 40 40" fill="none" aria-hidden="true"><circle cx="20" cy="20" r="17" stroke="currentColor" stroke-width="2.4" opacity=".9"/><path d="M11 26l6-7 5 4 7-10" stroke="var(--sig)" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/><circle cx="29" cy="13" r="2.6" fill="var(--sig)"/></svg>';
function navHTML(active) {
  return `<header class="lp-nav"><a class="lp-logo" href="#home" aria-label="FinLens">${LOGO_SVG}<span>Fin<b>Lens</b></span></a>
    <nav>${NAV_ITEMS.map(([v, t]) => `<a href="#${v}" data-v="${v}" class="${v === active ? 'on' : ''}">${esc(t)}</a>`).join('')}</nav>
    <div class="lp-right"><button type="button" class="lp-theme" onclick="toggleTheme()" title="Light / dark mode" aria-label="Toggle light or dark mode"><span class="t-sun">${sico('sun', 18)}</span><span class="t-moon">${sico('moon', 18)}</span></button><a class="lp-quote" href="#analysis">+ New Analysis</a></div></header>`;
}
const ICO = {
  bs: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20V10M10 20V4M16 20v-8M22 20H2"/></svg>',
  cf: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12h4l3-8 4 16 3-8h4"/></svg>',
  pnl: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 17l6-6 4 4 8-9"/><path d="M15 6h6v6"/></svg>',
  rep: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M7 3h8l4 4v14H7z"/><path d="M15 3v4h4M10 12h6M10 16h6"/></svg>',
};
function homeHero() {
  let n = ''; try { n = localStorage.getItem('fsa-user') || ''; } catch {}
  const first = n ? n.split(' ')[0] : '';
  return `<section class="lp">
    ${navHTML('home')}
    <div class="lp-stage">
      <div class="lp-pill"><i></i>${first ? 'Welcome back, ' + esc(first) + ' · ' : ''}Financial Statement Analyzer</div>
      <h2>Read <em>Financial Statements</em><br>in minutes, not days</h2>
      <p>Upload your Balance Sheet, Cash Flow and P&amp;L. Every ratio is computed by code, bad data is flagged instantly — then export a PDF or PowerPoint report for the business owner or the investor.</p>
      <div class="lp-cta"><a class="p" href="#analysis">Start analysis →</a><a class="g" href="#run">View latest results</a></div>
      <div class="lp-globe"><canvas id="globe" aria-hidden="true"></canvas></div>
      <div class="lp-card a"><div class="ic">${ICO.bs}</div><b>Balance Sheet</b><span>Structure, liquidity, leverage and asset quality.</span></div>
      <div class="lp-card b"><div class="ic">${ICO.cf}</div><b>Cash Flow</b><span>CFO, CFI, CFF, free cash flow and earnings quality.</span></div>
      <div class="lp-card c"><div class="ic">${ICO.pnl}</div><b>P&amp;L</b><span>Growth, margins and ROE through DuPont.</span></div>
      <div class="lp-card d"><div class="ic">${ICO.rep}</div><b>Two reports</b><span>One for the business owner, one for the investor.</span></div>
      <div class="lp-bar"><div><b>3</b><small>Financial statements</small></div><div><b>45+</b><small>Ratios computed</small></div><div><b>2</b><small>Report audiences</small></div></div>
    </div></section>`;
}
window.__lpSlider = function () { window.__startGlobe && window.__startGlobe(document.getElementById('globe')); };

/* Hiệu ứng thanh nav: viên trượt mượt sang mục mới (FLIP) + viên mờ đi theo con trỏ khi rê chuột */
function initNavs() {
  document.querySelectorAll('.lp-nav nav').forEach((nav) => {
    const links = [...nav.querySelectorAll('a')], cur = nav.querySelector('a.on');
    const pill = document.createElement('span'); pill.className = 'nav-pill';
    const ghost = document.createElement('span'); ghost.className = 'nav-ghost';
    nav.prepend(ghost, pill);
    const put = (el, a) => { el.style.width = a.offsetWidth + 'px'; el.style.height = a.offsetHeight + 'px'; el.style.transform = `translate(${a.offsetLeft}px,${a.offsetTop}px)`; };
    if (cur) {
      const prev = window.__navPrev, nr = nav.getBoundingClientRect();
      if (prev && prev.width) {
        pill.style.transition = 'none'; pill.style.width = prev.width + 'px'; pill.style.height = cur.offsetHeight + 'px';
        pill.style.transform = `translate(${prev.left - nr.left}px,${cur.offsetTop}px)`; void pill.offsetWidth; pill.style.transition = '';
      }
      requestAnimationFrame(() => put(pill, cur));
    } else pill.style.opacity = 0;
    links.forEach((a) => { a.onmouseenter = () => { put(ghost, a); ghost.style.opacity = 1; }; });
    nav.onmouseleave = () => { ghost.style.opacity = 0; };
  });
  window.__navPrev = null;
}
