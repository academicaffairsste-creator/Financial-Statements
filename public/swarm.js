/* "Swarm rebuild": khi đi từ Home vào trang trong, đàn con trỏ chuột bay ra từ logo FinLens và dựng lại giao diện.
   Cả 5 con trỏ LUÔN cùng làm việc: mỗi đợt, mỗi con xây một mục riêng (khung mục lớn → tiêu đề → các mục nhỏ bên trong),
   thứ tự: thanh bên trái → từng mục của trang (cuộn xuống dựng nốt phần dưới) → cuộn ngược lên → cả đàn bay vào logo FinLens.
   Bấm chuột hoặc nhấn phím bất kỳ để bỏ qua. */
(function () {
  const NAMES = ['ROE', 'FCF', 'EBIT', 'CFO', 'DSO', 'Assets', 'Equity', 'Margin', 'Debt', 'Cash'];
  // fill / stroke / nền nhãn / chữ nhãn / ánh sáng — vàng, đen viền vàng, đỏ sậm, champagne
  const SKINS = [
    { fill: '#F2D9A0', stroke: '#2a0a10', chip: '#F2D9A0', ink: '#2a0a10', glow: 'rgba(0,0,0,.45)' },
    { fill: '#15100d', stroke: '#E3C27D', chip: '#15100d', ink: '#E8CD93', glow: 'rgba(227,194,125,.85)', edge: '#E3C27D' },
    { fill: '#8E1B2E', stroke: '#2a0a10', chip: '#8E1B2E', ink: '#F2E5C6', glow: 'rgba(0,0,0,.5)' },
    { fill: '#15100d', stroke: '#E3C27D', chip: '#15100d', ink: '#E8CD93', glow: 'rgba(227,194,125,.85)', edge: '#E3C27D' },
    { fill: '#D9B26A', stroke: '#2a0a10', chip: '#D9B26A', ink: '#2a0a10', glow: 'rgba(0,0,0,.45)' },
  ];
  const SLOW = 1.0;   // hệ số tốc độ: tăng để chậm hơn nữa
  const rect = (e) => e.getBoundingClientRect();
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms * SLOW));
  const T = (p, s = 1) => `translate(${p.x}px,${p.y}px) scale(${s})`;
  const rnd = (a, b) => a + Math.random() * (b - a);
  function cursor(skin, name) {
    const d = document.createElement('div'); d.className = 'sw-cur';
    d.style.filter = `drop-shadow(0 0 7px ${skin.glow}) drop-shadow(0 4px 8px rgba(0,0,0,.5))`;
    d.innerHTML = `<svg width="22" height="22" viewBox="0 0 24 24"><path d="M3 2l7.5 19 2.6-7.9L21 10.5z" fill="${skin.fill}" stroke="${skin.stroke}" stroke-width="1.4" stroke-linejoin="round"/></svg><span style="background:${skin.chip};color:${skin.ink};${skin.edge ? `border:1px solid ${skin.edge};box-shadow:0 0 8px ${skin.glow}` : ''}">${name}</span>`;
    document.body.appendChild(d); return d;
  }
  function ripple(p) {
    const r = document.createElement('i'); r.className = 'sw-rip'; r.style.left = p.x + 'px'; r.style.top = p.y + 'px'; document.body.appendChild(r);
    r.animate([{ transform: 'translate(-50%,-50%) scale(.2)', opacity: .9 }, { transform: 'translate(-50%,-50%) scale(1.8)', opacity: 0 }], { duration: 700, easing: 'ease-out' }).finished.then(() => r.remove());
  }
  function fly(el, from, to, dur, arc, s0 = 1, s1 = 1, fade = false) {
    const mx = (from.x + to.x) / 2 + (Math.random() - .5) * arc, my = (from.y + to.y) / 2 - Math.random() * arc * .7 - 14;
    const kf = [{ transform: T(from, s0), opacity: 1 }, { transform: T({ x: mx, y: my }, (s0 + s1) / 2), opacity: 1, offset: .55 }, { transform: T(to, s1), opacity: fade ? 0 : 1 }];
    return el.animate(kf, { duration: dur * SLOW, easing: 'cubic-bezier(.45,.05,.2,1)', fill: 'forwards' }).finished;
  }
  async function scrollTo(y) {
    y = Math.max(0, Math.round(y)); if (Math.abs(window.scrollY - y) < 4) return;
    window.scrollTo({ top: y, behavior: 'smooth' });
    const t0 = performance.now(); let last = -1, still = 0;
    while (performance.now() - t0 < 1600) { await new Promise((r) => setTimeout(r, 60)); if (Math.abs(window.scrollY - last) < 1) { if (++still > 3) break; } else still = 0; last = window.scrollY; if (Math.abs(window.scrollY - y) < 3) break; }
  }
  function show(t) { t.classList.remove('sw-pre'); t.classList.add('sw-in', 'sw-fast'); setTimeout(() => t.classList.remove('sw-in', 'sw-fast'), 700); }
  // các "mục nhỏ" bên trong một mục lớn
  function kidsOf(t) {
    let k = [];
    if (t.matches('.fsec')) k = [t.querySelector('.fsec-h'), ...t.querySelectorAll('.fld'), t.querySelector('#ctxdz')];
    else if (t.matches('.pg-head')) k = [...t.children];
    else if (t.matches('.top')) k = [t.querySelector('h1'), ...t.querySelectorAll('.top-r > *')];
    else if (t.matches('.fs-tools')) k = [...t.children];
    else k = [...t.querySelectorAll('h2, h3, .sub, p, .btn, .fs-tools, .grid-wrap, .tbl, .fsum, .fcard, .drop, .issue, .stat, .hb-strip, .sec')];
    return k.filter((e, i, arr) => e && e !== t && arr.indexOf(e) === i && !k.some((o) => o && o !== e && o.contains(e)) && rect(e).width > 0).slice(0, 18);
  }
  window.swarmAbort = function () {
    window.__swarmTok = (window.__swarmTok || 0) + 1;
    document.querySelectorAll('.sw-pre').forEach((e) => e.classList.remove('sw-pre'));
    document.querySelectorAll('.sw-cur,.sw-rip').forEach((e) => e.remove());
    if (window.__swarmSkip) { ['pointerdown', 'keydown'].forEach((ev) => window.removeEventListener(ev, window.__swarmSkip, true)); window.__swarmSkip = null; }
  };

  window.swarmIn = async function (logoRect) {
    if (document.documentElement.classList.contains('lite') || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches)) return;
    window.swarmAbort();
    const tok = window.__swarmTok; const alive = () => window.__swarmTok === tok;
    const visible = (e) => { const r = rect(e); return r.width > 0 && r.height > 0; };
    const side = [...document.querySelectorAll('.sb-top, .sb-user, .sb-sec, .sb-item, .sb-sub .sp-step, .sb-run, .sb-foot')].filter(visible);
    const main = [...document.querySelectorAll('.top, #panel > *, #view > :not(#panel)')].filter(visible);
    if (!side.length && !main.length) return;
    // danh sách việc theo đúng thứ tự: thanh bên → (khung mục lớn → các mục nhỏ bên trong) lần lượt từng mục
    const tasks = side.map((el) => ({ el }));
    main.forEach((t) => { const shell = { el: t }; tasks.push(shell); kidsOf(t).forEach((k, i) => tasks.push({ el: k, parent: shell, delay: Math.min(i, 4) * 110 })); });
    tasks.forEach((tk) => { tk.el.classList.add('sw-pre'); tk.done = new Promise((r) => (tk.resolve = r)); });
    window.__swarmSkip = () => window.swarmAbort();
    ['pointerdown', 'keydown'].forEach((ev) => window.addEventListener(ev, window.__swarmSkip, { capture: true, once: true }));
    const startY = window.scrollY;
    const origin = logoRect ? { x: logoRect.left + logoRect.width / 2 - 4, y: logoRect.top + logoRect.height / 2 - 4 } : { x: innerWidth / 2, y: 50 };
    const n = SKINS.length;
    const curs = SKINS.map((sk, i) => ({ c: cursor(sk, NAMES[i]), pos: { ...origin } }));
    curs.forEach(({ c }, i) => c.animate([{ opacity: 0, transform: T(origin, .2) }, { opacity: 1, transform: T(origin, 1) }], { duration: 450 * SLOW, delay: i * 70, fill: 'both' }));
    await sleep(550);
    const pointOn = (t) => { const r = rect(t); return { x: r.left + Math.min(r.width * .2, 52) + rnd(0, 14), y: r.top + Math.min(r.height * .4, 22) + rnd(0, 6) }; };
    const needScroll = async (el) => { const r = rect(el); if (r.top > innerHeight - 120 || r.bottom < 90) await scrollTo(window.scrollY + r.top - 140); };
    // một con trỏ làm một việc: bay tới, (chờ khung cha nếu là mục nhỏ), gợn sóng, dựng
    async function work(cu, tk, j) {
      await sleep(j * 45); if (!alive()) return;
      const to = pointOn(tk.el); const f = fly(cu.c, cu.pos, to, rnd(380, 540), 120); cu.pos = to;
      await Promise.all([f, tk.parent ? tk.parent.done : null]); if (!alive()) return;
      if (tk.delay) await sleep(tk.delay); if (!alive()) return;
      ripple(cu.pos); show(tk.el); tk.resolve(); await sleep(rnd(90, 150));
    }
    // con trỏ dư (đợt cuối ít việc) vẫn bay lượn quanh khu vực đang xây — không đứng yên
    const drift = (cu, around) => { const r = rect(around); const p = { x: Math.min(innerWidth - 40, Math.max(330, r.left + rnd(0, Math.max(60, r.width)))), y: Math.min(innerHeight - 30, Math.max(80, r.top + rnd(0, Math.min(120, r.height)))) }; const f = fly(cu.c, cu.pos, p, rnd(420, 600), 140); cu.pos = p; return f; };

    for (let i = 0; i < tasks.length; i += n) {
      if (!alive()) return;
      const wave = tasks.slice(i, i + n);
      await needScroll(wave[0].el); if (!alive()) return;
      const jobs = wave.map((tk, j) => work(curs[j], tk, j));
      for (let j = wave.length; j < n; j++) jobs.push(drift(curs[j], wave[0].el));
      await Promise.all(jobs);
      await sleep(130);
    }
    if (!alive()) return;
    await sleep(350);

    // ---- cuộn ngược lên đầu trang (cả đàn đi cùng) ----
    if (Math.abs(window.scrollY - startY) > 8) {
      curs.forEach((cu, i) => { const p = { x: innerWidth * (.32 + i * .1), y: 110 + (i % 2) * 40 }; fly(cu.c, cu.pos, p, 1000, 160); cu.pos = p; });
      await scrollTo(startY); if (!alive()) return; await sleep(300);
    }

    // ---- cả đàn bay vào logo FinLens ở thanh bên ----
    const lg = document.querySelector('.sb-logo svg'); const lr = lg ? rect(lg) : null;
    const dest = lr ? { x: lr.left + lr.width / 2 - 8, y: lr.top + lr.height / 2 - 6 } : origin;
    await Promise.all(curs.map(async (cu, i) => { await sleep(i * 110); if (!alive()) return; await fly(cu.c, cu.pos, dest, 950 + i * 60, 220, 1, .15, true); }));
    curs.forEach(({ c }) => c.remove());
    window.swarmAbort();
    const logo = document.querySelector('.sb-logo'); if (logo) { logo.classList.remove('pulse'); void logo.offsetWidth; logo.classList.add('pulse'); setTimeout(() => logo.classList.remove('pulse'), 900); }
  };
})();
