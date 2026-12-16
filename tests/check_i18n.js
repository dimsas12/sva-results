// Usage: node tests/check_i18n.js
// Verifies the translation file and that no text is hard-coded outside it.
const fs = require('fs');
const path = require('path');
const I = require('../i18n.js');
const { generate } = require('../tools/gen_en.js');

const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const GREEK = /[Ͱ-Ͽἀ-῿]/;
let bad = 0;
const fail = (m) => { console.error('FAIL: ' + m); bad++; };

const kEl = Object.keys(I.el), kEn = Object.keys(I.en);
kEl.filter((k) => !(k in I.en)).forEach((k) => fail(`key "${k}" missing in en`));
kEn.filter((k) => !(k in I.el)).forEach((k) => fail(`key "${k}" missing in el`));

const ph = (s) => (s.match(/\{\w+\}/g) || []).sort().join(',');
kEl.forEach((k) => {
  const a = I.el[k], b = I.en[k];
  if (typeof a !== 'string' || !a.trim()) fail(`el "${k}" is empty`);
  if (typeof b !== 'string' || !b.trim()) fail(`en "${k}" is empty`);
  if (typeof a !== 'string' || typeof b !== 'string') return;
  if (GREEK.test(b)) fail(`en "${k}" contains Greek: ${b}`);
  const neutral = I.NEUTRAL.includes(k);
  if (!neutral && !GREEK.test(a)) fail(`el "${k}" has no Greek text (untranslated?): ${a}`);
  if (!neutral && a === b) fail(`"${k}" is identical in el and en`);
  if (ph(a) !== ph(b)) fail(`placeholders differ for "${k}"`);
});

// every key that code or HTML refers to must exist, and every key must be used
const used = new Set();
const html = read('index.html');
(html.match(/data-i18n="[^"]+"/g) || []).forEach((m) => used.add(m.slice(11, -1)));
(html.match(/data-i18n-attr="[^"]+"/g) || []).forEach((m) =>
  m.slice(16, -1).split(',').forEach((p) => used.add(p.split(':')[1])));
const app = read('app.js');
(app.match(/\bt\('([^']+)'/g) || []).forEach((m) => { const k = m.slice(3, -1); if (!k.endsWith('.')) used.add(k); });
(app.match(/showStatus\('([^']+)'/g) || []).forEach((m) => used.add(m.slice(12, -1)));
['meta.title', 'meta.desc', 'streak.W', 'streak.L', 'pick.status.W', 'pick.status.L', 'pick.status.V',
  'sport.Mixed parlay'].forEach((k) => used.add(k));
for (let i = 1; i <= 12; i++) used.add('month.' + i);
for (let i = 1; i <= 7; i++) used.add('wd.' + i);
used.forEach((k) => { if (!(k in I.en)) fail(`key "${k}" used in code/HTML but not defined`); });
kEn.forEach((k) => {
  if (!used.has(k) && !k.startsWith('sport.')) fail(`key "${k}" is defined but never used`);
});

// no hard-coded Greek in code
['app.js', 'logic.js'].forEach((f) => { if (GREEK.test(read(f))) fail(f + ' contains Greek text'); });
const htmlGreek = html.split('\n').filter((l) => GREEK.test(l) && !/<title>|name="description"|og:title|og:description|twitter:title|twitter:description|<noscript>/.test(l));
htmlGreek.forEach((l) => fail('index.html has hard-coded Greek outside meta/noscript: ' + l.trim()));

// en/index.html must be the generated copy of index.html
if (read('en/index.html') !== generate(html)) fail('en/index.html is out of date: run node tools/gen_en.js');
// default page meta equals the el strings; en page meta equals the en strings
if (!html.includes(`<title>${I.el['meta.title']}</title>`)) fail('index.html <title> differs from i18n el');
if (!read('en/index.html').includes(`<title>${I.en['meta.title']}</title>`)) fail('en/index.html <title> differs from i18n en');
if (!/footer\.disclaimer/.test(html)) fail('footer disclaimer missing');
if (I.en['footer.disclaimer'] !== 'Past results do not guarantee future ones. 18+ only. Gamble responsibly.') fail('EN disclaimer text changed');

console.log(bad ? `${bad} problem(s)` : `OK: ${kEl.length} keys, el/en in sync, no hard-coded text`);
process.exit(bad ? 1 : 0);
