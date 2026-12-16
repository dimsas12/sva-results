/* SVA CONSULT results page. Vanilla JS, no dependencies, no trackers. */
(function (root) {
  'use strict';

  var MONTHS = ['Ιανουάριος', 'Φεβρουάριος', 'Μάρτιος', 'Απρίλιος', 'Μάιος', 'Ιούνιος',
    'Ιούλιος', 'Αύγουστος', 'Σεπτέμβριος', 'Οκτώβριος', 'Νοέμβριος', 'Δεκέμβριος'];
  var WEEKDAYS = ['Δευ', 'Τρι', 'Τετ', 'Πεμ', 'Παρ', 'Σαβ', 'Κυρ'];

  /* ---------- pure calculation helpers (also used by tests) ---------- */

  function pickUnits(p) {
    if (p.status === 'W') return p.stake_pct * (p.odds - 1);
    if (p.status === 'L') return -p.stake_pct;
    return 0;
  }

  function stats(picks) {
    var w = 0, l = 0, v = 0, units = 0, staked = 0;
    picks.forEach(function (p) {
      if (p.status === 'W') { w++; staked += p.stake_pct; }
      else if (p.status === 'L') { l++; staked += p.stake_pct; }
      else if (p.status === 'V') v++;
      units += pickUnits(p);
    });
    return {
      picks: picks.length, wins: w, losses: l, voids: v, units: units, staked: staked,
      roi: staked > 0 ? units / staked * 100 : null,
      hit: (w + l) > 0 ? w / (w + l) * 100 : null
    };
  }

  function groupBy(picks, key) {
    var m = {};
    picks.forEach(function (p) { (m[key(p)] = m[key(p)] || []).push(p); });
    return m;
  }

  /* Cumulative units per day, oldest first: [{date, cum}] */
  function equityCurve(picks) {
    var byDay = groupBy(picks, function (p) { return p.date; });
    var cum = 0;
    return Object.keys(byDay).sort().map(function (d) {
      cum += stats(byDay[d]).units;
      return { date: d, cum: cum };
    });
  }

  function fmtNum(n, d) { return n.toFixed(d).replace('.', ','); }
  function fmtUnits(n) {
    var r = Math.round(n * 100) / 100;
    return (r > 0 ? '+' : '') + fmtNum(r === 0 ? 0 : r, 2) + 'u';
  }
  function fmtPct(n) { return n === null ? '–' : fmtNum(n, 1) + '%'; }
  function fmtRoi(n) { return n === null ? '–' : (n > 0 ? '+' : '') + fmtNum(n, 1) + '%'; }
  function cls(n) { var r = Math.round(n * 100) / 100; return r > 0 ? 'pos' : (r < 0 ? 'neg' : 'zero'); }
  function monthLabel(ym) { var p = ym.split('-'); return MONTHS[+p[1] - 1] + ' ' + p[0]; }

  var api = {
    pickUnits: pickUnits, stats: stats, groupBy: groupBy, equityCurve: equityCurve,
    fmtUnits: fmtUnits
  };
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; }
  if (typeof document === 'undefined') { return; }

  /* ---------- UI ---------- */

  var cfg = root.SITE_CONFIG || {};
  var data = { picks: [], totals: null, settings: { show_titles: true } };
  var state = { month: 'all', calMonth: null, day: null, sport: '', league: '', result: '', asc: false };

  function $(id) { return document.getElementById(id); }
  function el(tag, className, text) {
    var e = document.createElement(tag);
    if (className) e.className = className;
    if (text !== undefined) e.textContent = text;
    return e;
  }
  function clear(n) { while (n.firstChild) n.removeChild(n.firstChild); }

  function monthPicks() {
    return state.month === 'all' ? data.picks
      : data.picks.filter(function (p) { return p.date.slice(0, 7) === state.month; });
  }

  function months() {
    return Object.keys(groupBy(data.picks, function (p) { return p.date.slice(0, 7); })).sort();
  }

  function card(title, s) {
    var c = el('div', 'card');
    c.appendChild(el('h3', null, title));
    function row(k, v, c2) {
      var r = el('div', 'kv');
      r.appendChild(el('span', null, k));
      r.appendChild(el('span', c2 || '', v));
      c.appendChild(r);
    }
    row('W-L', s.wins + '-' + s.losses + (s.voids ? ' (' + s.voids + ' V)' : ''));
    row('Καθαρά units', fmtUnits(s.units), cls(s.units));
    row('ROI', fmtRoi(s.roi), s.roi === null ? 'zero' : cls(s.roi));
    row('Επιτυχία', fmtPct(s.hit));
    return c;
  }

  function renderCards() {
    var box = $('cards');
    clear(box);
    box.appendChild(card('Όλη η περίοδος', stats(data.picks)));
    var label = state.month === 'all' ? 'Επιλεγμένος μήνας: όλοι' : monthLabel(state.month);
    box.appendChild(card(label, stats(monthPicks())));
  }

  var NS = 'http://www.w3.org/2000/svg';
  function svg(tag, attrs) {
    var e = document.createElementNS(NS, tag);
    Object.keys(attrs || {}).forEach(function (k) { e.setAttribute(k, attrs[k]); });
    return e;
  }

  function renderCurve() {
    var box = $('curve');
    clear(box);
    var pts = equityCurve(data.picks);
    if (pts.length < 1) { box.appendChild(el('p', 'empty', 'Δεν υπάρχουν δεδομένα ακόμα.')); return; }
    var W = 600, H = 240, L = 44, R = 12, T = 12, B = 26;
    var t = pts.map(function (p) { return Date.parse(p.date + 'T00:00:00Z'); });
    var t0 = t[0], t1 = t[t.length - 1];
    var lo = Math.min(0, Math.min.apply(null, pts.map(function (p) { return p.cum; })));
    var hi = Math.max(0, Math.max.apply(null, pts.map(function (p) { return p.cum; })));
    if (hi === lo) hi = lo + 1;
    function x(i) { return t1 === t0 ? (L + (W - L - R) / 2) : L + (t[i] - t0) / (t1 - t0) * (W - L - R); }
    function y(v) { return T + (hi - v) / (hi - lo) * (H - T - B); }
    var s = svg('svg', { viewBox: '0 0 ' + W + ' ' + H, role: 'img', 'aria-label': 'Καμπύλη κερδών' });
    [lo, 0, hi].filter(function (v, i, a) { return a.indexOf(v) === i; }).forEach(function (v) {
      s.appendChild(svg('line', { x1: L, x2: W - R, y1: y(v), y2: y(v), 'class': v === 0 ? 'zero-line' : 'axis' }));
      var tx = svg('text', { x: L - 6, y: y(v) + 4, 'text-anchor': 'end' });
      tx.textContent = fmtNum(v, 1);
      s.appendChild(tx);
    });
    var d = pts.map(function (p, i) { return (i ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(p.cum).toFixed(1); }).join(' ');
    var last = pts.length - 1;
    s.appendChild(svg('path', { d: d + ' L' + x(last).toFixed(1) + ' ' + y(0) + ' L' + x(0).toFixed(1) + ' ' + y(0) + ' Z', 'class': 'area' }));
    s.appendChild(svg('path', { d: d, 'class': 'line' }));
    var endpoints = [0, last];
    endpoints.forEach(function (i) {
      var c = svg('circle', { cx: x(i), cy: y(pts[i].cum), r: 4, fill: pts[i].cum >= 0 ? '#34d27a' : '#ef5350' });
      var tt = svg('title');
      tt.textContent = pts[i].date + ': ' + fmtUnits(pts[i].cum);
      c.appendChild(tt);
      s.appendChild(c);
    });
    [0, last].forEach(function (i) {
      var tx = svg('text', { x: x(i), y: H - 6, 'text-anchor': i === 0 && last > 0 ? 'start' : (last === 0 ? 'middle' : 'end') });
      tx.textContent = pts[i].date;
      s.appendChild(tx);
    });
    box.appendChild(s);
    var cap = el('p', 'muted', 'Σύνολο: ');
    cap.appendChild(el('span', cls(pts[last].cum), fmtUnits(pts[last].cum)));
    box.appendChild(cap);
  }

  function pickRow(p, withDate) {
    var r = el('div', 'pick');
    r.appendChild(el('div', 'badge ' + p.status, p.status));
    var main = el('div', 'main');
    var head = (data.settings.show_titles && p.title) ? p.title : (p.sport + ' · ' + p.league);
    main.appendChild(el('div', 't', head));
    var sub = (data.settings.show_titles && p.title) ? (p.sport + ' · ' + p.league) : '';
    if (withDate) sub = (sub ? sub + ' · ' : '') + p.date;
    if (sub) main.appendChild(el('div', 's', sub));
    r.appendChild(main);
    var right = el('div', 'r');
    right.appendChild(el('div', null, '@ ' + fmtNum(p.odds, 2) + ' · ' + fmtNum(p.stake_pct, p.stake_pct * 10 % 1 ? 2 : 1) + '%'));
    right.appendChild(el('div', cls(p.units), fmtUnits(p.units)));
    r.appendChild(right);
    return r;
  }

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
    if (!ym) { title.textContent = 'Ημερολόγιο'; cal.appendChild(el('p', 'empty', 'Δεν υπάρχουν δεδομένα ακόμα.')); return; }
    title.textContent = monthLabel(ym);
    WEEKDAYS.forEach(function (w) { cal.appendChild(el('div', 'wd', w)); });
    var p = ym.split('-'), y = +p[0], m = +p[1];
    var first = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7; // Monday first
    var days = new Date(Date.UTC(y, m, 0)).getUTCDate();
    for (var i = 0; i < first; i++) cal.appendChild(el('div'));
    var byDay = groupBy(data.picks, function (q) { return q.date; });
    for (var d = 1; d <= days; d++) {
      var key = ym + '-' + (d < 10 ? '0' : '') + d;
      var ps = byDay[key];
      var b = el('button', 'day', String(d));
      b.type = 'button';
      if (ps) {
        var u = stats(ps).units;
        var r = Math.round(u * 100) / 100;
        b.className += ' has ' + (r > 0 ? 'win' : (r < 0 ? 'loss' : 'flat'));
        if (state.day === key) b.className += ' sel';
        b.setAttribute('aria-label', key + ' ' + fmtUnits(u));
        b.addEventListener('click', (function (k) { return function () { state.day = (state.day === k ? null : k); renderCalendar(); renderDay(); }; })(key));
      } else {
        b.disabled = true;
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
    var s = stats(ps);
    var h = el('h3');
    h.appendChild(el('span', null, state.day + ' · ' + s.wins + 'W-' + s.losses + 'L'));
    h.appendChild(el('span', cls(s.units), fmtUnits(s.units)));
    box.appendChild(h);
    var list = el('div', 'list');
    ps.forEach(function (p) { list.appendChild(pickRow(p, false)); });
    box.appendChild(list);
  }

  function renderTable(id, keyFn, label) {
    var t = $(id);
    clear(t);
    var groups = groupBy(monthPicks(), keyFn);
    var rows = Object.keys(groups).map(function (k) { return { k: k, s: stats(groups[k]) }; })
      .sort(function (a, b) { return b.s.units - a.s.units; });
    var thead = el('tr');
    [label, 'Picks', 'W-L', 'Units', 'ROI'].forEach(function (h) { thead.appendChild(el('th', null, h)); });
    t.appendChild(thead);
    if (!rows.length) {
      var e = el('tr'); var td = el('td', null, '–'); td.colSpan = 5; e.appendChild(td); t.appendChild(e); return;
    }
    rows.forEach(function (r) {
      var tr = el('tr');
      tr.appendChild(el('td', null, r.k));
      tr.appendChild(el('td', null, String(r.s.picks)));
      tr.appendChild(el('td', null, r.s.wins + '-' + r.s.losses));
      tr.appendChild(el('td', cls(r.s.units), fmtUnits(r.s.units)));
      tr.appendChild(el('td', r.s.roi === null ? 'zero' : cls(r.s.roi), fmtRoi(r.s.roi)));
      t.appendChild(tr);
    });
  }

  function fillSelect(sel, firstLabel, values, current) {
    clear(sel);
    var o = el('option', null, firstLabel); o.value = ''; sel.appendChild(o);
    values.forEach(function (v) { var x = el('option', null, v); x.value = v; sel.appendChild(x); });
    sel.value = values.indexOf(current) >= 0 ? current : '';
  }

  function renderList() {
    var box = $('list');
    clear(box);
    var ps = monthPicks().filter(function (p) {
      return (!state.sport || p.sport === state.sport) && (!state.league || p.league === state.league) &&
        (!state.result || p.status === state.result);
    });
    ps = ps.slice().sort(function (a, b) {
      return state.asc ? (a.date < b.date ? -1 : a.date > b.date ? 1 : 0) : (a.date < b.date ? 1 : a.date > b.date ? -1 : 0);
    });
    if (!ps.length) { box.appendChild(el('p', 'empty', 'Κανένα pick με αυτά τα φίλτρα.')); return; }
    ps.forEach(function (p) { box.appendChild(pickRow(p, true)); });
  }

  function uniq(arr) { return arr.filter(function (v, i) { return arr.indexOf(v) === i; }).sort(); }

  function renderAll() {
    renderCards(); renderCalendar(); renderDay();
    renderTable('bySport', function (p) { return p.sport; }, 'Άθλημα');
    renderTable('byLeague', function (p) { return p.league; }, 'Πρωτάθλημα');
    renderList();
  }

  function shiftMonth(delta) {
    var ms = months();
    if (!ms.length) return;
    var cur = currentCalMonth();
    var i = ms.indexOf(cur);
    if (i < 0) i = ms.length - 1;
    var j = Math.max(0, Math.min(ms.length - 1, i + delta));
    state.month = ms[j]; state.day = null;
    $('monthSel').value = state.month;
    renderAll();
  }

  function init() {
    $('brand').textContent = cfg.name || 'SVA CONSULT';
    var tg = $('tg');
    if (cfg.telegramUrl) tg.href = cfg.telegramUrl; else tg.hidden = true;

    var ms = months().reverse();
    var sel = $('monthSel');
    clear(sel);
    var all = el('option', null, 'Όλη η περίοδος'); all.value = 'all'; sel.appendChild(all);
    ms.forEach(function (m) { var o = el('option', null, monthLabel(m)); o.value = m; sel.appendChild(o); });
    state.month = ms.length ? ms[0] : 'all';
    sel.value = state.month;

    fillSelect($('fSport'), 'Όλα τα αθλήματα', uniq(data.picks.map(function (p) { return p.sport; })), '');
    fillSelect($('fLeague'), 'Όλα τα πρωταθλήματα', uniq(data.picks.map(function (p) { return p.league; })), '');

    sel.addEventListener('change', function () { state.month = sel.value; state.day = null; renderAll(); });
    $('prevM').addEventListener('click', function () { shiftMonth(-1); });
    $('nextM').addEventListener('click', function () { shiftMonth(1); });
    $('fSport').addEventListener('change', function (e) { state.sport = e.target.value; renderList(); });
    $('fLeague').addEventListener('change', function (e) { state.league = e.target.value; renderList(); });
    $('fResult').addEventListener('change', function (e) { state.result = e.target.value; renderList(); });
    $('sortBtn').addEventListener('click', function (e) {
      state.asc = !state.asc;
      e.target.textContent = state.asc ? 'Παλαιότερα πρώτα ↑' : 'Νεότερα πρώτα ↓';
      renderList();
    });
    renderCurve();
    renderAll();
  }

  fetch('public.json', { cache: 'no-cache' })
    .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
    .then(function (j) {
      data = j;
      if (!data.picks.length) {
        var st = $('status');
        st.textContent = 'Δεν υπάρχουν ακόμα ολοκληρωμένα αποτελέσματα.';
        st.hidden = false;
      }
      init();
    })
    .catch(function () {
      var st = $('status');
      st.textContent = 'Δεν ήταν δυνατή η φόρτωση των αποτελεσμάτων. Δοκίμασε ξανά αργότερα.';
      st.hidden = false;
    });
})(typeof window !== 'undefined' ? window : globalThis);
