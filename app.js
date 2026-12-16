/* SVA CONSULT results page. Vanilla JS, no dependencies, no cookies, no trackers.
 * Data: public.json (completed picks only). Texts: i18n.js. Maths: logic.js. Charts: charts.js. */
(function () {
  'use strict';

  var L = window.SVALogic, I = window.I18N, C = window.SVACharts, cfg = window.SITE_CONFIG || {};
  var LANGS = ['el', 'en'];
  var STORE_KEY = 'sva_lang';
  var PAGE = 50;
  var LONG_TITLE = 60;
  var ROLLING_DAYS = 30, ROLLING_MIN = 10;
  var UNIT_MIN = 1, UNIT_MAX = 10000;

  var data = { picks: [], settings: { show_titles: true, delay_days: 0, timezone: 'Europe/Athens' }, updated: null, today: null };
  var state = { lang: 'el', langParam: false, month: 'all', calMonth: null, day: null, sport: '', league: '', result: '',
    asc: false, shown: PAGE, range: 0, unit: 10, year: null };
  var heroAnimated = false;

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
    var s = I[state.lang][key];
    if (s === undefined) s = key;
    if (params) Object.keys(params).forEach(function (k) { s = s.split('{' + k + '}').join(params[k]); });
    return s;
  }

  function locale() { return I.locales[state.lang]; }
  function num(n, d) {
    return new Intl.NumberFormat(locale(), { minimumFractionDigits: d, maximumFractionDigits: d }).format(n);
  }
  function fmtUnits(n) {
    var r = Math.round(n * 100) / 100;
    return (r > 0 ? '+' : '') + num(r === 0 ? 0 : r, 2) + 'u';
  }
  function fmtPct(n) { return n === null ? '–' : num(n, 1) + '%'; }
  function fmtRoi(n) { return n === null ? '–' : (n > 0 ? '+' : '') + num(n, 1) + '%'; }
  function fmtMoney(v, signed) {
    var a = Math.abs(v);
    var d = a >= 100 ? 0 : 2;
    var s = new Intl.NumberFormat(locale(), { style: 'currency', currency: 'EUR', minimumFractionDigits: d, maximumFractionDigits: d }).format(a);
    var r = Math.round(v * 100) / 100;
    return (signed && r > 0 ? '+' : (r < 0 ? '−' : '')) + s;
  }
  function cls(n) { var r = Math.round(n * 100) / 100; return r > 0 ? 'pos' : (r < 0 ? 'neg' : 'zero'); }
  function fmtDate(iso) {
    return new Intl.DateTimeFormat(locale(), { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
      .format(new Date(iso + 'T00:00:00Z'));
  }
  function fmtTime(iso) {
    return new Intl.DateTimeFormat(locale(), { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: data.settings.timezone || 'Europe/Athens' })
      .format(new Date(iso));
  }
  function todayInTz() {
    return new Intl.DateTimeFormat('en-CA', { timeZone: data.settings.timezone || 'Europe/Athens', year: 'numeric', month: '2-digit', day: '2-digit' })
      .format(new Date());
  }
  function monthLabel(ym) { var p = ym.split('-'); return t('month.' + (+p[1])) + ' ' + p[0]; }
  function sportLabel(name) { var k = 'sport.' + name; return I[state.lang][k] !== undefined ? t(k) : name; }
  function leagueLabel(name) { return name === L.MIXED ? t('sport.' + L.MIXED) : name; }
  function safeUrl(u) { return typeof u === 'string' && /^https?:\/\//i.test(u) ? u : ''; }

  function storeGet() { try { return localStorage.getItem(STORE_KEY); } catch (e) { return null; } }
  function storeSet(v) { try { localStorage.setItem(STORE_KEY, v); } catch (e) { /* private mode */ } }

  function detectLang() {
    var q = null;
    try { q = new URLSearchParams(location.search).get('lang'); } catch (e) { /* old browser */ }
    if (q && LANGS.indexOf(q.toLowerCase()) >= 0) { state.langParam = true; return q.toLowerCase(); }
    var meta = document.querySelector('meta[name="sva-default-lang"]');
    if (meta && LANGS.indexOf(meta.content) >= 0) return meta.content;
    var saved = storeGet();
    if (saved && LANGS.indexOf(saved) >= 0) return saved;
    var nav = (navigator.languages && navigator.languages[0]) || navigator.language || 'el';
    return String(nav).toLowerCase().indexOf('el') === 0 ? 'el' : 'en';
  }

  /* ---------- data views ---------- */

  function monthPicks() {
    return state.month === 'all' ? data.picks
      : data.picks.filter(function (p) { return p.date.slice(0, 7) === state.month; });
  }
  function months() {
    return Object.keys(L.groupBy(data.picks, function (p) { return p.date.slice(0, 7); })).sort();
  }
  function currentCalMonth() {
    if (state.month !== 'all') return state.month;
    if (state.calMonth) return state.calMonth;
    var ms = months();
    return ms.length ? ms[ms.length - 1] : null;
  }
  function chronoCurve(picks) { return L.equityCurve(picks).map(function (p) { return { date: p.date, v: p.cum }; }); }
  function latestYear() { var ys = L.yearsOf(data.picks); return ys.length ? ys[ys.length - 1] : null; }

  /* ---------- URL state (shareable views) ---------- */

  function readUrl() {
    var q;
    try { q = new URLSearchParams(location.search); } catch (e) { return; }
    var m = q.get('month');
    if (m && (m === 'all' || months().indexOf(m) >= 0)) state.month = m;
    var sports = L.tableRows(data.picks, function (p) { return p.sport; }).map(function (r) { return r.name; });
    var leagues = L.tableRows(data.picks, function (p) { return p.league; }).map(function (r) { return r.name; });
    if (q.get('sport') && sports.indexOf(q.get('sport')) >= 0) state.sport = q.get('sport');
    if (q.get('league') && leagues.indexOf(q.get('league')) >= 0) state.league = q.get('league');
    if (['W', 'L', 'V'].indexOf(q.get('result')) >= 0) state.result = q.get('result');
    if (q.get('sort') === 'asc') state.asc = true;
    if (['0', '30', '90'].indexOf(q.get('range')) >= 0) state.range = +q.get('range');
    var u = parseFloat(String(q.get('unit') || '').replace(',', '.'));
    if (u >= UNIT_MIN && u <= UNIT_MAX) state.unit = u;
    if (q.get('year') && L.yearsOf(data.picks).indexOf(q.get('year')) >= 0) state.year = q.get('year');
    var day = q.get('day');
    if (day && data.picks.some(function (p) { return p.date === day; })) { state.day = day; state.calMonth = day.slice(0, 7); }
  }

  function writeUrl() {
    var q = new URLSearchParams();
    if (state.langParam) q.set('lang', state.lang);
    if (state.month !== 'all') q.set('month', state.month);
    if (state.sport) q.set('sport', state.sport);
    if (state.league) q.set('league', state.league);
    if (state.result) q.set('result', state.result);
    if (state.asc) q.set('sort', 'asc');
    if (state.range) q.set('range', String(state.range));
    if (state.unit !== 10) q.set('unit', String(state.unit));
    if (state.year && state.year !== latestYear()) q.set('year', state.year);
    if (state.day) q.set('day', state.day);
    var s = q.toString();
    try { history.replaceState(null, '', location.pathname + (s ? '?' + s : '') + location.hash); } catch (e) { /* ignore */ }
  }

  /* ---------- static texts ---------- */

  function applyStatic() {
    document.documentElement.lang = state.lang;
    document.title = t('meta.title');
    [['m-desc', 'meta.desc'], ['m-ogt', 'meta.title'], ['m-ogd', 'meta.desc'], ['m-twt', 'meta.title'], ['m-twd', 'meta.desc']]
      .forEach(function (x) { var m = $(x[0]); if (m) m.setAttribute('content', t(x[1])); });
    each('[data-i18n]', function (n) { n.textContent = t(n.getAttribute('data-i18n')); });
    each('[data-i18n-attr]', function (n) {
      n.getAttribute('data-i18n-attr').split(',').forEach(function (pair) {
        var kv = pair.split(':');
        n.setAttribute(kv[0], t(kv[1]));
      });
    });
    each('[data-lang]', function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-lang') === state.lang ? 'true' : 'false'); });

    // owner-editable texts from config.js
    var j = cfg.join || {};
    [['joinFree', j.free], ['joinEx', j.exclusive]].forEach(function (x) {
      var custom = x[1] && x[1][state.lang];
      if (custom) $(x[0]).textContent = custom;
    });
    $('privacyNote').textContent = analyticsOn() ? t('footer.analytics') : t('footer.noTrack');
    $('sortBtn').textContent = state.asc ? t('sort.asc') : t('sort.desc');
    $('reportBtn').setAttribute('title', t('report.note'));
    $('smallNote').textContent = t('table.smallNote', { n: L.SMALL_SAMPLE });
    $('smallLegend').textContent = t('chart.smallLegend', { n: L.SMALL_SAMPLE });
    $('rollingNote').textContent = t('chart.rollingNote', { n: ROLLING_MIN });
    $('methodSmall').textContent = t('method.small', { n: L.SMALL_SAMPLE });
    var delay = data.settings.delay_days || 0;
    var md = $('methodDelay');
    md.hidden = !(delay > 0);
    if (delay > 0) md.textContent = t('method.delay', { n: delay });

    var tg = safeUrl(cfg.telegramUrl), ex = safeUrl(cfg.exclusiveUrl) || tg;
    each('[data-tg]', function (a) { if (tg) a.href = tg; else a.hidden = true; });
    each('[data-ex]', function (a) { if (ex) a.href = ex; else a.hidden = true; });
    renderResponsible();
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

  /* ---------- hero ---------- */

  function renderHero() {
    var s = L.stats(data.picks);
    var animate = !heroAnimated;
    heroAnimated = true;
    var dash = function () { return '–'; };
    var specs = [
      ['cUnits', s.units, fmtUnits, cls(s.units)],
      ['cRoi', s.roi === null ? 0 : s.roi, s.roi === null ? dash : fmtRoi, s.roi === null ? 'zero' : cls(s.roi)],
      ['cHit', s.hit === null ? 0 : s.hit, s.hit === null ? dash : fmtPct, ''],
      ['cPicks', s.picks, function (v) { return num(Math.round(v), 0); }, '']
    ];
    specs.forEach(function (sp) {
      var n = $(sp[0]);
      n.className = 'num ' + sp[3];
      if (animate) C.countUp(n, sp[1], sp[2], 1100); else n.textContent = sp[2](sp[1]);
    });
    C.sparkline($('spark'), chronoCurve(data.picks), t('spark.aria'));
    $('spark').classList.remove('skel-block');

    var dates = data.picks.map(function (p) { return p.date; }).sort();
    $('badgeDetail').textContent = dates.length
      ? t('badge.detail', { from: fmtDate(dates[0]), to: fmtDate(dates[dates.length - 1]), n: num(data.picks.length, 0) }) : '';

    var up = $('updated');
    if (data.updated) { up.textContent = t('updated', { date: fmtDate(data.updated) }); up.hidden = false; }
    renderTeaser();
  }

  /* Only the COUNT of picks posted today. Hidden when the data is stale (not from today). */
  function renderTeaser() {
    var box = $('teaser');
    var td = data.today;
    if (!td || td.date !== todayInTz() || typeof td.count !== 'number') { box.hidden = true; return; }
    box.hidden = false;
    $('teaserCount').textContent = td.count === 0 ? t('teaser.none') : (td.count === 1 ? t('teaser.one') : t('teaser.many', { n: td.count }));
  }

  /* ---------- cards ---------- */

  function card(title, rows, wide) {
    var c = el('div', 'card' + (wide ? ' wide' : ''));
    c.appendChild(el('h3', null, title));
    var grid = el('div', wide ? 'kvgrid' : '');
    rows.forEach(function (r) {
      var row = el('div', 'kv');
      row.appendChild(el('span', null, r[0]));
      row.appendChild(el('span', 'v ' + (r[2] || ''), r[1]));
      grid.appendChild(row);
    });
    c.appendChild(grid);
    return c;
  }

  function summaryRows(s) {
    return [
      [t('cards.wl'), s.wins + '-' + s.losses + (s.voids ? ' (' + t('cards.voids', { n: s.voids }) + ')' : '')],
      [t('cards.units'), fmtUnits(s.units), cls(s.units)],
      [t('cards.roi'), fmtRoi(s.roi), s.roi === null ? 'zero' : cls(s.roi)],
      [t('cards.hit'), fmtPct(s.hit)]
    ];
  }

  function renderCards() {
    var box = $('cards');
    clear(box);
    box.appendChild(card(t('cards.all'), summaryRows(L.stats(data.picks))));
    var ym = currentCalMonth();
    if (ym) {
      var inMonth = data.picks.filter(function (p) { return p.date.slice(0, 7) === ym; });
      box.appendChild(card(monthLabel(ym), summaryRows(L.stats(inMonth))));
    }
    var x = L.extraStats(data.picks);
    var cur = x.currentStreak.type ? t('streak.' + x.currentStreak.type, { n: x.currentStreak.len }) : t('streak.none');
    var curCls = x.currentStreak.type === 'W' ? 'pos' : (x.currentStreak.type === 'L' ? 'neg' : 'zero');
    box.appendChild(card(t('stats.title'), [
      [t('stats.avgOdds'), x.avgOdds === null ? '–' : num(x.avgOdds, 2)],
      [t('stats.current'), cur, curCls],
      [t('stats.bestWin'), t('streak.W', { n: x.bestWinStreak }), 'pos'],
      [t('stats.worstLoss'), t('streak.L', { n: x.worstLossStreak }), 'neg'],
      [t('stats.drawdown'), x.maxDrawdown ? '−' + num(x.maxDrawdown, 2) + 'u' : '0u', x.maxDrawdown ? 'neg' : 'zero']
    ], true));
    $('reportBtn').disabled = !ym;
  }

  /* ---------- profit curve ---------- */

  function renderCurve() {
    var box = $('curve');
    box.classList.remove('skel-block');
    clear(box);
    var full = L.equityCurve(data.picks);
    if (!full.length) { box.appendChild(el('p', 'empty', t('curve.empty'))); return; }
    var pts = L.curveRange(full, state.range).map(function (p) { return { date: p.date, v: p.cum }; });
    var holder = el('div');
    box.appendChild(holder);
    C.lineChart(holder, pts, {
      aria: t('curve.aria'),
      fmtY: function (v) { return num(v, 1); },
      fmtX: fmtDate,
      tip: function (p) { return fmtDate(p.date) + ': ' + fmtUnits(p.v); }
    });
    var last = pts[pts.length - 1].v;
    var cap = el('p', 'muted small');
    cap.appendChild(document.createTextNode((state.range ? t('curve.period') : t('curve.total')) + ': '));
    cap.appendChild(el('span', cls(last), fmtUnits(last)));
    box.appendChild(cap);
    each('#rangeSeg button', function (b) { b.setAttribute('aria-pressed', (+b.getAttribute('data-range') === state.range) ? 'true' : 'false'); });
  }

  /* ---------- pick rows ---------- */

  function chip(text, extra) { return el('span', 'chip' + (extra ? ' ' + extra : ''), text); }

  function pickRow(p, withDate) {
    var r = el('div', 'pick');
    var badge = el('div', 'badge ' + p.status, p.status);
    badge.setAttribute('title', t('pick.status.' + p.status));
    badge.setAttribute('aria-label', t('pick.status.' + p.status));
    r.appendChild(badge);
    var main = el('div', 'main');
    var title = data.settings.show_titles && p.title ? p.title : '';
    if (title) {
      var long = title.length > LONG_TITLE || p.mixed;
      var line = el('div', 'tline');
      var tt = el('div', 't' + (long ? ' clamp' : ''), title);
      line.appendChild(tt);
      if (long) {
        var more = el('button', 'more', t('list.more'));
        more.type = 'button';
        more.setAttribute('aria-expanded', 'false');
        more.addEventListener('click', function () {
          var open = tt.classList.toggle('clamp') === false;
          more.textContent = open ? t('list.less') : t('list.more');
          more.setAttribute('aria-expanded', open ? 'true' : 'false');
        });
        line.appendChild(more);
      }
      main.appendChild(line);
    }
    var chips = el('div', 'chips');
    chips.appendChild(chip(sportLabel(p.sport)));
    if (p.league !== p.sport) chips.appendChild(chip(leagueLabel(p.league)));
    if (withDate) chips.appendChild(chip(fmtDate(p.date), 'date'));
    if (p.posted_at) chips.appendChild(chip(t('pick.posted', { time: fmtTime(p.posted_at) }), 'date'));
    main.appendChild(chips);
    r.appendChild(main);
    var right = el('div', 'r');
    right.appendChild(el('div', null, '@ ' + num(p.odds, 2) + ' · ' + num(p.stake_pct, p.stake_pct * 10 % 1 ? 2 : 1) + '%'));
    right.appendChild(el('div', 'u ' + cls(p.units), fmtUnits(p.units)));
    r.appendChild(right);
    return r;
  }

  /* ---------- month calendar ---------- */

  function renderCalendar() {
    var cal = $('cal');
    clear(cal);
    var ym = currentCalMonth();
    var title = $('calTitle');
    if (!ym) { title.textContent = t('cal.title'); cal.appendChild(el('p', 'empty', t('cal.empty'))); return; }
    title.textContent = monthLabel(ym);
    for (var w = 1; w <= 7; w++) cal.appendChild(el('div', 'wd', t('wd.' + w)));
    var p = ym.split('-'), y = +p[0], m = +p[1];
    var first = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7; // Monday first
    var days = new Date(Date.UTC(y, m, 0)).getUTCDate();
    for (var i = 0; i < first; i++) cal.appendChild(el('div'));
    var byDay = L.groupBy(data.picks, function (q) { return q.date; });
    for (var d = 1; d <= days; d++) {
      var key = ym + '-' + (d < 10 ? '0' : '') + d;
      var ps = byDay[key];
      var b = el('button', 'day', String(d));
      b.type = 'button';
      if (ps) {
        var u = L.stats(ps).units, r = Math.round(u * 100) / 100;
        b.className += ' has ' + (r > 0 ? 'win' : (r < 0 ? 'loss' : 'flat'));
        if (state.day === key) b.className += ' sel';
        b.setAttribute('aria-label', fmtDate(key) + ': ' + fmtUnits(u));
        b.setAttribute('aria-pressed', state.day === key ? 'true' : 'false');
        b.addEventListener('click', (function (k) {
          return function () { state.day = (state.day === k ? null : k); renderCalendar(); renderDay(); renderHeat(); writeUrl(); };
        })(key));
      } else {
        b.disabled = true;
        b.setAttribute('aria-label', fmtDate(key) + ': ' + t('cal.noPicks'));
      }
      cal.appendChild(b);
    }
  }

  function renderDay() {
    var box = $('dayDetail');
    clear(box);
    if (!state.day) { box.hidden = true; return; }
    var ps = data.picks.filter(function (p) { return p.date === state.day; });
    if (!ps.length) { box.hidden = true; return; }
    box.hidden = false;
    var s = L.stats(ps);
    var h = el('h3');
    h.appendChild(el('span', null, fmtDate(state.day) + ' · ' + s.wins + 'W-' + s.losses + 'L'));
    h.appendChild(el('span', cls(s.units), fmtUnits(s.units)));
    box.appendChild(h);
    var list = el('div', 'list');
    ps.forEach(function (p) { list.appendChild(pickRow(p, false)); });
    box.appendChild(list);
  }

  /* ---------- year heatmap ---------- */

  function renderHeat() {
    var years = L.yearsOf(data.picks);
    var sel = $('yearSel');
    clear(sel);
    years.forEach(function (y) { var o = el('option', null, y); o.value = y; sel.appendChild(o); });
    if (!state.year || years.indexOf(state.year) < 0) state.year = latestYear();
    if (state.year) sel.value = state.year;
    sel.hidden = years.length < 2;
    var box = $('heatBox');
    if (!state.year) { clear(box); return; }
    C.heatmap(box, L.heatGrid(data.picks, state.year), {
      aria: t('heat.aria'),
      monthShort: function (i) { return t('monthShort.' + (i + 1)); },
      weekday: function (i) { return t('wd.' + (i + 1)); },
      tip: function (c) { return t('heat.tip', { date: fmtDate(c.date), units: fmtUnits(c.units), n: c.picks }); },
      selected: state.day,
      onSelect: function (date) {
        state.day = date;
        if (state.month === 'all') state.calMonth = date.slice(0, 7); else state.month = date.slice(0, 7);
        state.shown = PAGE;
        renderAll();
        writeUrl();
        var c = $('calendar');
        if (c && c.scrollIntoView) c.scrollIntoView({ behavior: C.reducedMotion() ? 'auto' : 'smooth', block: 'start' });
      }
    });
    box.scrollLeft = box.scrollWidth; // newest weeks visible first
  }

  /* ---------- charts ---------- */

  function oddsLabel(r) {
    if (r.lo === null) return '< ' + num(r.hi, 2);
    if (r.hi === null) return num(r.lo, 2) + '+';
    return num(r.lo, 2) + '–' + num(r.hi - 0.01, 2);
  }

  function renderCharts() {
    var picks = monthPicks();
    var barRows = function (key, labelFn, limit) {
      var rows = L.tableRows(picks, key).filter(function (r) { return r.roi !== null; });
      if (limit) rows = rows.slice(0, limit);
      return rows.map(function (r) { return { label: labelFn(r.name), value: r.roi, n: r.picks, small: r.small }; });
    };
    var roiOpts = { fmt: fmtRoi, ariaFor: function (r) { return t('chart.bar', { name: r.label, value: fmtRoi(r.value), n: r.n }); } };
    [['chRoiSport', barRows(function (p) { return p.sport; }, sportLabel)],
      ['chRoiLeague', barRows(function (p) { return p.league; }, leagueLabel, 10)]].forEach(function (x) {
      var box = $(x[0]);
      if (!x[1].length) { clear(box); box.appendChild(el('p', 'empty', t('chart.empty'))); } else C.bars(box, x[1], roiOpts);
    });

    var odds = L.oddsRanges(picks).filter(function (r) { return r.picks > 0; }).map(function (r) {
      return { label: oddsLabel(r), value: r.winPct, tick: r.breakEven, n: r.picks, small: r.small };
    });
    var ob = $('chOdds');
    if (!odds.length) { clear(ob); ob.appendChild(el('p', 'empty', t('chart.empty'))); }
    else C.winBars(ob, odds, { fmt: fmtPct, ariaFor: function (r) { return r.label + ': ' + fmtPct(r.value) + ' (' + r.n + ')'; } });

    var rb = $('chRolling');
    var series = L.rollingRoiSeries(data.picks, ROLLING_DAYS, ROLLING_MIN).map(function (p) { return { date: p.date, v: p.roi }; });
    if (series.length < 2) { clear(rb); rb.appendChild(el('p', 'empty', t('chart.empty'))); }
    else {
      C.lineChart(rb, series, {
        aria: t('chart.rolling'),
        fmtY: function (v) { return num(v, 0) + '%'; },
        fmtX: fmtDate,
        tip: function (p) { return fmtDate(p.date) + ': ' + fmtRoi(p.v); }
      });
    }
  }

  /* ---------- tables ---------- */

  function head(tr, labels) { labels.forEach(function (h) { tr.appendChild(el('th', null, h)); }); }

  function statCells(tr, s, small) {
    tr.appendChild(el('td', null, String(s.picks)));
    tr.appendChild(el('td', null, s.wins + '-' + s.losses));
    tr.appendChild(el('td', cls(s.units), fmtUnits(s.units)));
    tr.appendChild(el('td', (small || s.roi === null) ? 'dim' : cls(s.roi), fmtRoi(s.roi)));
  }

  function renderRankTable(id, key, firstCol, labelFn) {
    var tb = $(id);
    clear(tb);
    var rows = L.tableRows(monthPicks(), key);
    var tr = el('tr');
    head(tr, [firstCol, t('col.picks'), t('col.wl'), t('col.units'), t('col.roi')]);
    tb.appendChild(tr);
    if (!rows.length) { var e = el('tr'); var td = el('td', null, t('table.empty')); td.colSpan = 5; e.appendChild(td); tb.appendChild(e); return; }
    rows.forEach(function (r) {
      var row = el('tr', r.small ? 'small' : '');
      var name = el('td', null, labelFn(r.name));
      if (r.small) name.appendChild(el('span', 'tag', t('table.small')));
      row.appendChild(name);
      statCells(row, { picks: r.picks, wins: r.wins, losses: r.losses, units: r.units, roi: r.roi }, r.small);
      tb.appendChild(row);
    });
  }

  function renderMonthTable() {
    var tb = $('byMonth');
    clear(tb);
    var tr = el('tr');
    head(tr, [t('col.month'), t('col.picks'), t('col.wl'), t('col.units'), t('col.roi')]);
    tb.appendChild(tr);
    var g = L.groupBy(data.picks, function (p) { return p.date.slice(0, 7); });
    Object.keys(g).sort().reverse().forEach(function (ym) {
      var row = el('tr', state.month === ym ? 'selected' : '');
      var td = el('td');
      var b = el('button', 'linkbtn', monthLabel(ym));
      b.type = 'button';
      b.addEventListener('click', function () { selectMonth(ym, true); });
      td.appendChild(b);
      row.appendChild(td);
      statCells(row, L.stats(g[ym]), false);
      tb.appendChild(row);
    });
  }

  /* ---------- "what if I had followed it" calculator ---------- */

  function renderCalc() {
    var u = state.unit;
    var s = L.stats(data.picks);
    var x = L.extraStats(data.picks);
    var ym = currentCalMonth();
    var ms = ym ? L.stats(data.picks.filter(function (p) { return p.date.slice(0, 7) === ym; })) : null;
    var box = $('calcCards');
    clear(box);
    var rows = [[t('cards.all'), fmtMoney(s.units * u, true), cls(s.units)]];
    if (ms) rows.push([monthLabel(ym), fmtMoney(ms.units * u, true), cls(ms.units)]);
    rows.push([t('calc.staked'), fmtMoney(s.staked * u, false)]);
    rows.push([t('stats.drawdown'), fmtMoney(-x.maxDrawdown * u, false), x.maxDrawdown ? 'neg' : 'zero']);
    box.appendChild(card(t('calc.total'), rows, true));

    var pts = chronoCurve(data.picks).map(function (p) { return { date: p.date, v: p.v * u }; });
    C.lineChart($('calcCurve'), pts, {
      aria: t('calc.curve'),
      fmtY: function (v) { return fmtMoney(v, false); },
      fmtX: fmtDate,
      tip: function (p) { return fmtDate(p.date) + ': ' + fmtMoney(p.v, true); }
    });
  }

  function onUnitInput() {
    var raw = $('unitInput').value.replace(',', '.');
    var v = parseFloat(raw);
    var err = $('unitErr');
    if (!(v >= UNIT_MIN && v <= UNIT_MAX)) {
      err.textContent = t('calc.invalid');
      err.hidden = false;
      $('unitInput').setAttribute('aria-invalid', 'true');
      return;
    }
    err.hidden = true;
    $('unitInput').removeAttribute('aria-invalid');
    state.unit = v;
    renderCalc();
    writeUrl();
  }

  /* ---------- filters and list ---------- */

  function fillSelect(sel, firstLabel, items, current) {
    clear(sel);
    var o = el('option', null, firstLabel); o.value = ''; sel.appendChild(o);
    items.forEach(function (it) { var x = el('option', null, it[1]); x.value = it[0]; sel.appendChild(x); });
    sel.value = items.some(function (it) { return it[0] === current; }) ? current : '';
  }

  function renderFilters() {
    var sports = L.tableRows(data.picks, function (p) { return p.sport; }).map(function (r) { return [r.name, sportLabel(r.name)]; });
    var leagues = L.tableRows(data.picks, function (p) { return p.league; }).map(function (r) { return [r.name, leagueLabel(r.name)]; });
    fillSelect($('fSport'), t('filter.allSports'), sports, state.sport);
    fillSelect($('fLeague'), t('filter.allLeagues'), leagues, state.league);
    var res = $('fResult');
    clear(res);
    [['', t('result.all')], ['W', t('result.W')], ['L', t('result.L')], ['V', t('result.V')]].forEach(function (it) {
      var o = el('option', null, it[1]); o.value = it[0]; res.appendChild(o);
    });
    res.value = state.result;
  }

  function renderList() {
    var box = $('list');
    clear(box);
    var ps = monthPicks().filter(function (p) {
      return (!state.sport || p.sport === state.sport) && (!state.league || p.league === state.league) &&
        (!state.result || p.status === state.result);
    });
    var sorted = L.sortPicks(ps, state.asc);
    var more = $('moreBtn'), count = $('listCount');
    if (!sorted.length) {
      box.appendChild(el('p', 'empty', t('list.empty')));
      more.hidden = true; count.textContent = '';
      return;
    }
    sorted.slice(0, state.shown).forEach(function (p) { box.appendChild(pickRow(p, true)); });
    var remaining = sorted.length - state.shown;
    count.textContent = sorted.length > PAGE ? t('list.count', { shown: Math.min(state.shown, sorted.length), total: sorted.length }) : '';
    more.hidden = remaining <= 0;
    more.textContent = t('list.showMore', { n: Math.min(PAGE, Math.max(remaining, 0)) });
  }

  function renderMonthSelect() {
    var sel = $('monthSel');
    clear(sel);
    var all = el('option', null, t('month.all')); all.value = 'all'; sel.appendChild(all);
    months().reverse().forEach(function (m) { var o = el('option', null, monthLabel(m)); o.value = m; sel.appendChild(o); });
    sel.value = state.month;
  }

  function renderAll() {
    renderMonthSelect();
    renderCards();
    renderCalendar();
    renderDay();
    renderHeat();
    renderCharts();
    renderMonthTable();
    renderRankTable('bySport', function (p) { return p.sport; }, t('col.sport'), sportLabel);
    renderRankTable('byLeague', function (p) { return p.league; }, t('col.league'), leagueLabel);
    renderCalc();
    renderList();
  }

  function selectMonth(m, scroll) {
    state.month = m; state.day = null; state.shown = PAGE;
    renderAll();
    writeUrl();
    if (scroll) {
      var s = $('picks');
      if (s && s.scrollIntoView) s.scrollIntoView({ behavior: C.reducedMotion() ? 'auto' : 'smooth', block: 'start' });
    }
  }

  function shiftMonth(delta) {
    var ms = months();
    if (!ms.length) return;
    var i = ms.indexOf(currentCalMonth());
    if (i < 0) i = ms.length - 1;
    var j = Math.max(0, Math.min(ms.length - 1, i + delta));
    selectMonth(ms[j], false);
  }

  /* ---------- month report card (PNG) ---------- */

  function downloadReport() {
    var ym = currentCalMonth();
    if (!ym) return;
    var btn = $('reportBtn');
    var ps = data.picks.filter(function (p) { return p.date.slice(0, 7) === ym; });
    var s = L.stats(ps);
    var host = String(cfg.siteUrl || location.host).replace(/^https?:\/\//, '').replace(/\/$/, '');
    btn.disabled = true;
    C.reportCard({
      brand: t('brand'), age: t('age.badge'), monthLabel: monthLabel(ym), sub: t('report.sub'),
      unitsText: fmtUnits(s.units), positive: s.units >= 0,
      stats: [[t('cards.units')], [t('cards.wl'), s.wins + '-' + s.losses, ''],
        [t('cards.roi'), fmtRoi(s.roi), s.roi === null ? '' : cls(s.roi)], [t('cards.hit'), fmtPct(s.hit), '']],
      series: L.monthCurve(data.picks, ym).map(function (p) { return p.cum; }),
      disclaimer: t('footer.disclaimer'), url: host
    }).then(function (blob) {
      var a = document.createElement('a');
      var url = URL.createObjectURL(blob);
      a.href = url;
      a.download = 'sva-consult-' + ym + '-' + state.lang + '.png';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
    }).catch(function () { /* nothing to download */ }).then(function () { btn.disabled = false; });
  }

  /* ---------- language ---------- */

  function setLang(l, userChoice) {
    state.lang = l;
    if (userChoice) { storeSet(l); state.langParam = true; }
    applyStatic();
    renderFilters();
    renderHero();
    renderCurve();
    renderAll();
    if (userChoice) writeUrl();
    var st = $('status');
    if (!st.hidden && st.getAttribute('data-key')) st.textContent = t(st.getAttribute('data-key'));
    $('unitInput').value = String(state.unit);
  }

  function showStatus(key) {
    var st = $('status');
    st.setAttribute('data-key', key);
    st.textContent = t(key);
    st.hidden = false;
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
    var baseMeta = document.querySelector('meta[name="sva-data-base"]');
    var base = baseMeta ? baseMeta.content : '';
    window.addEventListener('load', function () {
      navigator.serviceWorker.register(base + 'sw.js').catch(function () { /* optional */ });
    });
  }

  function copyLink() {
    var msg = $('shareMsg');
    var done = function () { msg.textContent = t('share.done'); setTimeout(function () { msg.textContent = ''; }, 2500); };
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(location.href).then(done, done); return; }
    } catch (e) { /* fall through */ }
    try {
      var ta = document.createElement('textarea');
      ta.value = location.href; document.body.appendChild(ta); ta.select(); document.execCommand('copy'); document.body.removeChild(ta);
    } catch (e) { /* ignore */ }
    done();
  }

  /* ---------- start ---------- */

  function bind() {
    $('monthSel').addEventListener('change', function (e) { selectMonth(e.target.value, false); });
    $('prevM').addEventListener('click', function () { shiftMonth(-1); });
    $('nextM').addEventListener('click', function () { shiftMonth(1); });
    $('fSport').addEventListener('change', function (e) { state.sport = e.target.value; state.shown = PAGE; renderList(); writeUrl(); });
    $('fLeague').addEventListener('change', function (e) { state.league = e.target.value; state.shown = PAGE; renderList(); writeUrl(); });
    $('fResult').addEventListener('change', function (e) { state.result = e.target.value; state.shown = PAGE; renderList(); writeUrl(); });
    $('sortBtn').addEventListener('click', function () {
      state.asc = !state.asc; state.shown = PAGE;
      $('sortBtn').textContent = state.asc ? t('sort.asc') : t('sort.desc');
      renderList(); writeUrl();
    });
    $('moreBtn').addEventListener('click', function () { state.shown += PAGE; renderList(); });
    $('yearSel').addEventListener('change', function (e) { state.year = e.target.value; renderHeat(); writeUrl(); });
    $('unitInput').addEventListener('input', onUnitInput);
    $('reportBtn').addEventListener('click', downloadReport);
    $('shareBtn').addEventListener('click', copyLink);
    each('#rangeSeg button', function (b) {
      b.addEventListener('click', function () { state.range = +b.getAttribute('data-range'); renderCurve(); writeUrl(); });
    });
    each('[data-lang]', function (b) { b.addEventListener('click', function () { setLang(b.getAttribute('data-lang'), true); }); });
  }

  function start() {
    state.lang = detectLang();
    bind();
    applyStatic();
    registerWorker();
    loadAnalytics();
    var baseMeta = document.querySelector('meta[name="sva-data-base"]');
    fetch((baseMeta ? baseMeta.content : '') + 'public.json', { cache: 'no-cache' })
      .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(function (j) {
        data = {
          picks: j.picks || [],
          settings: Object.assign({ show_titles: true, delay_days: 0, timezone: 'Europe/Athens' }, j.settings || {}),
          updated: j.updated || null,
          today: j.today || null
        };
        readUrl();
        document.body.classList.remove('is-loading');
        if (!data.picks.length) showStatus('status.empty');
        setLang(state.lang, false);
      })
      .catch(function () {
        document.body.classList.remove('is-loading');
        each('.skel, .skel-block', function (n) { n.classList.remove('skel'); n.classList.remove('skel-block'); });
        showStatus('status.error');
      });
  }

  start();
})();
