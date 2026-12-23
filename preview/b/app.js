/* Direction B. Nothing is tied to the scroll position: each chapter plays once when it comes on screen,
 * and the bar under the header shows how many are left at the chapter being read.
 * Without IntersectionObserver, or with "reduce motion" on, the page is the still version from style.css. */
(function () {
  'use strict';
  var S = window.SVA;
  function $(id) { return document.getElementById(id); }
  function clamp(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }

  var h1 = $('heroTitle');
  S.onLang(function () {
    S.splitWords(h1);
    S.each('[data-odds]', function (n) { n.textContent = S.num(+n.getAttribute('data-odds'), 2); });
  });
  S.start();

  /* ---------- the two dot fields: 3,314 prices, then the 89 that got past the numbers ---------- */
  var N = 3314, KEPT = 89, r1 = new Float32Array(N), kept = new Uint8Array(N);
  (function () {
    var seed = 20261221, order = [], i;
    function rnd() { seed = (seed + 0x6D2B79F5) | 0; var t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
    for (i = 0; i < N; i++) { r1[i] = rnd(); order.push(i); }
    for (i = N - 1; i > 0; i--) { var j = Math.floor(rnd() * (i + 1)), x = order[i]; order[i] = order[j]; order[j] = x; }
    for (i = 0; i < KEPT; i++) kept[order[i]] = 1;
  })();

  /* t: 0 to 1, how far the entrance has played */
  function paint(canvas, t) {
    var ctx = canvas.getContext && canvas.getContext('2d');
    if (!ctx) return;
    var w = canvas.clientWidth, h = canvas.clientHeight, dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (canvas.width !== Math.round(w * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    var cols = Math.ceil(Math.sqrt(N * w / h)), rows = Math.ceil(N / cols), step = Math.min(w / cols, h / rows);
    var ox = (w - step * (cols - 1)) / 2, oy = (h - step * (rows - 1)) / 2, r = Math.max(1, step * 0.27);
    var only = canvas.getAttribute('data-mode') === 'kept', i, x, y, a;
    for (i = 0; i < N; i++) {
      x = ox + (i % cols) * step; y = oy + Math.floor(i / cols) * step;
      if (only) {
        /* all of them first, then everything but the 89 falls back */
        a = kept[i] ? 1 : 0.55 - 0.45 * clamp((t * 1.5 - r1[i] * 0.5) / 0.3);
        if (kept[i]) {
          var g = clamp((t * 1.5 - 0.5 - r1[i] * 0.4) / 0.3), R = r + g * 2.2;
          ctx.globalAlpha = 1; ctx.fillStyle = '#fff';
          ctx.beginPath(); ctx.arc(x, y, R, 0, 6.2832); ctx.fill();
          continue;
        }
      } else {
        a = clamp((t * 1.6 - (x / w) * 0.5 - (y / h) * 0.5 - r1[i] * 0.2) / 0.1) * (0.4 + r1[i] * 0.5);
      }
      if (a <= 0) continue;
      ctx.globalAlpha = a; ctx.fillStyle = '#7fa8ff';
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
    ctx.globalAlpha = 1;
  }
  function play(canvas, ms) {
    var t0 = null;
    requestAnimationFrame(function step(ts) {
      if (t0 === null) t0 = ts;
      var t = Math.min(1, (ts - t0) / ms);
      canvas.t = t; paint(canvas, t);
      if (t < 1) requestAnimationFrame(step);
    });
  }
  var fields = document.querySelectorAll('canvas.dots');
  function still() { S.each('canvas.dots', function (c) { paint(c, c.t === undefined ? 1 : c.t); }); }

  var moving = !S.calm() && 'IntersectionObserver' in window && !!window.requestAnimationFrame;
  var lastW = 0;
  window.addEventListener('resize', function () { if (window.innerWidth !== lastW) { lastW = window.innerWidth; still(); } });
  if (!moving) { still(); return; }
  document.documentElement.classList.add('js');
  S.each('canvas.dots', function (c) { c.t = 0; });

  /* ---------- chapters ---------- */
  var night = $('night'), railNum = $('railNum'), railBar = $('railBar');
  var seen = new IntersectionObserver(function (entries) {
    entries.forEach(function (e) {
      if (!e.isIntersecting) return;
      var ch = e.target;
      seen.unobserve(ch);
      ch.classList.add('in');
      var n = ch.querySelector('strong[data-count]'), c = ch.querySelector('canvas');
      if (n) { n.shown = +ch.getAttribute('data-left') === 3314 ? 0 : +ch.getAttribute('data-left') === 89 ? 3314 : 89; S.roll(n, +ch.getAttribute('data-left'), 1300); }
      if (c) play(c, c.getAttribute('data-mode') === 'kept' ? 2200 : 1500);
      if (ch.classList.contains('won')) night.classList.add('is-won');
    });
  }, { threshold: 0.3 });
  S.each('.ch', function (ch) { seen.observe(ch); });

  var left = 3314;
  function rail(n) {
    if (n === left) return;
    left = n;
    railNum.shown = +railNum.getAttribute('data-count');
    S.roll(railNum, n, 700);
    railBar.style.transform = 'scaleX(' + (Math.log(n) / Math.log(3314)).toFixed(3) + ')';
  }
  var reading = new IntersectionObserver(function (entries) {
    entries.forEach(function (e) { if (e.isIntersecting) rail(+e.target.getAttribute('data-left')); });
  }, { rootMargin: '-35% 0px -60% 0px' });
  S.each('.ch', function (ch) { reading.observe(ch); });
  railNum.shown = 3314;
})();
