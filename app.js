/* SVA CONSULT site: home and one page per sport. Vanilla JS, no dependencies, no cookies, no trackers.
 * Texts: i18n.js. The only data it loads is singles.json. The 3D layer is scene.js: this file starts it and tells it
 * where the night is; when it is not running, the night is drawn here in 2D. */
(function () {
  'use strict';

  var I = window.I18N, cfg = window.SITE_CONFIG || {};
  var LANGS = ['el', 'en'];
  var STORE_KEY = 'sva_lang';
  var MODE_KEY = 'sva_3d';      // '1' the visitor asked for the 3D page, '0' for the regular one
  var STAKES = [0.5, 0.8, 1]; // % of the bankroll
  var KIND = document.body.getAttribute('data-page');
  var ON_HOME = KIND === 'home';
  var META = 'meta.' + KIND;
  var PAGES = { home: '', nba: 'nba/', europe: 'european-basketball/', football: 'football/' };
  var lang = 'el';
  var singles = [];
  var relayout = function () {}; // set by the night scene: its dots are placed from the size of the texts
  var G = window.SVA3D;          // the 3D layer, if scene.js loaded
  document.documentElement.classList.add('ready'); // the motion in style.css waits for this, so a page whose script failed stays readable

  /* ---------- helpers ---------- */

  function $(id) { return document.getElementById(id); }
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  }
  function clear(n) { while (n.firstChild) n.removeChild(n.firstChild); }
  function each(sel, fn) { Array.prototype.forEach.call(document.querySelectorAll(sel), fn); }

  function t(key, params) {
    var s = I[lang][key];
    if (s === undefined) s = key;
    if (params) Object.keys(params).forEach(function (k) { s = s.split('{' + k + '}').join(params[k]); });
    return s;
  }

  function num(n, d) {
    return new Intl.NumberFormat(I.locales[lang], { minimumFractionDigits: d, maximumFractionDigits: d }).format(n);
  }
  function price(n) {
    return new Intl.NumberFormat(I.locales[lang], { style: 'currency', currency: 'EUR', minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 }).format(n);
  }
  function fmtTime(iso) {
    return new Intl.DateTimeFormat(I.locales[lang], { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Europe/Athens' })
      .format(new Date(iso));
  }
  function fmtWait(min) {
    var h = Math.floor(min / 60), m = Math.floor(min % 60);
    return h ? t('wait.hm', { h: h, m: m }) : t('wait.m', { m: Math.max(m, 1) });
  }
  function sportLabel(name) { return I[lang]['sport.' + name] || name; }
  function safeUrl(u) { return typeof u === 'string' && /^https?:\/\//i.test(u) ? u : ''; }

  function storeGet() { try { return localStorage.getItem(STORE_KEY); } catch (e) { return null; } }
  function storeSet(v) { try { localStorage.setItem(STORE_KEY, v); } catch (e) { /* private mode */ } }
  function modeGet() { try { return localStorage.getItem(MODE_KEY); } catch (e) { return null; } }
  function modeSet(v) { try { localStorage.setItem(MODE_KEY, v); } catch (e) { /* private mode: we ask again next time */ } }

  function rootPath() {
    var m = document.querySelector('meta[name="sva-root"]');
    return m ? m.content : '';
  }

  function detectLang() {
    var q = null;
    try { q = new URLSearchParams(location.search).get('lang'); } catch (e) { /* old browser */ }
    if (q && LANGS.indexOf(q.toLowerCase()) >= 0) return q.toLowerCase();
    var meta = document.querySelector('meta[name="sva-default-lang"]');
    if (meta && LANGS.indexOf(meta.content) >= 0) return meta.content;
    var saved = storeGet();
    if (saved && LANGS.indexOf(saved) >= 0) return saved;
    var nav = (navigator.languages && navigator.languages[0]) || navigator.language || 'el';
    return String(nav).toLowerCase().indexOf('el') === 0 ? 'el' : 'en';
  }

  /* ---------- texts and links ---------- */

  function setLang(l, userChoice) {
    lang = l;
    if (userChoice) {
      storeSet(l);
      try { history.replaceState(null, '', location.pathname + '?lang=' + l + location.hash); } catch (e) { /* ignore */ }
    }
    document.documentElement.lang = lang;
    document.title = t(META + '.title');
    [['m-desc', '.desc'], ['m-ogt', '.title'], ['m-ogd', '.desc'], ['m-twt', '.title'], ['m-twd', '.desc']]
      .forEach(function (x) { $(x[0]).setAttribute('content', t(META + x[1])); });
    each('[data-i18n]', function (n) { n.textContent = t(n.getAttribute('data-i18n')); });
    each('[data-i18n-attr]', function (n) {
      n.getAttribute('data-i18n-attr').split(',').forEach(function (pair) {
        var kv = pair.split(':');
        n.setAttribute(kv[0], t(kv[1]));
      });
    });
    each('[data-lang]', function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-lang') === lang ? 'true' : 'false'); });
    $('privacyNote').textContent = analyticsOn() ? t('footer.analytics') : t('footer.noTrack');
    each('[data-go]', function (a) {
      var go = a.getAttribute('data-go').split('#');
      a.setAttribute('href', (rootPath() + (lang === 'en' ? 'en/' : '') + PAGES[go[0]] || './') + (go[1] ? '#' + go[1] : ''));
    });
    var tg = safeUrl(cfg.telegramUrl), ex = safeUrl(cfg.exclusiveUrl) || tg, contact = safeUrl(cfg.contactUrl);
    each('[data-tg]', function (a) { if (tg) a.href = tg; else a.hidden = true; });
    each('[data-ex]', function (a) { if (ex) a.href = ex; else a.hidden = true; });
    each('[data-contact]', function (a) { if (contact) a.href = contact; else a.hidden = true; });
    renderResponsible();
    each('[data-count]', function (n) { if (!n.counting) n.textContent = num(+n.getAttribute('data-count'), 0); });
    if (ON_HOME) { if (claimIsOld()) dropClaim(); splitWords($('heroTitle')); renderStake(); renderPlans(); requestAnimationFrame(relayout); }
  }

  function renderResponsible() {
    var rg = cfg.responsibleGambling || {};
    var url = safeUrl(rg.supportUrl);
    var hasSupport = !!(rg.supportName || url);
    var hasLine = !!(rg.helplineName || rg.helplineNumber);
    $('rgHelp').hidden = !(hasSupport || hasLine);
    $('rgSupport').hidden = !hasSupport;
    if (hasSupport) {
      var a = $('rgSupportLink');
      a.textContent = rg.supportName || url;
      if (url) a.href = url; else a.removeAttribute('href');
    }
    $('rgHelpline').hidden = !hasLine;
    if (hasLine) $('rgHelplineText').textContent = [rg.helplineName, rg.helplineNumber].filter(Boolean).join(' · ');
  }

  /* ---------- home page ---------- */

  /* The months claim is only shown while config.js says it has been checked. */
  function claimIsOld() { return !cfg.record || new Date().toISOString().slice(0, 10) > cfg.record.goodUntil; }
  function dropClaim() {
    $('months').hidden = true;
    $('monthsNote').hidden = true;
    $('heroTitle').textContent = t('hero.fallback');
  }

  /* the headline: one masked span per word, so each word rises on its own */
  function splitWords(h) {
    var words = h.textContent.split(' ');
    h.setAttribute('aria-label', words.join(' '));
    clear(h);
    words.forEach(function (w, i) {
      var mask = el('span', 'w'), word = el('span', null, w);
      mask.setAttribute('aria-hidden', 'true');
      word.style.setProperty('--i', i);
      mask.appendChild(word);
      if (i) h.appendChild(document.createTextNode(' '));
      h.appendChild(mask);
    });
  }

  /* what a stake is in euros at the visitor's own bankroll: the rows are built once and then only updated,
   * so the bars behind them can glide while the slider moves */
  function renderStake() {
    var range = $('bankRange'), bank = +range.value, box = $('stakeRows'), grid = $('bank');
    $('bankOut').textContent = price(bank);
    range.setAttribute('aria-valuetext', price(bank));
    range.style.setProperty('--p', (bank - range.min) / (range.max - range.min));
    if (!box.firstChild) STAKES.forEach(function () {
      var row = el('div');
      row.appendChild(el('dt'));
      row.appendChild(el('dd'));
      box.appendChild(row);
    });
    STAKES.forEach(function (s, i) {
      var row = box.children[i], euros = Math.round(bank * s) / 100;
      row.firstChild.textContent = t('stake.row', { pct: num(s, 1) + '%' });
      row.lastChild.textContent = price(euros);
      row.style.setProperty('--w', euros / (range.max * STAKES[STAKES.length - 1] / 100));
    });
    /* the bankroll as 100 squares of 1%: the first three are filled as far as each stake goes */
    if (!grid.firstChild) for (var k = 0; k < 100; k++) {
      var cell = el('i');
      if (k < STAKES.length) { cell.className = 's'; cell.style.setProperty('--f', STAKES[k] * 100 + '%'); }
      cell.style.setProperty('--k', k);
      grid.appendChild(cell);
    }
  }

  function renderPlans() {
    each('[data-price]', function (n) { n.textContent = price(+n.getAttribute('data-price')); });
    each('[data-num]', function (n) { n.textContent = num(+n.getAttribute('data-num'), +n.getAttribute('data-dec')) + (n.getAttribute('data-suffix') || ''); });
    var p = cfg.plans;
    $('yearPer').textContent = t('plans.yearPer', { price: price(Math.round(p.yearly / 12 * 100) / 100) });
    $('yearSave').textContent = t('plans.save', { pct: Math.round((1 - p.yearly / (p.monthly * 12)) * 100) });
    $('monthPer').textContent = cfg.firstMonth ? t('plans.firstPer', { price: price(p.monthly) }) : t('plans.monthPer');
    renderSingles();
  }

  /* singles.json: picks sold one by one. It is public, so it never holds the pick itself:
   * [{match, sport, league, odds, price, starts (ISO with offset), url (Tribute product link)}] */
  function renderSingles() {
    var box = $('singlesList');
    clear(box);
    var open = singles.filter(function (x) { return Date.parse(x.starts) > Date.now() && /^https:\/\/(web\.tribute\.tg|t\.me)\//.test(x.url || ''); });
    $('singles').hidden = !open.length && !cfg.singlePrice;
    if (!open.length && cfg.singlePrice) box.appendChild(lockedSingle());
    open.forEach(function (x) {
      var row = el('div', 'single');
      var info = el('div');
      info.appendChild(el('strong', null, x.match));
      info.appendChild(el('span', null, [sportLabel(x.sport), x.league, t('singles.odds', { odds: num(x.odds, 2) }), t('singles.starts', { time: fmtTime(x.starts) })].join(' · ')));
      info.appendChild(el('span', 'wait', t('singles.closes', { wait: fmtWait((Date.parse(x.starts) - Date.now()) / 60000) })));
      row.appendChild(info);
      var a = el('a', 'btn', t('singles.buy', { price: price(x.price) }));
      a.href = x.url; a.target = '_blank'; a.rel = 'noopener noreferrer';
      row.appendChild(a);
      box.appendChild(row);
    });
  }

  /* nothing on sale: the card stays, locked, until a scan puts a pick in singles.json */
  function lockedSingle() {
    var row = el('div', 'single locked');
    var info = el('div');
    info.appendChild(el('strong', null, t('singles.lockedTitle')));
    info.appendChild(el('span', null, t('singles.lockedText')));
    row.appendChild(info);
    var b = el('button', 'btn');
    b.type = 'button'; b.disabled = true;
    var icon = el('img');
    icon.src = rootPath() + 'lock.svg'; icon.alt = ''; icon.width = 18; icon.height = 18;
    b.appendChild(icon);
    b.appendChild(document.createTextNode(t('singles.locked', { price: price(cfg.singlePrice) })));
    row.appendChild(b);
    return row;
  }

  function getJson(url) {
    return fetch(url, { cache: 'no-cache' })
      .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); });
  }

  /* On the live address singles.json comes from cfg.dataUrl, with our own copy as the fallback. */
  function loadSingles() {
    var own = rootPath() + 'singles.json';
    var live = cfg.dataUrl && String(cfg.siteUrl).indexOf(location.origin + '/') === 0;
    (live ? getJson(cfg.dataUrl + 'singles.json').catch(function () { return getJson(own); }) : getJson(own))
      .then(function (j) { singles = Array.isArray(j) ? j : []; renderSingles(); })
      .catch(function () { /* the plans still work */ });
  }

  /* ---------- motion ---------- */

  function calm() { return !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches); }

  /* ---------- 3D or the regular page ----------
   * The regular page is what loads. A visitor whose browser can draw the 3D scene (and who has not asked for less motion)
   * is asked once which one they want; the answer is kept in this browser and can be changed from the footer.
   * If the scene stops by itself (lost context, slow machine) the regular page carries on. */
  function watchMode() {
    var box = $('mode'), sw = $('modeSwitch');
    if (!G || calm() || !G.can() || !(ON_HOME || cfg.counts && cfg.counts[KIND])) return;
    function start3d() {
      var ok = G.start({ page: KIND, count: ON_HOME ? cfg.counts.nba : cfg.counts[KIND], onStop: function () { relayout(); } });
      if (ok) relayout();
      return ok;
    }
    function label(on) { sw.setAttribute('data-i18n', on ? 'mode.off' : 'mode.on'); sw.textContent = on ? t('mode.off') : t('mode.on'); }
    function close() { box.classList.remove('show'); box.hidden = true; }
    var want = modeGet();
    if (want === '1') start3d();
    label(want === '1');
    $('footMode').hidden = false;
    $('mode3d').addEventListener('click', function () { modeSet('1'); close(); label(start3d()); });
    $('mode2d').addEventListener('click', function () { modeSet('0'); close(); });
    /* from the footer the page loads again: the scene is built once per page load */
    sw.addEventListener('click', function () { modeSet(sw.getAttribute('data-i18n') === 'mode.on' ? '1' : '0'); location.reload(); });
    if (want === null) {
      box.hidden = false;
      requestAnimationFrame(function () { requestAnimationFrame(function () { box.classList.add('show'); }); });
    }
  }

  /* rolls a number up (or down) to its data-count */
  function roll(n, from, ms) {
    var to = +n.getAttribute('data-count'), t0 = null;
    n.counting = (n.counting || 0) + 1;
    var mine = n.counting;
    requestAnimationFrame(function step(ts) {
      if (n.counting !== mine) return;
      if (t0 === null) t0 = ts;
      var p = Math.min(1, (ts - t0) / ms), e = 1 - Math.pow(1 - p, 4);
      n.textContent = num(Math.round(from + (to - from) * e), 0);
      if (p < 1) requestAnimationFrame(step); else n.counting = 0;
    });
  }

  /* adds .in once an element is on screen */
  function watchReveals() {
    var all = document.querySelectorAll('.wipe,.sport,.slip,.cutlist li,.facts div,.stake-rows,.bank,.plan,.count,.faq-item');
    if (!window.IntersectionObserver || calm()) { Array.prototype.forEach.call(all, function (n) { n.classList.add('in'); }); return; }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (!e.isIntersecting) return;
        io.unobserve(e.target);
        e.target.classList.add('in');
        var n = e.target.classList.contains('count') && e.target.querySelector('[data-count]');
        if (n) roll(n, 0, 1600);
      });
    }, { rootMargin: '0px 0px -12% 0px' });
    Array.prototype.forEach.call(all, function (n) { io.observe(n); });
  }

  /* The pinned night. One canvas of 3,314 dots, one per price compared that night. The scroll position alone decides
   * what every dot does, so scrolling back plays it backwards and nothing runs on a timer: all but 89 fall, twelve of
   * those fly to a name each, the cuts strike names out, and the two that are left turn green. */
  function watchScroll() {
    var night = $('night'), bar = $('progress'), queued = false;
    var canvas = $('dots'), ctx = night && canvas.getContext && canvas.getContext('2d');
    var pinned = !!ctx && !calm();
    var beats, names, ticks, scene, field;
    var N = 3314, KEPT = 89, BEATS = 8;
    var gx, gy, tx, ty, r1, r2, kind, row, kept = [];
    var W = 0, H = 0, step = 8, top = 0, bottom = 0, at = -1, cur = 0, goal = 0, inCur = 0, inGoal = 0, raf = 0, lastW = 0, clock = 0;
    function clamp(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
    function ease(v) { return 1 - Math.pow(1 - v, 3); }

    function setUp() {
      beats = night.querySelectorAll('.beats li'); names = night.querySelectorAll('.names li'); ticks = night.querySelectorAll('.meter i');
      scene = night.querySelector('.scene'); field = $('field');
      gx = new Float32Array(N); gy = new Float32Array(N); tx = new Float32Array(N); ty = new Float32Array(N);
      r1 = new Float32Array(N); r2 = new Float32Array(N); kind = new Int8Array(N); row = new Int8Array(N);
      /* seeded, so the same 89 survive on every visit */
      var seed = 20261221, order = [], i;
      function rnd() { seed = (seed + 0x6D2B79F5) | 0; var v = Math.imul(seed ^ (seed >>> 15), 1 | seed); v = (v + Math.imul(v ^ (v >>> 7), 61 | v)) ^ v; return ((v ^ (v >>> 14)) >>> 0) / 4294967296; }
      for (i = 0; i < N; i++) { r1[i] = rnd(); r2[i] = rnd(); order.push(i); }
      for (i = N - 1; i > 0; i--) { var j = Math.floor(rnd() * (i + 1)), x = order[i]; order[i] = order[j]; order[j] = x; }
      kept = order.slice(0, KEPT);
      night.classList.add('live');
    }

    function layout() {
      var sr = scene.getBoundingClientRect(), fr = field.getBoundingClientRect();
      var dpr = Math.min(window.devicePixelRatio || 1, 2), i;
      W = sr.width; H = sr.height;
      canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      var fx = fr.left - sr.left, fy = fr.top - sr.top, fw = fr.width, fh = fr.height;
      var cols = Math.ceil(Math.sqrt(N * fw / fh)), rows = Math.ceil(N / cols);
      step = Math.min(fw / cols, fh / rows);
      var ox = fx + (fw - step * (cols - 1)) / 2, oy = fy + (fh - step * (rows - 1)) / 2;
      top = oy; bottom = oy + step * (rows - 1);
      for (i = 0; i < N; i++) { gx[i] = ox + (i % cols) * step; gy[i] = oy + Math.floor(i / cols) * step; }
      /* twelve of the 89 go to a name each, top to bottom; the other 77 wait in a strip beside the names */
      var list = night.querySelector('.names').getBoundingClientRect(), wide = W >= 900;
      var byY = kept.slice().sort(function (a, b) { return gy[a] - gy[b] || gx[a] - gx[b]; });
      var gap = Math.floor(byY.length / names.length), named = {}, rest = 0;
      for (i = 0; i < names.length; i++) {
        var k = byY[i * gap + (gap >> 1)], r = names[i].getBoundingClientRect();
        named[k] = 1; kind[k] = 2; row[k] = i;
        tx[k] = list.left - sr.left + (wide ? 12 : 8); ty[k] = r.top - sr.top + r.height / 2;
      }
      var per = wide ? 11 : 39, sp = wide ? 9 : Math.min(8, (fw - 8) / per);
      kept.forEach(function (q) {
        if (named[q]) return;
        kind[q] = 1;
        if (wide) { tx[q] = fx + fw - 12 - (rest % per) * sp; ty[q] = list.top - sr.top + 6 + Math.floor(rest / per) * sp; }
        else { tx[q] = fx + 4 + (rest % per) * sp; ty[q] = list.top - sr.top - 26 + Math.floor(rest / per) * sp; }
        rest++;
      });
    }

    /* p runs from 0 to 8: the whole number is the beat, the fraction how far into it */
    function paint(p, enter) {
      var i, j, a, x, y, r, c, m, base = Math.max(1, step * 0.25);
      var band = step * 5, scan = top + (p < 1 ? p : 2) * (bottom - top + band * 2) - band;
      ctx.clearRect(0, 0, W, H);
      ctx.fillStyle = '#7fa8ff';
      for (i = 0; i < N; i++) {
        if (kind[i]) continue;
        c = clamp((p - 1 - r1[i] * 0.26) / 0.18);
        if (c >= 1) continue;
        a = clamp((enter * 1.5 - (gy[i] / H) * 0.9 - r2[i] * 0.3) / 0.12) * (0.34 + r2[i] * 0.36);
        if (a <= 0) continue;
        m = Math.abs(gy[i] - scan) / band; // the reading line that runs down the field while the prices are compared
        if (m < 1) a = Math.min(1, a + (1 - m) * 0.7);
        ctx.globalAlpha = a * (1 - c);
        ctx.fillRect(gx[i] - base, gy[i] - base + c * c * 46, base * 2, base * 2);
      }
      for (j = 0; j < kept.length; j++) {
        i = kept[j];
        var lit = clamp((p - 1) / 0.3);
        m = ease(clamp((p - 1.5 - r1[i] * 0.14) / 0.3));
        x = gx[i] + (tx[i] - gx[i]) * m; y = gy[i] + (ty[i] - gy[i]) * m;
        a = clamp((enter * 1.5 - (gy[i] / H) * 0.9 - r2[i] * 0.3) / 0.12) * (0.5 + lit * 0.5);
        r = base + lit * (1.6 - base * 0.3);
        ctx.fillStyle = lit > 0.5 ? '#fff' : '#7fa8ff';
        if (kind[i] === 1) {
          a *= (1 - 0.55 * m) * (1 - clamp((p - 6 - r1[i] * 0.2) / 0.2));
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

    function beat(i, p) {
      if (i !== at) {
        var was = at;
        at = i;
        Array.prototype.forEach.call(beats, function (b, k) { b.className = k === i ? 'now' : k < i ? 'past' : ''; });
        Array.prototype.forEach.call(ticks, function (b, k) { b.className = k <= i ? 'on' : ''; });
        var n = beats[i].querySelector('[data-count]');
        if (n) roll(n, was < 0 ? 0 : i === 0 ? 89 : i === 1 ? 3314 : 89, 900);
      }
      night.classList.toggle('named', p >= 1.62);
      night.classList.toggle('done', p >= BEATS - 2);
      night.classList.toggle('won', p >= BEATS - 1);
      Array.prototype.forEach.call(names, function (n) {
        var c = +n.getAttribute('data-cut');
        var ask = n.hasAttribute('data-ask');
        if (c) n.classList.toggle('cut', p >= c + (ask ? 0.12 : 0.7));
        if (c && !ask) n.classList.toggle('now', i === c); // a step's own names stand out first, are cut after, and stay brighter than older cuts while it is on
        if (ask) n.classList.toggle('ask', i === +n.getAttribute('data-ask')); // the one in doubt stays open while its step is on, and is cut in the next
      });
    }

    /* The scroll only chooses the step. The movement itself runs on the clock and always plays to the end of that
     * step, so stopping the finger between two steps never leaves dots or names halfway. */
    function frame(ts) {
      raf = 0;
      var dt = Math.min(0.05, (ts - (clock || ts)) / 1000), gap = goal - cur, move = Math.max(1, Math.abs(gap) * 3) * dt; // one step takes a second; a jump over several catches up faster
      clock = ts;
      cur = Math.abs(gap) <= move ? goal : cur + (gap > 0 ? move : -move);
      inCur = inGoal > inCur ? Math.min(inGoal, inCur + dt * 1.1) : Math.max(inGoal, inCur - dt * 2);
      beat(Math.min(BEATS - 1, Math.floor(goal)), cur); // the words change at once, the dots and names follow
      show();
      if (cur !== goal || inCur !== inGoal) raf = requestAnimationFrame(frame); else clock = 0;
    }
    /* the lights of the 3D arena when it runs, the 2D dots when it does not */
    function show() { if (G && G.live) G.night(cur, inCur); else paint(cur, inCur); }
    function draw() {
      queued = false;
      var doc = document.documentElement, y = window.pageYOffset, vh = window.innerHeight;
      bar.style.transform = 'scaleX(' + Math.min(1, y / Math.max(1, doc.scrollHeight - vh)) + ')';
      if (!pinned) return;
      var r = night.getBoundingClientRect();
      if (r.top > vh || r.bottom < 0) return;
      inGoal = r.top < vh * 0.5 ? 1 : 0;
      goal = inGoal ? Math.min(BEATS - 1, Math.floor(clamp(-r.top / (r.height - vh)) * BEATS)) + 0.999 : 0; // the settled end of the step on screen
      if (!raf) raf = requestAnimationFrame(frame);
    }
    function resize() {
      if (pinned && window.innerWidth !== lastW) { // phones fire resize when the address bar hides: only a new width counts
        lastW = window.innerWidth;
        layout(); show();
      }
      draw();
    }
    if (calm()) return;
    if (pinned) { setUp(); relayout = function () { lastW = 0; resize(); }; }
    var ask = function () { if (!queued) { queued = true; requestAnimationFrame(draw); } };
    window.addEventListener('scroll', ask, { passive: true });
    window.addEventListener('resize', resize);
    if (pinned && document.fonts && document.fonts.ready) document.fonts.ready.then(relayout);
    resize();
    /* phones: one tap moves one beat on, and the last tap leaves the scene. Quick taps count from where the last one is heading */
    var next = $('nightNext'), aim = 0, tapped = 0;
    if (next && pinned) next.addEventListener('click', function () {
      var now = Date.now();
      aim = (now - tapped < 900 ? aim : Math.max(at, 0)) + 1;
      tapped = now;
      var y = night.getBoundingClientRect().top + window.pageYOffset, room = night.offsetHeight - window.innerHeight;
      window.scrollTo({ top: aim < BEATS ? y + (aim + 0.75) / BEATS * room : y + night.offsetHeight - 64, behavior: 'smooth' });
    });
  }

  /* ---------- optional features ---------- */

  function analyticsOn() {
    var a = cfg.analytics || {};
    return !!(a.plausibleDomain && navigator.doNotTrack !== '1');
  }

  function loadAnalytics() {
    if (!analyticsOn()) return;
    var s = document.createElement('script');
    s.defer = true;
    s.src = 'https://plausible.io/js/script.js';
    s.setAttribute('data-domain', String(cfg.analytics.plausibleDomain));
    document.head.appendChild(s);
  }

  function registerWorker() {
    if (!('serviceWorker' in navigator)) return;
    var base = rootPath();
    window.addEventListener('load', function () {
      navigator.serviceWorker.register(base + 'sw.js').catch(function () { /* optional */ });
    });
  }

  /* phone: a join bar that shows once the first screen is gone, and hides over the plans and the footer */
  function watchJoinBar() {
    if (!window.IntersectionObserver) return;
    var over = {};
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) { over[e.target.id] = e.isIntersecting; });
      $('joinBar').classList.toggle('show', !Object.keys(over).some(function (k) { return over[k]; }));
    });
    ['intro', 'night', 'plans', 'join', 'foot'].forEach(function (id) { if ($(id)) io.observe($(id)); });
  }

  /* ---------- start ---------- */

  each('[data-lang]', function (b) { b.addEventListener('click', function () { setLang(b.getAttribute('data-lang'), true); }); });
  var menu = $('menuBtn'), nav = $('nav');
  var toggle = function (open) { nav.classList.toggle('open', open); menu.setAttribute('aria-expanded', open ? 'true' : 'false'); };
  menu.addEventListener('click', function () { toggle(!nav.classList.contains('open')); });
  nav.addEventListener('click', function (e) { if (e.target.tagName === 'A') toggle(false); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') toggle(false); });

  setLang(detectLang(), false);
  watchMode();
  watchJoinBar();
  watchReveals();
  watchScroll();
  registerWorker();
  loadAnalytics();
  if (ON_HOME) {
    $('bankRange').addEventListener('input', function () { renderStake(); if (G && G.live) G.pulse(); });
    loadSingles();
    setInterval(renderSingles, 30000); // locks a pick at its start time
    setInterval(loadSingles, 180000);  // unlocks a new one on an open page
  }
})();
