/* Pure calculation helpers (no DOM). Used by app.js and by the node tests.
 * Units: W = stake*(odds-1), L = -stake, V = 0. 1% stake = 1 unit.
 */
(function (root) {
  'use strict';

  var SMALL_SAMPLE = 10; // fewer picks than this => "small sample"
  var MIXED = 'Mixed parlay';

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
    picks.forEach(function (p) { var k = key(p); (m[k] = m[k] || []).push(p); });
    return m;
  }

  /* Oldest first; picks of the same day keep their original order. */
  function chronological(picks) {
    return picks.map(function (p, i) { return { p: p, i: i }; })
      .sort(function (a, b) { return a.p.date < b.p.date ? -1 : a.p.date > b.p.date ? 1 : a.i - b.i; })
      .map(function (x) { return x.p; });
  }

  /* Sort for the list: by date (newest first unless asc); same-day picks keep their file order. */
  function sortPicks(picks, asc) {
    return picks.map(function (p, i) { return { p: p, i: i }; })
      .sort(function (a, b) {
        if (a.p.date !== b.p.date) return (a.p.date < b.p.date ? -1 : 1) * (asc ? 1 : -1);
        return a.i - b.i;
      }).map(function (x) { return x.p; });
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

  function addDays(iso, n) {
    var d = new Date(iso + 'T00:00:00Z');
    d.setUTCDate(d.getUTCDate() + n);
    return d.toISOString().slice(0, 10);
  }

  /* Curve for the last `days` days (anchored at the newest pick), rebased to 0 at the window start.
   * days = 0 means everything (not rebased). */
  function curveRange(curve, days) {
    if (!curve.length || !days) return curve;
    var last = curve[curve.length - 1].date;
    var cutoff = addDays(last, -days); // window = the `days` days after the cutoff
    var base = 0;
    var inside = [];
    curve.forEach(function (pt) {
      if (pt.date <= cutoff) base = pt.cum; else inside.push({ date: pt.date, cum: pt.cum - base });
    });
    return [{ date: cutoff, cum: 0 }].concat(inside);
  }

  /* Average odds (W+L), streaks (voids ignored) and max drawdown (end-of-day cumulative units). */
  function extraStats(picks) {
    var chrono = chronological(picks);
    var wl = chrono.filter(function (p) { return p.status === 'W' || p.status === 'L'; });
    var bestW = 0, bestL = 0, run = 0, runType = null;
    wl.forEach(function (p) {
      if (p.status === runType) run++; else { runType = p.status; run = 1; }
      if (runType === 'W') bestW = Math.max(bestW, run); else bestL = Math.max(bestL, run);
    });
    var peak = 0, dd = 0;
    equityCurve(chrono).forEach(function (pt) {
      peak = Math.max(peak, pt.cum);
      dd = Math.max(dd, peak - pt.cum);
    });
    return {
      avgOdds: wl.length ? wl.reduce(function (s, p) { return s + p.odds; }, 0) / wl.length : null,
      bestWinStreak: bestW,
      worstLossStreak: bestL,
      currentStreak: { type: runType, len: runType ? run : 0 },
      maxDrawdown: dd
    };
  }

  /* Rows for the sport / league tables: most picks first. */
  function tableRows(picks, key) {
    var g = groupBy(picks, key);
    return Object.keys(g).map(function (name) {
      var s = stats(g[name]);
      return { name: name, picks: s.picks, wins: s.wins, losses: s.losses, voids: s.voids,
        units: s.units, roi: s.roi, small: s.picks < SMALL_SAMPLE };
    }).sort(function (a, b) {
      return (b.picks - a.picks) || (b.units - a.units) || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0);
    });
  }

  /* ---------- extra analytics for the charts ---------- */

  var ODDS_BUCKETS = [['lt150', null, 1.5], ['150_179', 1.5, 1.8], ['180_199', 1.8, 2.0],
    ['200_249', 2.0, 2.5], ['ge250', 2.5, null]];

  /* Win rate by odds range over W+L picks, with the break-even rate (mean of 100/odds). */
  function oddsRanges(picks) {
    var wl = picks.filter(function (p) { return p.status === 'W' || p.status === 'L'; });
    return ODDS_BUCKETS.map(function (b) {
      var ps = wl.filter(function (p) { return (b[1] === null || p.odds >= b[1]) && (b[2] === null || p.odds < b[2]); });
      var w = ps.filter(function (p) { return p.status === 'W'; }).length;
      return {
        id: b[0], lo: b[1], hi: b[2], picks: ps.length, wins: w, losses: ps.length - w,
        winPct: ps.length ? w / ps.length * 100 : null,
        breakEven: ps.length ? ps.reduce(function (s, p) { return s + 100 / p.odds; }, 0) / ps.length : null,
        small: ps.length < SMALL_SAMPLE
      };
    });
  }

  function windowStats(picks, fromIso, toIso) {
    return stats(picks.filter(function (p) { return p.date >= fromIso && p.date <= toIso; }));
  }

  /* Units / ROI over the last `days` days, ending at the newest pick date (matches the exporter). */
  function rollingSummary(picks, days) {
    if (!picks.length) return { from: null, to: null, picks: 0, units: 0, roi: null };
    var last = picks.reduce(function (m, p) { return p.date > m ? p.date : m; }, '');
    var from = addDays(last, -(days - 1));
    var s = windowStats(picks, from, last);
    return { from: from, to: last, picks: s.picks, units: s.units, roi: s.roi };
  }

  /* Rolling ROI series: one point per pick day, once the window holds at least minPicks W+L picks. */
  function rollingRoiSeries(picks, days, minPicks) {
    var dates = Object.keys(groupBy(picks, function (p) { return p.date; })).sort();
    var out = [];
    dates.forEach(function (d) {
      var s = windowStats(picks, addDays(d, -(days - 1)), d);
      if (s.wins + s.losses >= minPicks && s.roi !== null) out.push({ date: d, roi: s.roi, picks: s.wins + s.losses });
    });
    return out;
  }

  function yearsOf(picks) {
    var seen = {};
    picks.forEach(function (p) { seen[p.date.slice(0, 4)] = true; });
    return Object.keys(seen).sort();
  }

  /* Calendar-year heatmap grid: weeks (columns) x 7 weekdays (Monday first). Cells outside the year are null. */
  function heatGrid(picks, year) {
    var byDay = groupBy(picks.filter(function (p) { return p.date.slice(0, 4) === String(year); }), function (p) { return p.date; });
    var jan1 = new Date(Date.UTC(+year, 0, 1));
    var offset = (jan1.getUTCDay() + 6) % 7;
    var start = addDays(String(year) + '-01-01', -offset);
    var end = String(year) + '-12-31';
    var weeks = [];
    var cur = start;
    while (cur <= end || weeks.length === 0) {
      var col = [];
      for (var r = 0; r < 7; r++) {
        var day = addDays(cur, r);
        var inYear = day.slice(0, 4) === String(year);
        col.push({
          date: inYear ? day : null,
          units: inYear && byDay[day] ? stats(byDay[day]).units : null,
          picks: inYear && byDay[day] ? byDay[day].length : 0
        });
      }
      weeks.push(col);
      cur = addDays(cur, 7);
    }
    return weeks;
  }

  /* Cumulative units per day for the picks of one month: [{date, cum}] */
  function monthCurve(picks, ym) {
    return equityCurve(picks.filter(function (p) { return p.date.slice(0, 7) === ym; }));
  }

  var api = {
    ODDS_BUCKETS: ODDS_BUCKETS, oddsRanges: oddsRanges, rollingSummary: rollingSummary,
    rollingRoiSeries: rollingRoiSeries, yearsOf: yearsOf, heatGrid: heatGrid, monthCurve: monthCurve, addDays: addDays,
    SMALL_SAMPLE: SMALL_SAMPLE, MIXED: MIXED, pickUnits: pickUnits, stats: stats, groupBy: groupBy,
    chronological: chronological, sortPicks: sortPicks, equityCurve: equityCurve, curveRange: curveRange,
    extraStats: extraStats, tableRows: tableRows
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.SVALogic = api;
})(typeof window !== 'undefined' ? window : globalThis);
