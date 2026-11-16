/* Quả cầu trái đất xoay + quỹ đạo + tín hiệu sáng. Dark: tín hiệu đỏ. Light: ánh vàng nhạt (theo theme color). Canvas 2D, tự dừng khi rời trang / tab ẩn. */
(function () {
  const rnd = (seed) => () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  const R = rnd(20261117);
  // "lục địa" giả lập: nhiễu giá trị trên mặt cầu
  const land = (x, y, z) => Math.sin(x * 3.1 + 1.3) * Math.cos(y * 2.4 - .6) + Math.sin(z * 3.7 + y * 1.9) * .8 + Math.cos(x * 5.2 - z * 4.1) * .45 > .25;
  const N = 1500, golden = Math.PI * (3 - Math.sqrt(5));
  const pts = [];
  for (let i = 0; i < N; i++) { const y = 1 - 2 * (i + .5) / N, r = Math.sqrt(1 - y * y), th = i * golden; const x = Math.cos(th) * r, z = Math.sin(th) * r; pts.push({ x, y, z, land: land(x, y, z), s: .6 + R() * 1.1 }); }
  const landPts = pts.filter((p) => p.land);
  const cities = Array.from({ length: 24 }, () => { const p = landPts[Math.floor(R() * landPts.length)]; return { x: p.x, y: p.y, z: p.z, ph: R() * 6.28 }; });
  const arcs = Array.from({ length: 14 }, () => { const a = Math.floor(R() * cities.length); let b = Math.floor(R() * cities.length); if (b === a) b = (a + 7) % cities.length; return { a, b, sp: .00008 + R() * .00012, ph: R() }; });
  const rings = [
    { rx: .42, rz: -.2, rad: 1.22, sp: .00032, ph: 0, w: 1.2 }, { rx: 1.0, rz: .5, rad: 1.4, sp: -.00024, ph: 2, w: 1 }, { rx: -.5, rz: 1.1, rad: 1.3, sp: .00028, ph: 4, w: 1.1 },
  ];
  const slerp = (a, b, t, lift) => { const d = Math.max(-1, Math.min(1, a.x * b.x + a.y * b.y + a.z * b.z)), om = Math.acos(d), so = Math.sin(om) || 1; const k1 = Math.sin((1 - t) * om) / so, k2 = Math.sin(t * om) / so; const h = 1 + Math.sin(Math.PI * t) * lift; return { x: (a.x * k1 + b.x * k2) * h, y: (a.y * k1 + b.y * k2) * h, z: (a.z * k1 + b.z * k2) * h }; };

  window.__startGlobe = function (canvas) {
    if (!canvas || canvas.__g) return; canvas.__g = 1;
    const ctx = canvas.getContext('2d'); let W = 0, H = 0, dpr = 1, raf = 0, t0 = performance.now(), visible = true;
    const size = () => { const b = canvas.getBoundingClientRect(); dpr = Math.min(2, window.devicePixelRatio || 1); W = b.width; H = b.height; canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); };
    size(); const ro = window.ResizeObserver ? new ResizeObserver(size) : null; ro && ro.observe(canvas);
    const io = window.IntersectionObserver ? new IntersectionObserver((e) => { visible = e[0].isIntersecting; }) : null; io && io.observe(canvas);
    const tilt = .38, ct = Math.cos(tilt), st = Math.sin(tilt);
    const frame = (now) => {
      if (!canvas.isConnected) { ro && ro.disconnect(); io && io.disconnect(); return; }
      raf = requestAnimationFrame(frame); if (!visible || document.hidden) return;
      const lite = document.documentElement.classList.contains('lite');
      const dark = document.documentElement.dataset.theme === 'dark';
      const t = now - t0, rot = t * .00011; const cr = Math.cos(rot), sr = Math.sin(rot);
      // màu theo theme
      const C = dark ? { dot: '255,74,98', dotB: '120,20,40', glow: '224,36,66', sig: '255,90,110', sigH: '255,225,230', body0: 'rgba(140,18,44,.62)', body1: 'rgba(12,2,6,.95)', rim: 'rgba(255,60,90,' }
        : { dot: '176,120,20', dotB: '214,180,110', glow: '236,190,80', sig: '224,160,30', sigH: '255,240,190', body0: 'rgba(255,238,185,.95)', body1: 'rgba(235,205,140,.55)', rim: 'rgba(214,160,40,' };
      ctx.clearRect(0, 0, W, H);
      const R0 = Math.min(W * .3, H * .5), cx = W / 2, cy = H * .5;
      // chuyển đổi: xoay Y rồi nghiêng X
      const proj = (p, k = 1) => { const x1 = p.x * cr + p.z * sr, z1 = -p.x * sr + p.z * cr, y1 = p.y; const y2 = y1 * ct - z1 * st, z2 = y1 * st + z1 * ct; return { x: cx + x1 * R0 * k, y: cy - y2 * R0 * k, z: z2, in: x1 * x1 + y2 * y2 }; };
      // quầng sáng + thân cầu
      const g = ctx.createRadialGradient(cx, cy, R0 * .5, cx, cy, R0 * 1.3); g.addColorStop(0, `rgba(${C.glow},${dark ? .34 : .5})`); g.addColorStop(1, `rgba(${C.glow},0)`);
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      const b = ctx.createRadialGradient(cx - R0 * .3, cy - R0 * .35, R0 * .1, cx, cy, R0); b.addColorStop(0, C.body0); b.addColorStop(1, C.body1);
      ctx.beginPath(); ctx.arc(cx, cy, R0, 0, 6.2832); ctx.fillStyle = b; ctx.fill();
      ctx.lineWidth = 1.4; ctx.strokeStyle = C.rim + '.55)'; ctx.stroke();
      // chấm lục địa
      const step = lite ? 3 : 1;
      for (let i = 0; i < pts.length; i += step) {
        const p = pts[i]; const q = proj(p); const a = q.z > 0 ? .4 + q.z * .6 : .07;
        if (!p.land) { if (q.z > 0 && i % 4 === 0) { ctx.fillStyle = `rgba(${C.dotB},${.12 + q.z * .15})`; ctx.fillRect(q.x, q.y, 1, 1); } continue; }
        ctx.fillStyle = `rgba(${C.dot},${a})`; const s = p.s * (q.z > 0 ? 1.2 + q.z * .9 : .6) + .3; ctx.fillRect(q.x - s / 2, q.y - s / 2, s, s);
      }
      // thành phố nhấp nháy
      for (const c of cities) {
        const q = proj(c); if (q.z < .05) continue; const pulse = .5 + .5 * Math.sin(t * .003 + c.ph);
        ctx.beginPath(); ctx.arc(q.x, q.y, 1.8 + pulse * 1.6, 0, 6.2832); ctx.fillStyle = `rgba(${C.sig},${.55 + pulse * .4})`; ctx.shadowColor = `rgba(${C.sig},1)`; ctx.shadowBlur = lite ? 0 : 10; ctx.fill(); ctx.shadowBlur = 0;
        if (!lite) { ctx.beginPath(); ctx.arc(q.x, q.y, 4 + pulse * 10, 0, 6.2832); ctx.strokeStyle = `rgba(${C.sig},${.28 * (1 - pulse)})`; ctx.lineWidth = 1; ctx.stroke(); }
      }
      // cung nối + tín hiệu chạy
      for (const A of arcs) {
        const a = cities[A.a], bb = cities[A.b]; ctx.beginPath(); let started = false, last = null;
        for (let k = 0; k <= 26; k++) { const p = proj(slerp(a, bb, k / 26, .28)); if (p.z < 0 && p.in < 1) { started = false; continue; } if (!started) { ctx.moveTo(p.x, p.y); started = true; } else ctx.lineTo(p.x, p.y); last = p; }
        ctx.strokeStyle = `rgba(${C.sig},.2)`; ctx.lineWidth = 1; ctx.stroke();
        const tt = ((t * A.sp * 3 + A.ph) % 1), head = proj(slerp(a, bb, tt, .28));
        if (!(head.z < 0 && head.in < 1)) for (let k = 0; k < (lite ? 1 : 7); k++) { const pp = proj(slerp(a, bb, Math.max(0, tt - k * .014), .28)); ctx.beginPath(); ctx.arc(pp.x, pp.y, Math.max(.5, 2.4 - k * .3), 0, 6.2832); ctx.fillStyle = k === 0 ? `rgba(${C.sigH},.95)` : `rgba(${C.sig},${.55 - k * .07})`; ctx.fill(); }
      }
      // quỹ đạo + tín hiệu sáng quanh cầu
      for (const rg of rings) {
        const cxr = Math.cos(rg.rx), sxr = Math.sin(rg.rx), czr = Math.cos(rg.rz), szr = Math.sin(rg.rz);
        const at = (th) => { let x = Math.cos(th) * rg.rad, y = 0, z = Math.sin(th) * rg.rad; let y1 = y * cxr - z * sxr, z1 = y * sxr + z * cxr; let x2 = x * czr - y1 * szr, y2 = x * szr + y1 * czr; return proj({ x: x2, y: y2, z: z1 }); };
        for (const front of [false, true]) {
          ctx.beginPath(); let on = false;
          for (let k = 0; k <= 120; k++) { const p = at(k / 120 * 6.2832); const hidden = p.z < 0 && p.in < 1; const isFront = p.z >= 0; if (isFront !== front || hidden) { on = false; continue; } if (!on) { ctx.moveTo(p.x, p.y); on = true; } else ctx.lineTo(p.x, p.y); }
          ctx.strokeStyle = `rgba(${C.sig},${front ? .55 : .2})`; ctx.lineWidth = rg.w * (front ? 1.2 : .8); ctx.shadowColor = `rgba(${C.sig},.9)`; ctx.shadowBlur = front && !lite ? 8 : 0; ctx.stroke(); ctx.shadowBlur = 0;
        }
        const th0 = rg.ph + t * rg.sp * 6;
        for (let s = 0; s < 2; s++) for (let k = 0; k < (lite ? 1 : 14); k++) {
          const p = at(th0 + s * 3.1416 - k * .035 * Math.sign(rg.sp)); if (p.z < 0 && p.in < 1) continue;
          ctx.beginPath(); ctx.arc(p.x, p.y, k === 0 ? 3.2 : Math.max(.4, 2.6 - k * .17), 0, 6.2832); ctx.fillStyle = k === 0 ? `rgba(${C.sigH},1)` : `rgba(${C.sig},${.7 - k * .045})`; ctx.shadowColor = `rgba(${C.sig},1)`; ctx.shadowBlur = k === 0 && !lite ? 14 : 0; ctx.fill(); ctx.shadowBlur = 0;
        }
      }
    };
    raf = requestAnimationFrame(frame);
  };
})();
