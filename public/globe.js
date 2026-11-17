/* Quả cầu trái đất chi tiết: lục địa thật (đa giác thô → chấm), lưới kinh/vĩ tuyến, khí quyển, ánh đèn thành phố,
   cung dữ liệu nối các thành phố, quỹ đạo vệ tinh với tín hiệu sáng. Dark: tín hiệu đỏ · Light: ánh vàng nhạt. Tự dừng khi rời trang / tab ẩn. */
(function () {
  const rnd = (seed) => () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  const R = rnd(20261117);
  // đường bao lục địa thô (kinh độ, vĩ độ)
  const POLY = [
    [[-168, 66], [-156, 71], [-125, 70], [-95, 72], [-80, 73], [-62, 67], [-55, 52], [-66, 45], [-76, 38], [-81, 31], [-80, 25], [-90, 29], [-97, 26], [-105, 22], [-97, 16], [-88, 14], [-83, 8], [-78, 8], [-85, 12], [-92, 16], [-106, 23], [-112, 31], [-117, 32], [-124, 40], [-125, 48], [-135, 56], [-150, 60], [-165, 60]],   // Bắc Mỹ
    [[-80, 9], [-72, 12], [-62, 10], [-52, 5], [-35, -5], [-39, -15], [-48, -26], [-58, -38], [-66, -46], [-69, -55], [-74, -50], [-73, -38], [-71, -20], [-76, -14], [-81, -5]],   // Nam Mỹ
    [[-10, 36], [-9, 43], [-2, 48], [5, 53], [10, 58], [5, 62], [15, 69], [28, 71], [45, 68], [60, 70], [80, 73], [105, 77], [140, 72], [170, 70], [180, 66], [160, 60], [155, 50], [142, 46], [135, 35], [127, 35], [122, 40], [121, 31], [110, 20], [108, 12], [104, 9], [100, 13], [98, 8], [103, 2], [98, 16], [92, 22], [88, 22], [80, 15], [77, 8], [72, 20], [67, 25], [57, 25], [50, 30], [44, 12], [39, 22], [35, 30], [28, 36], [26, 40], [22, 37], [16, 40], [12, 44], [8, 44], [-2, 37]],   // Á – Âu
    [[-17, 21], [-10, 35], [10, 37], [22, 33], [32, 31], [34, 28], [43, 12], [51, 12], [40, -3], [40, -15], [35, -25], [20, -35], [12, -17], [9, -1], [8, 4], [-8, 4], [-17, 14]],   // Châu Phi
    [[114, -22], [122, -17], [130, -12], [137, -12], [142, -11], [146, -19], [153, -27], [150, -37], [140, -38], [131, -31], [115, -34]],   // Úc
    [[-55, 60], [-45, 60], [-20, 70], [-20, 82], [-60, 82], [-70, 76]],   // Greenland
    [[-5, 50], [1, 51], [-2, 58], [-6, 57]],   // Anh
    [[130, 31], [141, 36], [145, 44], [140, 41], [132, 34]],   // Nhật
    [[95, 5], [105, -6], [120, -9], [140, -8], [150, -10], [135, -2], [118, 3], [108, 0], [97, 5]],   // Indonesia
    [[44, -25], [50, -15], [48, -13], [43, -17]],   // Madagascar
    [[-180, -72], [-100, -68], [0, -70], [100, -67], [180, -72], [180, -90], [-180, -90]],   // Nam Cực
  ];
  const inPoly = (lon, lat, p) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const [xi, yi] = p[i], [xj, yj] = p[j]; if ((yi > lat) !== (yj > lat) && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) c = !c; } return c; };
  const isLand = (lon, lat) => POLY.some((p) => inPoly(lon, lat, p));
  const D2R = Math.PI / 180;
  const ll = (lon, lat) => { const a = lon * D2R, b = lat * D2R; return { x: Math.cos(b) * Math.sin(a), y: Math.sin(b), z: Math.cos(b) * Math.cos(a) }; };
  const N = 5200, golden = Math.PI * (3 - Math.sqrt(5)); const pts = [];
  for (let i = 0; i < N; i++) { const y = 1 - 2 * (i + .5) / N, r = Math.sqrt(1 - y * y), th = i * golden; const x = Math.cos(th) * r, z = Math.sin(th) * r; const lat = Math.asin(y) / D2R, lon = Math.atan2(x, z) / D2R; pts.push({ x, y, z, land: isLand(lon, lat), s: .55 + R() * .9 }); }
  const landPts = pts.filter((p) => p.land && p.y > -.8);
  // thành phố thật (kinh độ, vĩ độ) + vài điểm ngẫu nhiên trên đất liền
  const CITIES = [[-74, 40.7], [-0.1, 51.5], [2.3, 48.9], [13.4, 52.5], [37.6, 55.7], [77.2, 28.6], [72.8, 19], [106.8, -6.2], [105.8, 21], [106.7, 10.8], [121.5, 31.2], [116.4, 39.9], [139.7, 35.7], [151.2, -33.9], [-46.6, -23.5], [-58.4, -34.6], [-99.1, 19.4], [-118.2, 34], [-87.6, 41.9], [31.2, 30], [3.4, 6.5], [18.4, -33.9], [55.3, 25.2], [103.8, 1.35], [126.9, 37.6], [-79.4, 43.7], [100.5, 13.8], [-3.7, 40.4]];
  const cities = CITIES.map(([lo, la], k) => ({ ...ll(lo, la), ph: k * .9, big: k < 14 })).concat(Array.from({ length: 16 }, () => { const p = landPts[Math.floor(R() * landPts.length)]; return { x: p.x, y: p.y, z: p.z, ph: R() * 6.28, big: false }; }));
  const arcs = Array.from({ length: 22 }, () => { const a = Math.floor(R() * 28); let b = Math.floor(R() * 28); if (b === a) b = (a + 9) % 28; return { a, b, sp: .00006 + R() * .00012, ph: R() }; });
  const rings = [
    { rx: .42, rz: -.2, rad: 1.2, sp: .00032, ph: 0, w: 1.2, sat: 2 }, { rx: 1.0, rz: .5, rad: 1.36, sp: -.00024, ph: 2, w: 1, sat: 2 }, { rx: -.5, rz: 1.1, rad: 1.28, sp: .00028, ph: 4, w: 1.1, sat: 3 }, { rx: 1.35, rz: -.9, rad: 1.5, sp: .00018, ph: 1, w: .8, sat: 1 },
  ];
  const slerp = (a, b, t, lift) => { const d = Math.max(-1, Math.min(1, a.x * b.x + a.y * b.y + a.z * b.z)), om = Math.acos(d), so = Math.sin(om) || 1; const k1 = Math.sin((1 - t) * om) / so, k2 = Math.sin(t * om) / so; const h = 1 + Math.sin(Math.PI * t) * lift; return { x: (a.x * k1 + b.x * k2) * h, y: (a.y * k1 + b.y * k2) * h, z: (a.z * k1 + b.z * k2) * h }; };
  // lưới kinh / vĩ tuyến
  const grat = []; for (let lat = -60; lat <= 60; lat += 30) { const l = []; for (let lo = 0; lo <= 360; lo += 6) l.push(ll(lo, lat)); grat.push(l); }
  for (let lo = 0; lo < 180; lo += 30) { const l = []; for (let la = -90; la <= 90; la += 6) l.push(ll(lo, la)); grat.push(l); const l2 = []; for (let la = -90; la <= 90; la += 6) l2.push(ll(lo + 180, la)); grat.push(l2); }
  // sao nền
  const stars = Array.from({ length: 90 }, () => ({ x: R(), y: R(), s: R() * 1.3 + .3, ph: R() * 6.28 }));

  window.__startGlobe = function (canvas) {
    if (!canvas || canvas.__g) return; canvas.__g = 1;
    const ctx = canvas.getContext('2d'); let W = 0, H = 0, dpr = 1, raf = 0, t0 = performance.now(), visible = true;
    const size = () => { dpr = Math.min(2, window.devicePixelRatio || 1); const w = canvas.clientWidth, hh = canvas.clientHeight; if (w === W && hh === H && canvas.width) return; W = w; H = hh; /* clientWidth (không phải getBoundingClientRect): không bị scale của animation hiện ra làm sai */ canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); };
    size(); const ro = window.ResizeObserver ? new ResizeObserver(size) : null; ro && ro.observe(canvas);
    const io = window.IntersectionObserver ? new IntersectionObserver((e) => { visible = e[0].isIntersecting; }) : null; io && io.observe(canvas);
    const tilt = .36, ct = Math.cos(tilt), st = Math.sin(tilt);
    const frame = (now) => {
      if (!canvas.isConnected) { ro && ro.disconnect(); io && io.disconnect(); return; }
      raf = requestAnimationFrame(frame); if (!visible || document.hidden) return;
      const lite = document.documentElement.classList.contains('lite');
      const dark = document.documentElement.dataset.theme === 'dark';
      const t = now - t0, rot = t * .00009 - 1.2; const cr = Math.cos(rot), sr = Math.sin(rot);
      const C = dark ? { land: '212,96,114', landD: '118,44,56', ocean: '108,44,54', glow: '190,64,86', sig: '222,92,112', sigH: '255,228,232', grat: '212,116,132', body0: 'rgba(92,24,40,.6)', body1: 'rgba(12,6,8,.96)', rim: '212,92,112', star: '240,200,206' }
        : { land: '168,112,18', landD: '214,180,110', ocean: '230,200,130', glow: '240,196,84', sig: '222,156,24', sigH: '255,240,190', grat: '180,130,40', body0: 'rgba(255,240,190,.97)', body1: 'rgba(236,206,142,.6)', rim: '214,160,40', star: '200,150,50' };
      ctx.clearRect(0, 0, W, H);
      for (const s of stars) { ctx.fillStyle = `rgba(${C.star},${.12 + .18 * Math.sin(t * .0012 + s.ph)})`; ctx.fillRect(s.x * W, s.y * H, s.s, s.s); }
      const R0 = Math.min(W * .3, H * .5), cx = W / 2, cy = H * .5;
      const proj = (p, k = 1) => { const x1 = p.x * cr + p.z * sr, z1 = -p.x * sr + p.z * cr, y1 = p.y; const y2 = y1 * ct - z1 * st, z2 = y1 * st + z1 * ct; return { x: cx + x1 * R0 * k, y: cy - y2 * R0 * k, z: z2, in: x1 * x1 + y2 * y2 }; };
      // khí quyển
      const g = ctx.createRadialGradient(cx, cy, R0 * .9, cx, cy, R0 * 1.32); g.addColorStop(0, `rgba(${C.glow},${dark ? .26 : .55})`); g.addColorStop(.35, `rgba(${C.glow},${dark ? .09 : .22})`); g.addColorStop(1, `rgba(${C.glow},0)`);
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      // thân cầu + bóng tối phía cạnh
      const b = ctx.createRadialGradient(cx - R0 * .32, cy - R0 * .38, R0 * .08, cx, cy, R0); b.addColorStop(0, C.body0); b.addColorStop(1, C.body1);
      ctx.beginPath(); ctx.arc(cx, cy, R0, 0, 6.2832); ctx.fillStyle = b; ctx.fill();
      ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, R0, 0, 6.2832); ctx.clip();
      // lưới kinh/vĩ
      ctx.lineWidth = .6; ctx.strokeStyle = `rgba(${C.grat},${dark ? .16 : .22})`;
      for (const line of grat) { ctx.beginPath(); let on = false; for (const p of line) { const q = proj(p); if (q.z < 0) { on = false; continue; } if (!on) { ctx.moveTo(q.x, q.y); on = true; } else ctx.lineTo(q.x, q.y); } ctx.stroke(); }
      // chấm đại dương thưa + lục địa dày
      const step = lite ? 3 : 1;
      for (let i = 0; i < pts.length; i += step) {
        const p = pts[i], q = proj(p); if (q.z < -.05) continue; const lim = Math.max(0, q.z);
        if (!p.land) { if (i % 3 === 0) { ctx.fillStyle = `rgba(${C.ocean},${.1 + lim * .16})`; ctx.fillRect(q.x, q.y, 1, 1); } continue; }
        const s = p.s * (1.1 + lim * .9) + .35; ctx.fillStyle = `rgba(${lim > .5 ? C.land : C.landD},${.35 + lim * .65})`; ctx.fillRect(q.x - s / 2, q.y - s / 2, s, s);
      }
      // ánh sáng phía cạnh (limb brightening)
      const lb = ctx.createRadialGradient(cx, cy, R0 * .78, cx, cy, R0); lb.addColorStop(0, `rgba(${C.rim},0)`); lb.addColorStop(1, `rgba(${C.rim},${dark ? .42 : .38})`); ctx.fillStyle = lb; ctx.fillRect(cx - R0, cy - R0, R0 * 2, R0 * 2);
      ctx.restore();
      ctx.beginPath(); ctx.arc(cx, cy, R0, 0, 6.2832); ctx.lineWidth = 1.5; ctx.strokeStyle = `rgba(${C.rim},.6)`; ctx.stroke();
      // thành phố
      for (const c of cities) {
        const q = proj(c); if (q.z < .06) continue; const pulse = .5 + .5 * Math.sin(t * .003 + c.ph); const rr = (c.big ? 2.2 : 1.5) + pulse * 1.3;
        ctx.beginPath(); ctx.arc(q.x, q.y, rr, 0, 6.2832); ctx.fillStyle = `rgba(${C.sig},${.6 + pulse * .4})`; ctx.shadowColor = `rgba(${C.sig},1)`; ctx.shadowBlur = lite ? 0 : 10; ctx.fill(); ctx.shadowBlur = 0;
        if (!lite && c.big) { ctx.beginPath(); ctx.arc(q.x, q.y, 4 + pulse * 11, 0, 6.2832); ctx.strokeStyle = `rgba(${C.sig},${.3 * (1 - pulse)})`; ctx.lineWidth = 1; ctx.stroke(); }
      }
      // cung dữ liệu + tín hiệu chạy
      for (const A of arcs) {
        const a = cities[A.a], bb = cities[A.b]; ctx.beginPath(); let started = false;
        for (let k = 0; k <= 28; k++) { const p = proj(slerp(a, bb, k / 28, .3)); if (p.z < 0 && p.in < 1) { started = false; continue; } if (!started) { ctx.moveTo(p.x, p.y); started = true; } else ctx.lineTo(p.x, p.y); }
        ctx.strokeStyle = `rgba(${C.sig},.2)`; ctx.lineWidth = 1; ctx.stroke();
        const tt = ((t * A.sp * 3 + A.ph) % 1), head = proj(slerp(a, bb, tt, .3));
        if (!(head.z < 0 && head.in < 1)) for (let k = 0; k < (lite ? 1 : 8); k++) { const pp = proj(slerp(a, bb, Math.max(0, tt - k * .014), .3)); ctx.beginPath(); ctx.arc(pp.x, pp.y, Math.max(.5, 2.4 - k * .27), 0, 6.2832); ctx.fillStyle = k === 0 ? `rgba(${C.sigH},.95)` : `rgba(${C.sig},${.55 - k * .06})`; ctx.fill(); }
      }
      // quỹ đạo + vệ tinh
      for (const rg of rings) {
        const cxr = Math.cos(rg.rx), sxr = Math.sin(rg.rx), czr = Math.cos(rg.rz), szr = Math.sin(rg.rz);
        const at = (th) => { const x = Math.cos(th) * rg.rad, z = Math.sin(th) * rg.rad; const y1 = -z * sxr, z1 = z * cxr; return proj({ x: x * czr - y1 * szr, y: x * szr + y1 * czr, z: z1 }); };
        for (const front of [false, true]) {
          ctx.beginPath(); let on = false;
          for (let k = 0; k <= 140; k++) { const p = at(k / 140 * 6.2832); const hidden = p.z < 0 && p.in < 1; if ((p.z >= 0) !== front || hidden) { on = false; continue; } if (!on) { ctx.moveTo(p.x, p.y); on = true; } else ctx.lineTo(p.x, p.y); }
          ctx.strokeStyle = `rgba(${C.sig},${front ? .55 : .2})`; ctx.lineWidth = rg.w * (front ? 1.2 : .8); ctx.shadowColor = `rgba(${C.sig},.9)`; ctx.shadowBlur = front && !lite ? 8 : 0; ctx.stroke(); ctx.shadowBlur = 0;
        }
        const th0 = rg.ph + t * rg.sp * 6;
        for (let s = 0; s < rg.sat; s++) for (let k = 0; k < (lite ? 1 : 16); k++) {
          const p = at(th0 + s * (6.2832 / rg.sat) - k * .035 * Math.sign(rg.sp)); if (p.z < 0 && p.in < 1) continue;
          ctx.beginPath(); ctx.arc(p.x, p.y, k === 0 ? 3.4 : Math.max(.4, 2.7 - k * .16), 0, 6.2832); ctx.fillStyle = k === 0 ? `rgba(${C.sigH},1)` : `rgba(${C.sig},${.7 - k * .04})`; ctx.shadowColor = `rgba(${C.sig},1)`; ctx.shadowBlur = k === 0 && !lite ? 14 : 0; ctx.fill(); ctx.shadowBlur = 0;
        }
      }
    };
    raf = requestAnimationFrame(frame);
  };
})();
