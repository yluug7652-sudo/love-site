// «Немного магии» (v2.4): спиральный тоннель из слов, который собирается в объёмное 3D-сердце. Перенесено без изменений.
/* «Немного магии»: спиральный тоннель из фраз «Я люблю тебя» / «I love you».
   По нажатию слова слетаются в объёмное сердце, которое можно вращать. */
(() => {
  const host = document.getElementById('heart-universe');
  const miniCanvas = document.getElementById('heart-universe-canvas');
  if (!host || !miniCanvas || !miniCanvas.getContext) return;

  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const touch = matchMedia('(hover: none)').matches;
  const TAU = Math.PI * 2;
  const rnd = (a, b) => a + Math.random() * (b - a);
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

  const PHRASES = ['Я люблю тебя', 'I love you'];
  const COLORS = ['#ff2d4f', '#ff4562', '#ff7088', '#ffb0bd'];
  const COLOR_WEIGHTS = [.38, .3, .2, .12];
  const FONT_PX = 44, PAD = 14;
  const NEAR = .3, FAR = 14, TWIST = .42, SPIN = .22;
  const HEART_SCALE = 1.32, HEART_DIST = 3.6, FORM_TIME = 1.7;
  const HINTS = {
    start: touch ? 'Коснись экрана, чтобы начать путешествие' : 'Нажми на экран, чтобы начать путешествие',
    drag: touch ? 'Потяни экран, чтобы вращать сердце' : 'Потяни мышью, чтобы вращать сердце'
  };

  // Слова заранее рисуются в маленькие холсты, чтобы кадр состоял только из drawImage.
  let sprites = [];
  function buildSprites() {
    sprites = PHRASES.map(text => COLORS.map(color => {
      const c = document.createElement('canvas'), g = c.getContext('2d');
      const font = `700 ${FONT_PX}px Manrope, "Segoe UI", system-ui, sans-serif`;
      g.font = font;
      c.width = Math.ceil(g.measureText(text).width) + PAD * 2;
      c.height = FONT_PX + PAD * 2;
      g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = color;
      g.shadowColor = 'rgba(255,30,70,.95)'; g.shadowBlur = 12;
      g.fillText(text, c.width / 2, c.height / 2 + 2);
      g.shadowBlur = 0;
      g.fillText(text, c.width / 2, c.height / 2 + 2);
      return c;
    }));
  }
  buildSprites();
  if (document.fonts && document.fonts.load) {
    Promise.all([document.fonts.load(`700 ${FONT_PX}px Manrope`, 'Я люблю тебя I love you'), document.fonts.ready])
      .then(() => { buildSprites(); kick(); }).catch(() => {});
  }

  function pickColor() {
    let r = Math.random();
    for (let i = 0; i < COLOR_WEIGHTS.length; i++) { r -= COLOR_WEIGHTS[i]; if (r <= 0) return i; }
    return 0;
  }

  // Классическое неявное уравнение 3D-сердца: точки внутри и у поверхности.
  const heartF = (x, y, z) => { const a = x * x + 2.25 * y * y + z * z - 1; return a * a * a - x * x * z * z * z - .1125 * y * y * z * z * z; };
  function heartPoint() {
    for (;;) {
      const x = rnd(-1.25, 1.25), y = rnd(-.85, .85), z = rnd(-1.15, 1.3);
      if (heartF(x, y, z) > 0) continue;
      const shell = heartF(x * 1.06, y * 1.06, z * 1.06) > 0;
      if (!shell && Math.random() > .14) continue;
      const zn = z - .32 * Math.exp(-x * x * 9) * Math.max(0, z - .15); // глубже ямка между половинками
      return { x, y: -(zn - .12), z: y };
    }
  }

  function createScene(canvas, opt) {
    const ctx = canvas.getContext('2d');
    let w = 1, h = 1, f = 1;
    const words = Array.from({ length: opt.count }, (_, i) => {
      const p = heartPoint();
      return { t: i % 2, c: pickColor(), arm: i % 2, th: rnd(-.75, .75), r: rnd(.8, 1.3), z: rnd(NEAR, FAR),
        s: rnd(.1, .14), hs: rnd(.042, .072), hx: p.x, hy: p.y, hz: p.z, d: 0, sw: rnd(1.6, 3.4), p0: null };
    });
    const stars = Array.from({ length: opt.stars }, () => ({ x: Math.random(), y: Math.random(), r: rnd(.4, 1.4), p: rnd(0, TAU), s: rnd(.6, 1.8) }));
    const st = { phase: 'vortex', time: 0, formT: 0, yaw: 0, pitch: -.08, vYaw: 0, vPitch: 0, dragging: false, pulse: 0, idle: 9 };

    function resize() {
      const r = canvas.getBoundingClientRect(), dpr = Math.min(devicePixelRatio || 1, 2);
      w = Math.max(1, r.width); h = Math.max(1, r.height);
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      f = Math.min(w * 1.05, h * .85);
    }

    function vortexPos(q) {
      const a = q.arm * Math.PI + q.th + q.z * TWIST + st.time * SPIN;
      return [Math.cos(a) * q.r, Math.sin(a) * q.r, q.z];
    }
    function vortexAlpha(z) { return .92 * clamp((FAR - z) / 2.5, 0, 1) * clamp((z - NEAR) / .6, 0, 1); }

    function heartPos(q, beat) {
      const k = HEART_SCALE * (1 + beat);
      let x = q.hx * k, y = q.hy * k, z = q.hz * k;
      const cy = Math.cos(st.yaw), sy = Math.sin(st.yaw);
      const x1 = x * cy + z * sy; z = -x * sy + z * cy; x = x1;
      const cp = Math.cos(st.pitch), sp = Math.sin(st.pitch);
      const y1 = y * cp - z * sp; z = y * sp + z * cp; y = y1;
      return [x, y, z + HEART_DIST];
    }
    function heartAlpha(z) { return .4 + .6 * clamp(1 - ((z - HEART_DIST) / (HEART_SCALE * 1.3) + 1) / 2, 0, 1); }

    function drawWord(q, x, y, z, size, alpha) {
      if (z < .08 || alpha <= .02) return;
      const sc = f / z, px = Math.min(size * sc, opt.maxPx);
      if (px < 1.1) return;
      const sp = sprites[q.t][q.c], k = px / FONT_PX, dw = sp.width * k, dh = sp.height * k;
      const sx = w / 2 + x * sc - dw / 2, sy = h / 2 + y * sc - dh / 2;
      if (sx > w || sy > h || sx + dw < 0 || sy + dh < 0) return;
      ctx.globalAlpha = alpha > 1 ? 1 : alpha;
      ctx.drawImage(sp, sx, sy, dw, dh);
    }

    function frame(dt) {
      st.time += dt;
      const T = st.time;
      st.pulse = Math.max(0, st.pulse - dt * 1.4);
      const beat = (reduce ? 0 : Math.pow(Math.max(0, Math.sin(T * 2.4)), 6) * .05 + Math.pow(Math.max(0, Math.sin(T * 2.4 - .55)), 8) * .03) + st.pulse * .14;

      if (st.phase === 'forming') {
        st.formT += dt;
        if (st.formT > FORM_TIME + 1) { st.phase = 'heart'; opt.onPhase && opt.onPhase('heart'); }
      }
      if (st.phase !== 'vortex' && !st.dragging) {
        // После броска сердце докручивается по инерции, затем мягко покачивается анфас.
        st.idle += dt;
        st.yaw += st.vYaw * dt;
        st.pitch = clamp(st.pitch + st.vPitch * dt, -1.1, 1.1);
        st.vYaw *= Math.pow(.12, dt); st.vPitch *= Math.pow(.04, dt);
        if (st.idle > 1.8 && !reduce) {
          const k = Math.min(1, dt * .9 * Math.min(1, (st.idle - 1.8) / 2));
          st.yaw += (Math.round(st.yaw / TAU) * TAU + Math.sin(T * .55) * .55 - st.yaw) * k;
          st.pitch += (-.08 + Math.sin(T * .4) * .08 - st.pitch) * k;
        }
      }

      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
      ctx.clearRect(0, 0, w, h);
      ctx.globalCompositeOperation = 'lighter';

      for (const s of stars) {
        ctx.globalAlpha = .25 + .45 * (Math.sin(T * s.s + s.p) + 1) / 2;
        ctx.fillStyle = '#ff8fa3';
        ctx.beginPath(); ctx.arc(s.x * w, s.y * h, s.r, 0, TAU); ctx.fill();
      }

      let formed = 0;
      if (st.phase === 'vortex') {
        const speed = reduce ? 0 : opt.speed;
        for (const q of words) {
          q.z -= speed * dt;
          if (q.z < NEAR) { q.z += FAR - NEAR; q.th = rnd(-.75, .75); }
          const p = vortexPos(q);
          drawWord(q, p[0], p[1], p[2], q.s, vortexAlpha(q.z));
        }
      } else {
        formed = st.phase === 'heart' ? 1 : clamp((st.formT - .6) / FORM_TIME, 0, 1);
        // Светящееся ядро сердца, пульсирует вместе с ним.
        const R = f * HEART_SCALE * 1.15 / HEART_DIST * (1 + beat);
        const g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, R);
        g.addColorStop(0, 'rgba(255,80,110,.5)'); g.addColorStop(.35, 'rgba(217,4,41,.22)'); g.addColorStop(1, 'rgba(217,4,41,0)');
        ctx.globalAlpha = formed * (.7 + beat * 4);
        ctx.fillStyle = g; ctx.fillRect(w / 2 - R, h / 2 - R, R * 2, R * 2);

        for (const q of words) {
          const H = heartPos(q, beat);
          const e = st.phase === 'heart' ? 1 : ease(clamp((st.formT - q.d) / FORM_TIME, 0, 1));
          if (e >= 1) { drawWord(q, H[0], H[1], H[2], q.hs, heartAlpha(H[2])); continue; }
          const P = q.p0;
          let x = P[0] + (H[0] - P[0]) * e, y = P[1] + (H[1] - P[1]) * e;
          const z = P[2] + (H[2] - P[2]) * e;
          const a = (1 - e) * q.sw, ca = Math.cos(a), sa = Math.sin(a);
          const x1 = x * ca - y * sa; y = x * sa + y * ca; x = x1;
          drawWord(q, x, y, z, q.s + (q.hs - q.s) * e, vortexAlpha(P[2]) * (1 - e) + heartAlpha(H[2]) * e);
        }
      }
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
    }

    return {
      resize, frame,
      get phase() { return st.phase; },
      form(instant) {
        if (st.phase !== 'vortex') return;
        for (const q of words) { q.p0 = vortexPos(q); q.d = clamp(q.z / FAR, 0, 1) * .75 + rnd(0, .3); }
        st.phase = 'forming'; st.formT = instant ? 99 : 0; st.yaw = -.6; st.pitch = -.08; st.vYaw = .9; st.vPitch = 0; st.idle = 0;
        opt.onPhase && opt.onPhase('forming');
      },
      reset() {
        st.phase = 'vortex'; st.formT = 0; st.time = 0;
        for (const q of words) { q.z = rnd(NEAR, FAR); q.p0 = null; }
        opt.onPhase && opt.onPhase('vortex');
      },
      drag(on) { st.dragging = on; st.idle = 0; if (on) { st.vYaw = 0; st.vPitch = 0; } },
      rotate(dx, dy) {
        st.yaw += dx * .008; st.pitch = clamp(st.pitch + dy * .006, -1.1, 1.1);
        st.vYaw = dx * .45; st.vPitch = dy * .3; st.idle = 0;
      },
      pulse() { st.pulse = 1; }
    };
  }

  // Маленький тоннель в карточке на главной.
  const mini = createScene(miniCanvas, { count: 240, stars: 34, speed: 1.1, maxPx: 40 });
  let big = null, ov = null, cv = null, hint = null, again = null, xBtn = null;
  let open = false, inView = true, raf = 0, last = 0, closeTimer = 0;

  function loop(now) {
    raf = 0;
    const dt = last ? Math.min(.05, (now - last) / 1000) : 1 / 60;
    last = now;
    let keep = false;
    if (open && big) { big.frame(dt); keep = true; }
    else if (inView && !document.hidden) { mini.frame(reduce ? 0 : dt); keep = !reduce; }
    if (keep) raf = requestAnimationFrame(loop); else last = 0;
  }
  function kick() { if (!raf) { last = 0; raf = requestAnimationFrame(loop); } }

  new ResizeObserver(() => { mini.resize(); kick(); }).observe(miniCanvas);
  mini.resize();
  if ('IntersectionObserver' in window) new IntersectionObserver(es => { inView = es[es.length - 1].isIntersecting; kick(); }).observe(host);
  document.addEventListener('visibilitychange', kick);

  function setHint(text) {
    if (!text) { hint.classList.add('off'); return; }
    hint.textContent = text; hint.classList.remove('off');
  }

  function buildOverlay() {
    ov = document.createElement('div');
    ov.className = 'magic-ov'; ov.hidden = true;
    ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true'); ov.setAttribute('aria-label', 'Немного магии для тебя');
    ov.innerHTML = '<canvas aria-hidden="true"></canvas><button type="button" class="magic-again" hidden>↺ Ещё раз</button><button type="button" class="magic-x" aria-label="Закрыть">✕</button><p class="magic-hint" aria-live="polite"></p>';
    document.body.appendChild(ov);
    cv = ov.querySelector('canvas'); hint = ov.querySelector('.magic-hint');
    again = ov.querySelector('.magic-again'); xBtn = ov.querySelector('.magic-x');
    const count = innerWidth * innerHeight > 500000 ? 720 : 500;
    big = createScene(cv, { count, stars: 90, speed: 1.6, maxPx: 96, onPhase(p) {
      ov.classList.toggle('heart', p !== 'vortex');
      again.hidden = p !== 'heart';
      setHint(p === 'vortex' ? HINTS.start : p === 'heart' ? HINTS.drag : '');
    } });
    new ResizeObserver(() => { big.resize(); }).observe(cv);

    let down = null;
    cv.addEventListener('pointerdown', e => {
      down = { x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY, t: performance.now(), moved: 0 };
      try { cv.setPointerCapture(e.pointerId); } catch (err) {}
      if (big.phase !== 'vortex') { big.drag(true); cv.classList.add('drag'); }
    });
    cv.addEventListener('pointermove', e => {
      if (!down) return;
      const dx = e.clientX - down.lx, dy = e.clientY - down.ly;
      down.lx = e.clientX; down.ly = e.clientY; down.moved += Math.abs(dx) + Math.abs(dy);
      if (big.phase !== 'vortex') { big.rotate(dx, dy); if (big.phase === 'heart' && down.moved > 8) setHint(''); }
    });
    const release = (e, cancelled) => {
      if (!down) return;
      const tap = !cancelled && down.moved < 8 && performance.now() - down.t < 500;
      down = null; big.drag(false); cv.classList.remove('drag');
      if (tap) { if (big.phase === 'vortex') big.form(reduce); else big.pulse(); }
    };
    cv.addEventListener('pointerup', e => release(e, false));
    cv.addEventListener('pointercancel', e => release(e, true));
    xBtn.addEventListener('click', closeMagic);
    again.addEventListener('click', () => { big.reset(); ov.focus({ preventScroll: true }); });
    document.addEventListener('keydown', e => {
      if (!open || !ov.classList.contains('on')) return;
      if (e.key === 'Escape') { e.preventDefault(); closeMagic(); }
      else if ((e.key === 'Enter' || e.key === ' ') && (e.target === ov || e.target === document.body)) { e.preventDefault(); if (big.phase === 'vortex') big.form(reduce); else big.pulse(); }
      else if (e.key.startsWith('Arrow') && big.phase !== 'vortex') {
        e.preventDefault();
        const dx = e.key === 'ArrowLeft' ? -24 : e.key === 'ArrowRight' ? 24 : 0, dy = e.key === 'ArrowUp' ? -24 : e.key === 'ArrowDown' ? 24 : 0;
        big.rotate(dx, dy);
      } else if (e.key === 'Tab') {
        const items = [again, xBtn].filter(b => !b.hidden);
        const i = items.indexOf(document.activeElement);
        e.preventDefault();
        items[(i + (e.shiftKey ? items.length - 1 : 1)) % items.length].focus();
      }
    });
    ov.tabIndex = -1;
  }

  function openMagic() {
    if (!ov) buildOverlay();
    clearTimeout(closeTimer);
    ov.hidden = false; open = true;
    document.documentElement.classList.add('magic-lock');
    big.resize(); big.reset();
    requestAnimationFrame(() => ov.classList.add('on'));
    ov.focus({ preventScroll: true });
    kick();
  }
  function closeMagic() {
    if (!ov || !open) return;
    clearTimeout(closeTimer);
    ov.classList.remove('on');
    document.documentElement.classList.remove('magic-lock');
    closeTimer = setTimeout(() => { ov.hidden = true; open = false; kick(); host.focus({ preventScroll: true }); }, 450);
  }

  host.addEventListener('click', openMagic);
  host.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openMagic(); } });
  window.addEventListener('pagehide', () => cancelAnimationFrame(raf), { once: true });
  kick();
})();
