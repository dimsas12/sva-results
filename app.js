/* SVA CONSULT site: home and one page per sport. Vanilla JS, no dependencies, no cookies, no trackers.
 * Texts: i18n.js. The only data it loads is singles.json. */
(function () {
  'use strict';

  var I = window.I18N, cfg = window.SITE_CONFIG || {};
  var LANGS = ['el', 'en'];
  var STORE_KEY = 'sva_lang';
  var STAKES = [0.5, 0.8, 1]; // % of the bankroll
  var KIND = document.body.getAttribute('data-page');
  var ON_HOME = KIND === 'home';
  var META = 'meta.' + KIND;
  var PAGES = { home: '', nba: 'nba/', europe: 'european-basketball/', football: 'football/' };
  var lang = 'el';
  var singles = [];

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
    if (ON_HOME) { if (claimIsOld()) dropClaim(); renderStake(); renderPlans(); }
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
    $('heroTitle').textContent = t('hero.fallback');
  }

  /* what a stake is in euros at the visitor's own bankroll */
  function renderStake() {
    var bank = +$('bankRange').value, box = $('stakeRows');
    $('bankOut').textContent = price(bank);
    $('bankRange').setAttribute('aria-valuetext', price(bank));
    clear(box);
    STAKES.forEach(function (s) {
      var row = el('div');
      row.appendChild(el('dt', null, t('stake.row', { pct: num(s, 1) + '%' })));
      row.appendChild(el('dd', null, price(Math.round(bank * s) / 100)));
      box.appendChild(row);
    });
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
    var all = document.querySelectorAll('.wipe,.sport,.slip,.cutlist li,.facts div,.stake-rows,.plan,.count');
    if (!window.IntersectionObserver || calm()) { each('.wipe,.slip', function (n) { n.classList.add('in'); }); return; }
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

  /* the pinned night: each beat of the scroll cuts more names, until two are left, then says how they ended */
  function watchScroll() {
    var night = $('night'), beats = night ? night.querySelectorAll('.beats li') : [], names = night ? night.querySelectorAll('.names li') : [];
    var bar = $('progress'), at = -1, queued = false;
    function beat(i) {
      if (i === at) return;
      var was = at;
      at = i;
      Array.prototype.forEach.call(beats, function (b, k) { b.className = k === i ? 'now' : k < i ? 'past' : ''; });
      Array.prototype.forEach.call(names, function (n) {
        var c = +n.getAttribute('data-cut');
        n.classList.toggle('cut', !!c && i >= c);
        n.classList.toggle('fresh', !!c && i === c);
      });
      night.classList.toggle('on', i > 0);
      night.classList.toggle('done', i >= beats.length - 2);
      night.classList.toggle('won', i === beats.length - 1);
      var n = beats[i].querySelector('[data-count]');
      if (n) roll(n, was < 0 ? 0 : i === 0 ? 89 : i === 1 ? 3314 : 89, 900);
    }
    function draw() {
      queued = false;
      var doc = document.documentElement, y = window.pageYOffset;
      bar.style.transform = 'scaleX(' + Math.min(1, y / Math.max(1, doc.scrollHeight - window.innerHeight)) + ')';
      if (!night) return;
      var r = night.getBoundingClientRect(), room = r.height - window.innerHeight;
      if (r.top > window.innerHeight * 0.6 && at < 0) return;
      beat(Math.max(0, Math.min(beats.length - 1, Math.floor(-r.top / room * beats.length))));
    }
    if (calm()) return;
    var ask = function () { if (!queued) { queued = true; requestAnimationFrame(draw); } };
    window.addEventListener('scroll', ask, { passive: true });
    window.addEventListener('resize', ask);
    draw();
    /* phones: one tap moves one beat on, and the last tap leaves the scene. Quick taps count from where the last one is heading */
    var next = $('nightNext'), aim = 0, tapped = 0;
    if (next) next.addEventListener('click', function () {
      var now = Date.now();
      aim = (now - tapped < 900 ? aim : Math.max(at, 0)) + 1;
      tapped = now;
      var top = night.getBoundingClientRect().top + window.pageYOffset, room = night.offsetHeight - window.innerHeight;
      window.scrollTo({ top: aim < beats.length ? top + (aim + 0.5) / beats.length * room : top + night.offsetHeight - 64, behavior: 'smooth' });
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
  watchJoinBar();
  watchReveals();
  watchScroll();
  registerWorker();
  loadAnalytics();
  if (ON_HOME) {
    $('bankRange').addEventListener('input', renderStake);
    loadSingles();
    setInterval(renderSingles, 30000); // locks a pick at its start time
    setInterval(loadSingles, 180000);  // unlocks a new one on an open page
  }
})();
