// Usage: node tests/check_public.js [public.json]
// Recomputes every total in public.json from its picks (with the same code the
// page uses) and fails on any mismatch, any pending/unknown pick, or title leak.
const fs = require('fs');
const path = require('path');
const app = require('../app.js');

const file = process.argv[2] || path.join(__dirname, '..', 'public.json');
const d = JSON.parse(fs.readFileSync(file, 'utf8'));
let bad = 0;
const fail = (m) => { console.error('FAIL: ' + m); bad++; };
const near = (a, b) => (a === null && b === null) || (a !== null && b !== null && Math.abs(a - b) < 0.011);

d.picks.forEach((p, i) => {
  if (!['W', 'L', 'V'].includes(p.status)) fail(`pick ${i} has status ${p.status}`);
  if (!d.settings.show_titles && 'title' in p) fail(`pick ${i} leaks a title`);
  if (Math.abs(p.units - app.pickUnits(p)) > 1e-3) fail(`pick ${i} units mismatch`);
});

function cmp(label, pre, picks) {
  const s = app.stats(picks);
  if (pre.picks !== s.picks || pre.wins !== s.wins || pre.losses !== s.losses || pre.voids !== s.voids) fail(label + ' counts');
  if (!near(pre.units, s.units)) fail(`${label} units ${pre.units} vs ${s.units}`);
  if (!near(pre.roi_pct, s.roi)) fail(`${label} roi ${pre.roi_pct} vs ${s.roi}`);
  if (!near(pre.hit_pct, s.hit)) fail(`${label} hit ${pre.hit_pct} vs ${s.hit}`);
}
cmp('all', d.totals.all, d.picks);
const byM = app.groupBy(d.picks, (p) => p.date.slice(0, 7));
Object.keys(byM).forEach((m) => cmp('month ' + m, d.totals.months[m], byM[m]));
if (Object.keys(d.totals.months).length !== Object.keys(byM).length) fail('month set differs');

console.log(bad ? `${bad} problem(s)` : `OK: ${d.picks.length} picks, totals consistent`);
process.exit(bad ? 1 : 0);
