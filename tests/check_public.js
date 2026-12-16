// Usage: node tests/check_public.js [public.json]
// Recomputes every number in public.json with the same code the page uses and fails on any
// mismatch, any pending/unknown pick, a title leak, an untranslated sport or a bad mixed flag.
const fs = require('fs');
const path = require('path');
const L = require('../logic.js');
const I = require('../i18n.js');

const file = process.argv[2] || path.join(__dirname, '..', 'public.json');
const d = JSON.parse(fs.readFileSync(file, 'utf8'));
let bad = 0;
const fail = (m) => { console.error('FAIL: ' + m); bad++; };
const near = (a, b, tol) => (a === null && b === null) || (a !== null && b !== null && Math.abs(a - b) <= (tol || 0.011));

if (!/^\d{4}-\d{2}-\d{2}$/.test(d.updated || '')) fail('missing/invalid "updated" date');

d.picks.forEach((p, i) => {
  if (!['W', 'L', 'V'].includes(p.status)) fail(`pick ${i} has status ${p.status}`);
  if (!d.settings.show_titles && 'title' in p) fail(`pick ${i} leaks a title`);
  if (Math.abs(p.units - L.pickUnits(p)) > 1e-3) fail(`pick ${i} units mismatch`);
  if ((p.league === L.MIXED) !== p.mixed) fail(`pick ${i} mixed flag inconsistent`);
  if (p.sport === L.MIXED && !p.mixed) fail(`pick ${i} mixed sport but not flagged`);
  if (/\+/.test(p.sport + p.league)) fail(`pick ${i} still has a combined name: ${p.sport} / ${p.league}`);
});
for (let i = 1; i < d.picks.length; i++) {
  if (d.picks[i].date < d.picks[i - 1].date) { fail('picks are not oldest-first'); break; }
}

function cmp(label, pre, picks) {
  const s = L.stats(picks);
  if (pre.picks !== s.picks || pre.wins !== s.wins || pre.losses !== s.losses || pre.voids !== s.voids) fail(label + ' counts');
  if (!near(pre.units, s.units)) fail(`${label} units ${pre.units} vs ${s.units}`);
  if (!near(pre.roi_pct, s.roi)) fail(`${label} roi ${pre.roi_pct} vs ${s.roi}`);
  if (!near(pre.hit_pct, s.hit)) fail(`${label} hit ${pre.hit_pct} vs ${s.hit}`);
}
cmp('all', d.totals.all, d.picks);
const byM = L.groupBy(d.picks, (p) => p.date.slice(0, 7));
Object.keys(byM).forEach((m) => cmp('month ' + m, d.totals.months[m], byM[m]));
if (Object.keys(d.totals.months).length !== Object.keys(byM).length) fail('month set differs');

// extra stats (python vs js)
const x = L.extraStats(d.picks), a = d.totals.all;
if (!near(a.avg_odds, x.avgOdds)) fail(`avg odds ${a.avg_odds} vs ${x.avgOdds}`);
if (a.best_win_streak !== x.bestWinStreak) fail('best win streak');
if (a.worst_loss_streak !== x.worstLossStreak) fail('worst loss streak');
if (a.current_streak.type !== x.currentStreak.type || a.current_streak.len !== x.currentStreak.len) fail('current streak');
if (!near(a.max_drawdown, x.maxDrawdown)) fail(`drawdown ${a.max_drawdown} vs ${x.maxDrawdown}`);

// sport / league tables (sorted by picks, small-sample flag)
[['sports', (p) => p.sport], ['leagues', (p) => p.league]].forEach(([key, fn]) => {
  const pre = d.totals[key], js = L.tableRows(d.picks, fn);
  if (pre.length !== js.length) { fail(key + ' row count'); return; }
  pre.forEach((r, i) => {
    const j = js[i];
    if (r.name !== j.name || r.picks !== j.picks || r.wins !== j.wins || r.losses !== j.losses) fail(`${key} row ${i} (${r.name})`);
    if (!near(r.units, j.units) || !near(r.roi_pct, j.roi)) fail(`${key} row ${i} units/roi`);
    if (r.small_sample !== (r.picks < L.SMALL_SAMPLE)) fail(`${key} row ${i} small_sample flag`);
    if (i && pre[i - 1].picks < r.picks) fail(`${key} not sorted by picks`);
  });
  if (pre.reduce((s, r) => s + r.picks, 0) !== d.picks.length) fail(key + ' do not add up to total');
});
const leagueNames = d.totals.leagues.map((r) => r.name);
if (new Set(leagueNames.map((n) => n.toLowerCase())).size !== leagueNames.length) fail('league names differ only by case');

// every sport has a translation in both languages
d.totals.sports.forEach((r) => ['el', 'en'].forEach((l) => {
  if (!I[l]['sport.' + r.name]) fail(`sport "${r.name}" has no ${l} translation`);
}));

// new fields: today (count only), odds ranges, rolling 30d, optional posted_at
if (d.today !== undefined) {
  if (JSON.stringify(Object.keys(d.today).sort()) !== '["count","date"]') fail('today must contain only date and count');
  if (!Number.isInteger(d.today.count) || d.today.count < 0) fail('today.count invalid');
}
const odr = L.oddsRanges(d.picks);
if (!d.totals.odds_ranges || d.totals.odds_ranges.length !== odr.length) fail('odds_ranges missing');
else d.totals.odds_ranges.forEach((r, i) => {
  if (r.picks !== odr[i].picks || r.wins !== odr[i].wins || r.losses !== odr[i].losses) fail(`odds range ${i} counts`);
  if (!near(r.win_pct, odr[i].winPct) || !near(r.breakeven_pct, odr[i].breakEven)) fail(`odds range ${i} win/breakeven`);
});
const roll = L.rollingSummary(d.picks, 30), rp = d.totals.rolling_30d;
if (!rp) fail('rolling_30d missing');
else if (rp.picks !== roll.picks || !near(rp.units, roll.units)) fail(`rolling_30d ${rp.picks}/${rp.units} vs ${roll.picks}/${roll.units}`);
d.picks.forEach((p, i) => {
  if ('posted_at' in p && !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}Z$/.test(p.posted_at)) fail(`pick ${i} posted_at format`);
});
const SECRET = /(github_pat_|ghp_|ghs_|gho_|BEGIN [A-Z ]*PRIVATE KEY|Bearer\s+[A-Za-z0-9._-]{20,})/;
if (SECRET.test(JSON.stringify(d))) fail('public.json contains a token-like string');

console.log(bad ? `${bad} problem(s)` : `OK: ${d.picks.length} picks, totals/tables/streaks consistent`);
process.exit(bad ? 1 : 0);
