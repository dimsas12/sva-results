/* SVA CONSULT results page. Vanilla JS, no dependencies, no cookies, no trackers.
 * Data: public.json (completed picks only). Texts: i18n.js. Calculations: logic.js. */
(function () {
  'use strict';

  var L = window.SVALogic, I = window.I18N, cfg = window.SITE_CONFIG || {};
  var LANGS = ['el', 'en'];
  var STORE_KEY = 'sva_lang';
  var PAGE = 50;
  var LONG_TITLE = 60;

  var data = { picks: [], settings: { show_titles: true }, updated: null };
  var state = { lang: 'el', month: 'all', calMonth: null, day: null, sport: '', league: '', result: '',
    asc: false, shown: PAGE, range: 0 };

  /* ---------- helpers ---------- */

  function $(id) { return document.getElementById(id); }
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  }
  function clear(n) { while (n.firstChild) n.removeChild(n.firstChild); }

  function t(key, params) {
    var s = I[state.lang][key];
    if (s === undefined) s = key;
    if (params) Object.keys(params).forEach(function (k) { s = s.split('{' + k + '}').join(params[k]); });
    return s;
  }

  var locale = function () { return I.locales[state.lang]; };
  function num(n, d) {
    return new Intl.NumberFormat(locale(), { minimumFractionDigits: d, maximumFractionDigits: d }).format(n);
  }
  function fmtUnits(n) {
    var r = Math.round(n * 100) / 100;
    return (r > 0 ? '+' : '') + num(r === 0 ? 0 : r, 2) + 'u';
  }
  function fmtPct(n) { return n === null ? '–' : num(n, 1) + '%'; }
  function fmtRoi(n) { return n === null ? '–' : (n > 0 ? '+' : '') + num(n, 1) + '%'; }
  function cls(n) { var r = Math.round(n * 100) / 100; return r > 0 ? 'pos' : (r < 0 ? 'neg' : 'zero'); }
  function fmtDate(iso) {
    return new Intl.DateTimeFormat(locale(), { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
      .format(new Date(iso + 'T00:00:00Z'));
  }
  function monthLabel(ym) { var p = ym.split('-'); return t('month.' + (+p[1])) + ' ' + p[0]; }
  function sportLabel(name) { var k = 'sport.' + name; return I[state.lang][k] !== undefined ? t(k) : name; }
  function leagueLabel(name) { return name === L.MIXED ? t('sport.' + L.MIXED) : name; }

  function storeGet() { try { return localStorage.getItem(STORE_KEY); } catch (e) { return null; } }
  function storeSet(v) { try { localStorage.setItem(STORE_KEY, v); } catch (e) { /* private mode */ } }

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

  /* ---------- data views ---------- */

  function monthPicks() {
    return state.month === 'all' ? data.picks
      : data.picks.filter(function (p) { return p.date.slice(0, 7) === state.month; });
  }
  function months() {
    return Object.keys(L.groupBy(data.picks, function (p) { return p.date.slice(0, 7); })).sort();
  }
  function lastDate() { return data.picks.reduce(function (m, p) { return p.date > m ? p.date : m; }, ''); }

  /* ---------- static texts ---------- */

  function applyStatic() {
    document.documentElement.lang = state.lang;
    document.title = t('meta.title');
    [['m-desc', 'meta.desc'], ['m-ogt', 'meta.title'], ['m-ogd', 'meta.desc'], ['m-twt', 'meta.title'],
      ['m-twd', 'meta.desc']].forEach(function (x) { var m = $(x[0]); if (m) m.setAttribute('content', t(x[1])); });
    Array.prototype.forEach.call(document.querySelectorAll('[data-i18n]'), function (n) {
      n.textContent = t(n.getAttribute('data-i18n'));
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-i18n-attr]'), function (n) {
      n.getAttribute('data-i18n-attr').split(',').forEach(function (pair) {
        var kv = pair.split(':');
        n.setAttribute(kv[0], t(kv[1]));
      });
    });
    ['el', 'en'].forEach(function (l) {
      var b = document.querySelector('[data-lang="' + l + '"]');
      b.setAttribute('aria-pressed', l === state.lang ? 'true' : 'false');
    });
    var up = $('updated');
    if (data.updated) { up.textContent = t('updated', { date: fmtDate(data.updated) }); up.hidden = false; }
    $('sortBtn').textContent = state.asc ? t('sort.asc') : t('sort.desc');
    $('smallNote').textContent = t('table.smallNote', { n: L.SMALL_SAMPLE });
  }

  /* ---------- cards ---------- */

  function card(title, rows, wide) {
    var c = el('div', 'card' + (wide ? ' wide' : ''));
    c.appendChild(el('h3', null, title));
    var grid = el('div', wide ? 'kvgrid' : '');
    rows.forEach(function (r) {
      var row = el('div', 'kv');
      row.appendChild(el('span', null, r[0]));
      row.appendChild(el('span', r[2] || '', r[1]));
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
    var ym = currentCalMonth(); // the month shown in the calendar (selected month, or the latest one)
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
      [t('stats.drawdown'), x.maxDrawdown ? '-' + num(x.maxDrawdown, 2) + 'u' : '0u', x.maxDrawdown ? 'neg' : 'zero']
    ], true));
  }

  /* ---------- profit curve with tooltip ---------- */

  var NS = 'http://www.w3.org/2000/svg';
  function svg(tag, attrs) {
    var e = document.createElementNS(NS, tag);
    Object.keys(attrs || {}).forEach(function (k) { e.setAttribute(k, attrs[k]); });
    return e;
  }

  function renderCurve() {
    var box = $('curve');
    clear(box);
    var full = L.equityCurve(data.picks);
    if (!full.length) { box.appendChild(el('p', 'empty', t('curve.empty'))); return; }
    var pts = L.curveRange(full, state.range);
    var W = 600, H = 260, PL = 58, PR = 16, PT = 40, PB = 34;
    var xs = pts.map(function (p) { return Date.parse(p.date + 'T00:00:00Z'); });
    var t0 = xs[0], t1 = xs[xs.length - 1];
    var vals = pts.map(function (p) { return p.cum; });
    var lo = Math.min(0, Math.min.apply(null, vals)), hi = Math.max(0, Math.max.apply(null, vals));
    if (hi === lo) hi = lo + 1;
    function X(i) { return t1 === t0 ? PL + (W - PL - PR) / 2 : PL + (xs[i] - t0) / (t1 - t0) * (W - PL - PR); }
    function Y(v) { return PT + (hi - v) / (hi - lo) * (H - PT - PB); }

    var s = svg('svg', { viewBox: '0 0 ' + W + ' ' + H, role: 'img', 'aria-label': t('curve.aria'), 'class': 'curve-svg' });
    var ticks = [lo, 0, hi].filter(function (v, i, a) { return a.indexOf(v) === i; });
    ticks.forEach(function (v) {
      s.appendChild(svg('line', { x1: PL, x2: W - PR, y1: Y(v), y2: Y(v), 'class': v === 0 ? 'zero-line' : 'axis' }));
      var tx = svg('text', { x: PL - 6, y: Y(v) + 4, 'text-anchor': 'end' });
      tx.textContent = num(v, 1);
      s.appendChild(tx);
    });
    var last = pts.length - 1;
    var d = pts.map(function (p, i) { return (i ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(p.cum).toFixed(1); }).join(' ');
    s.appendChild(svg('path', { d: d + ' L' + X(last).toFixed(1) + ' ' + Y(0) + ' L' + X(0).toFixed(1) + ' ' + Y(0) + ' Z', 'class': 'area' }));
    s.appendChild(svg('path', { d: d, 'class': 'line' }));
    [[0, 'start'], [last, 'end']].forEach(function (e) {
      if (e[0] === 0 && last === 0) e[1] = 'middle';
      var tx = svg('text', { x: X(e[0]), y: H - 8, 'text-anchor': e[1] });
      tx.textContent = fmtDate(pts[e[0]].date);
      s.appendChild(tx);
    });

    /* hover / touch tooltip */
    var tip = svg('g', { 'class': 'tip', visibility: 'hidden' });
    var vline = svg('line', { y1: PT, y2: H - PB, 'class': 'vline' });
    var dot = svg('circle', { r: 5, 'class': 'dot' });
    var bg = svg('rect', { rx: 6, height: 30, 'class': 'tipbg' });
    var label = svg('text', { 'class': 'tiptext', 'text-anchor': 'start' });
    [vline, dot, bg, label].forEach(function (n) { tip.appendChild(n); });
    s.appendChild(tip);

    function show(i) {
      var x = X(i), y = Y(pts[i].cum);
      vline.setAttribute('x1', x); vline.setAttribute('x2', x);
      dot.setAttribute('cx', x); dot.setAttribute('cy', y);
      label.textContent = fmtDate(pts[i].date) + ': ' + fmtUnits(pts[i].cum);
      tip.setAttribute('visibility', 'visible');
      var w = label.getComputedTextLength ? label.getComputedTextLength() : 120;
      var bx = Math.min(Math.max(x - w / 2 - 8, 2), W - w - 18);
      bg.setAttribute('x', bx); bg.setAttribute('y', 2); bg.setAttribute('width', w + 16);
      label.setAttribute('x', bx + 8); label.setAttribute('y', 23);
    }
    function nearest(evt) {
      var r = s.getBoundingClientRect();
      var px = (evt.clientX - r.left) / r.width * W;
      var best = 0, bd = Infinity;
      for (var i = 0; i < pts.length; i++) { var dd = Math.abs(X(i) - px); if (dd < bd) { bd = dd; best = i; } }
      return best;
    }
    s.addEventListener('pointermove', function (e) { show(nearest(e)); });
    s.addEventListener('pointerdown', function (e) { show(nearest(e)); });
    s.addEventListener('pointerleave', function (e) { if (e.pointerType === 'mouse') tip.setAttribute('visibility', 'hidden'); });
    box.appendChild(s);

    var cap = el('p', 'muted small');
    cap.appendChild(document.createTextNode((state.range ? t('curve.period') : t('curve.total')) + ': '));
    cap.appendChild(el('span', cls(pts[last].cum), fmtUnits(pts[last].cum)));
    box.appendChild(cap);

    Array.prototype.forEach.call(document.querySelectorAll('#rangeSeg button'), function (b) {
      b.setAttribute('aria-pressed', (+b.getAttribute('data-range') === state.range) ? 'true' : 'false');
    });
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
    main.appendChild(chips);
    r.appendChild(main);
    var right = el('div', 'r');
    right.appendChild(el('div', null, '@ ' + num(p.odds, 2) + ' · ' + num(p.stake_pct, p.stake_pct * 10 % 1 ? 2 : 1) + '%'));
    right.appendChild(el('div', 'u ' + cls(p.units), fmtUnits(p.units)));
    r.appendChild(right);
    return r;
  }

  /* ---------- calendar ---------- */

  function currentCalMonth() {
    if (state.month !== 'all') return state.month;
    if (state.calMonth) return state.calMonth;
    var ms = months();
    return ms.length ? ms[ms.length - 1] : null;
  }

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
          return function () { state.day = (state.day === k ? null : k); renderCalendar(); renderDay(); };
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
    renderMonthTable();
    renderRankTable('bySport', function (p) { return p.sport; }, t('col.sport'), sportLabel);
    renderRankTable('byLeague', function (p) { return p.league; }, t('col.league'), leagueLabel);
    renderList();
  }

  function selectMonth(m, scroll) {
    state.month = m; state.day = null; state.shown = PAGE;
    renderAll();
    if (scroll) { var s = $('listSec'); if (s && s.scrollIntoView) s.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
  }

  function shiftMonth(delta) {
    var ms = months();
    if (!ms.length) return;
    var i = ms.indexOf(currentCalMonth());
    if (i < 0) i = ms.length - 1;
    var j = Math.max(0, Math.min(ms.length - 1, i + delta));
    selectMonth(ms[j], false);
  }

  /* ---------- language ---------- */

  function setLang(l, persist) {
    state.lang = l;
    if (persist) {
      storeSet(l);
      try {
        var u = new URL(location.href);
        if (u.searchParams.has('lang')) { u.searchParams.delete('lang'); history.replaceState(null, '', u.pathname + u.search + u.hash); }
      } catch (e) { /* ignore */ }
    }
    applyStatic();
    renderFilters();
    renderCurve();
    renderAll();
    var st = $('status');
    if (!st.hidden) st.textContent = st.getAttribute('data-key') ? t(st.getAttribute('data-key')) : st.textContent;
  }

  function showStatus(key) {
    var st = $('status');
    st.setAttribute('data-key', key);
    st.textContent = t(key);
    st.hidden = false;
  }

  /* ---------- start ---------- */

  function bind() {
    $('monthSel').addEventListener('change', function (e) { selectMonth(e.target.value, false); });
    $('prevM').addEventListener('click', function () { shiftMonth(-1); });
    $('nextM').addEventListener('click', function () { shiftMonth(1); });
    $('fSport').addEventListener('change', function (e) { state.sport = e.target.value; state.shown = PAGE; renderList(); });
    $('fLeague').addEventListener('change', function (e) { state.league = e.target.value; state.shown = PAGE; renderList(); });
    $('fResult').addEventListener('change', function (e) { state.result = e.target.value; state.shown = PAGE; renderList(); });
    $('sortBtn').addEventListener('click', function () {
      state.asc = !state.asc; state.shown = PAGE;
      $('sortBtn').textContent = state.asc ? t('sort.asc') : t('sort.desc');
      renderList();
    });
    $('moreBtn').addEventListener('click', function () { state.shown += PAGE; renderList(); });
    Array.prototype.forEach.call(document.querySelectorAll('#rangeSeg button'), function (b) {
      b.addEventListener('click', function () { state.range = +b.getAttribute('data-range'); renderCurve(); });
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-lang]'), function (b) {
      b.addEventListener('click', function () { setLang(b.getAttribute('data-lang'), true); });
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-tg]'), function (a) {
      if (cfg.telegramUrl) a.href = cfg.telegramUrl; else a.hidden = true;
    });
  }

  function start() {
    state.lang = detectLang();
    bind();
    applyStatic();
    var baseMeta = document.querySelector('meta[name="sva-data-base"]');
    fetch((baseMeta ? baseMeta.content : '') + 'public.json', { cache: 'no-cache' })
      .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(function (j) {
        data = { picks: j.picks || [], settings: j.settings || { show_titles: true }, updated: j.updated || null };
        state.month = 'all';
        state.range = 0;
        if (!data.picks.length) showStatus('status.empty');
        setLang(state.lang, false);
      })
      .catch(function () { showStatus('status.error'); });
  }

  start();
})();
