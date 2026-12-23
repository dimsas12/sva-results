/* Direction A. The night is one canvas of 3,314 dots, one per price compared that night. The scroll position
 * alone decides what every dot does, so scrolling back plays it backwards and nothing runs on a timer.
 * Without canvas, or with "reduce motion" on, the page stays the still list from style.css. */
(function () {
  'use strict';
  var S = window.SVA;
  function $(id) { return document.getElementById(id); }
  function clamp(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
  function ease(v) { return 1 - Math.pow(1 - v, 3); }

  var h1 = $('heroTitle');
  S.onLang(function () { S.splitWords(h1); });
  S.start();

  var night = $('night'), stage = night.querySelector('.stage'), canvas = $('dots'), field = $('field');
  var beats = night.querySelectorAll('.beats li'), names = night.querySelectorAll('.names li'), ticks = night.querySelectorAll('.meter i');
  var ctx = canvas.getContext && canvas.getContext('2d');
  if (!ctx || !window.requestAnimationFrame || S.calm()) return;
  document.documentElement.classList.add('motion');

  var N = 3314, KEPT = 89, BEATS = beats.length;
  var gx = new Float32Array(N), gy = new Float32Array(N), tx = new Float32Array(N), ty = new Float32Array(N);
  var r1 = new Float32Array(N), r2 = new Float32Array(N), kind = new Int8Array(N), row = new Int8Array(N);
  var kept = [], W = 0, H = 0, top = 0, bottom = 0, step = 8, at = -1, cur = 0, goal = 0, inCur = 0, inGoal = 0, raf = 0;

  /* the same 89 survive on every visit */
  (function pick() {
    var seed = 20261221;
    function rnd() { seed = (seed + 0x6D2B79F5) | 0; var t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
    var i, order = [];
    for (i = 0; i < N; i++) { r1[i] = rnd(); r2[i] = rnd(); order.push(i); }
    for (i = N - 1; i > 0; i--) { var j = Math.floor(rnd() * (i + 1)), x = order[i]; order[i] = order[j]; order[j] = x; }
    kept = order.slice(0, KEPT);
    kept.forEach(function (k) { kind[k] = 1; });
  })();

  function layout() {
    var sr = stage.getBoundingClientRect(), fr = field.getBoundingClientRect();
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = sr.width; H = sr.height;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    var fx = fr.left - sr.left, fy = fr.top - sr.top, fw = fr.width, fh = fr.height;
    var cols = Math.ceil(Math.sqrt(N * fw / fh)), rows = Math.ceil(N / cols);
    step = Math.min(fw / cols, fh / rows);
    var ox = fx + (fw - step * (cols - 1)) / 2, oy = fy + (fh - step * (rows - 1)) / 2, i;
    top = oy; bottom = oy + step * (rows - 1);
    for (i = 0; i < N; i++) { gx[i] = ox + (i % cols) * step; gy[i] = oy + Math.floor(i / cols) * step; }

    /* twelve of the 89 go to a name each, top to bottom; the other 77 wait in a strip above the names */
    var list = night.querySelector('.names').getBoundingClientRect(), wide = W >= 900;
    var byY = kept.slice().sort(function (a, b) { return gy[a] - gy[b] || gx[a] - gx[b]; });
    var gap = Math.floor(byY.length / names.length), named = {}, rest = 0;
    for (i = 0; i < names.length; i++) {
      var k = byY[i * gap + (gap >> 1)], r = names[i].getBoundingClientRect();
      named[k] = 1; kind[k] = 2; row[k] = i;
      tx[k] = list.left - sr.left + (wide ? 12 : 8); ty[k] = r.top - sr.top + r.height / 2;
    }
    var per = wide ? 11 : 39, sp = wide ? 9 : Math.min(8, (fw - 8) / per);
    kept.forEach(function (k) {
      if (named[k]) return;
      kind[k] = 1;
      if (wide) { tx[k] = fx + fw - 12 - (rest % per) * sp; ty[k] = list.top - sr.top + 6 + Math.floor(rest / per) * sp; }
      else { tx[k] = fx + 4 + (rest % per) * sp; ty[k] = list.top - sr.top - 26 + Math.floor(rest / per) * sp; }
      rest++;
    });
  }

  /* p runs from 0 to 8: the whole number is the beat, the fraction how far into it */
  function draw(p, enter) {
    var i, a, x, y, r, c, m, base = Math.max(1, step * 0.25);
    ctx.clearRect(0, 0, W, H);
    var band = step * 5, scan = top + (p < 1 ? p : 2) * (bottom - top + band * 2) - band;
    ctx.fillStyle = '#7fa8ff';
    for (i = 0; i < N; i++) {
      if (kind[i]) continue;
      c = clamp((p - 1 - r1[i] * 0.26) / 0.18);
      if (c >= 1) continue;
      a = clamp((enter * 1.5 - (gy[i] / H) * 0.9 - r2[i] * 0.3) / 0.12) * (0.34 + r2[i] * 0.36);
      if (a <= 0) continue;
      m = Math.abs(gy[i] - scan) / band; // the reading line that runs down the field while the prices are compared
      if (m < 1) a = Math.min(1, a + (1 - m) * 0.7);
      a *= 1 - c;
      ctx.globalAlpha = a;
      ctx.fillRect(gx[i] - base, gy[i] - base + c * c * 46, base * 2, base * 2);
    }
    for (var j = 0; j < kept.length; j++) {
      i = kept[j];
      var lit = clamp((p - 0.96) / 0.3);
      m = ease(clamp((p - 1.5 - r1[i] * 0.14) / 0.3));
      x = gx[i] + (tx[i] - gx[i]) * m; y = gy[i] + (ty[i] - gy[i]) * m;
      a = clamp((enter * 1.5 - (gy[i] / H) * 0.9 - r2[i] * 0.3) / 0.12) * (0.5 + lit * 0.5);
      r = base + lit * (1.6 - base * 0.3);
      ctx.fillStyle = lit > 0.5 ? '#fff' : '#7fa8ff';
      if (kind[i] === 1) {
        a *= 1 - 0.55 * m;
        a *= 1 - clamp((p - 6 - r1[i] * 0.2) / 0.2);
        r *= 1 - 0.25 * m;
      } else {
        var cutAt = +names[row[i]].getAttribute('data-cut');
        r += m * (W >= 900 ? 3 : 2);
        if (cutAt) {
          c = clamp((p - cutAt - 0.1) / 0.2);
          a *= 1 - 0.8 * c; r *= 1 - 0.45 * c;
        } else {
          var sent = ease(clamp((p - 6) / 0.3)), won = ease(clamp((p - 7) / 0.3));
          if (sent > 0) {
            ctx.globalAlpha = 0.9 * sent * (1 - won);
            ctx.strokeStyle = '#08f'; ctx.lineWidth = 2;
            ctx.beginPath(); ctx.arc(x, y, r + 3 + 5 * sent, 0, 6.2832); ctx.stroke();
          }
          if (won > 0) ctx.fillStyle = '#1fd05f';
        }
      }
      if (a <= 0.01) continue;
      ctx.globalAlpha = a;
      ctx.beginPath(); ctx.arc(x, y, r, 0, 6.2832); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function setBeat(b, p) {
    if (b !== at) {
      var was = at;
      at = b;
      Array.prototype.forEach.call(beats, function (li, k) { li.className = k === b ? 'now' : k < b ? 'past' : ''; });
      Array.prototype.forEach.call(ticks, function (t, k) { t.className = k <= b ? 'on' : ''; });
      stage.classList.toggle('done', b >= BEATS - 2);
      stage.classList.toggle('won', b === BEATS - 1);
      var n = beats[b].querySelector('[data-count]');
      if (n) { n.shown = was < 0 ? 0 : b === 0 ? 89 : b === 1 ? 3314 : 89; S.roll(n, [3314, 89, 0, 0, 0, 0, 2][b], 900); }
    }
    stage.classList.toggle('named', p >= 1.62);
    Array.prototype.forEach.call(names, function (li) {
      var c = +li.getAttribute('data-cut');
      if (c) li.classList.toggle('cut', p >= c + 0.12);
    });
  }

  function frame() {
    raf = 0;
    cur += (goal - cur) * 0.2; inCur += (inGoal - inCur) * 0.12;
    if (Math.abs(goal - cur) < 0.002) cur = goal;
    if (Math.abs(inGoal - inCur) < 0.002) inCur = inGoal;
    setBeat(Math.min(BEATS - 1, Math.floor(cur)), cur);
    draw(cur, inCur);
    if (cur !== goal || inCur !== inGoal) raf = requestAnimationFrame(frame);
  }
  function read() {
    var r = night.getBoundingClientRect(), vh = window.innerHeight, room = r.height - vh;
    if (r.top > vh || r.bottom < 0) return;
    goal = clamp(-r.top / room) * (BEATS - 0.001);
    inGoal = clamp(1 - r.top / vh);
    if (!raf) raf = requestAnimationFrame(frame);
  }

  var lastW = 0;
  function resize() {
    if (window.innerWidth === lastW && W) return; // phones fire resize when the address bar hides
    lastW = window.innerWidth;
    layout(); read(); draw(cur, inCur);
  }
  window.addEventListener('scroll', read, { passive: true });
  window.addEventListener('resize', resize);
  S.onLang(function () { requestAnimationFrame(function () { lastW = 0; resize(); }); });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { lastW = 0; resize(); });
  resize();

  /* phones: one tap moves one beat on, the last tap leaves the scene */
  var aim = 0, tapped = 0;
  $('nightNext').addEventListener('click', function () {
    var now = Date.now();
    aim = (now - tapped < 900 ? aim : Math.max(at, 0)) + 1;
    tapped = now;
    var top = night.getBoundingClientRect().top + window.pageYOffset, room = night.offsetHeight - window.innerHeight;
    window.scrollTo({ top: aim < BEATS ? top + (aim + 0.75) / BEATS * room : top + night.offsetHeight - 64, behavior: 'smooth' });
  });
})();
