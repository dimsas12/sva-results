// Usage: node tests/check_i18n.js
// Verifies the translation file, that no text is hard-coded outside it, and that the generated
// pages on disk are exactly what tools/gen_pages.js produces from the template + i18n + config.
const fs = require('fs');
const path = require('path');
const I = require('../i18n.js');
const gen = require('../tools/gen_pages.js');

const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const GREEK = /[Ͱ-Ͽἀ-῿]/;
const BANNED = [/risk[- ]?free/i, /sure ?bet/i, /guaranteed (profit|win|income)/i, /easy money/i, /get rich/i,
  /εγγυημέν[οα]\s+κέρδ/i, /σίγουρ[οα]\s+(κέρδ|στοίχημα)/i, /χωρίς\s+ρίσκο/i, /εύκολα\s+λεφτά/i, /βγάλε\s+(λεφτά|χρήματα)/i];
// the sport template serves three pages, so its {{PAGE}} keys are expanded once per page
const SPORTS = ['nba', 'europe', 'football'];
const tpl = ['layout.template', 'home.template'].map((n) => read(`tools/${n}.html`))
  .concat(SPORTS.map((g) => read('tools/sport.template.html').split('{{PAGE}}').join(g))).join('\n');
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
  BANNED.forEach((re) => { if (re.test(a) || re.test(b)) fail(`"${k}" uses promise wording (${re}): ${a} / ${b}`); });
});


// letter-case problems: a capital "I" inside a word (e.g. "In", "JoIn"), mixed scripts inside one word,
// or a capital letter in the middle of a Greek word. A capital I stays only at the start of a sentence/label,
// the pronoun "I", or an allowed proper noun.
const I_ALLOWED = new Set(['Ice', 'Italy', 'Inter']);
['el', 'en'].forEach((lang) => Object.keys(I[lang]).forEach((k) => {
  const str = I[lang][k];
  if (typeof str !== 'string') return;
  if (/[a-zα-ωά-ώ]I[a-zα-ωά-ώ]/.test(str)) fail(`${lang} "${k}": capital I inside a word: ${str}`);
  if (/[α-ωά-ώ][Α-ΩΆ-Ώ]/.test(str)) fail(`${lang} "${k}": capital letter inside a Greek word: ${str}`);
  (str.match(/[\wͰ-Ͽ]+/g) || []).forEach((w) => {
    if (/[Ͱ-Ͽ]/.test(w) && /[A-Za-z]/.test(w)) fail(`${lang} "${k}": word mixes Greek and Latin letters: ${w}`);
  });
  const re = /\bI[a-z]+\b/g; let m;
  while ((m = re.exec(str))) {
    const before = str.slice(0, m.index);
    const sentenceStart = m.index === 0 || /[.!?:]\s+$/.test(before);
    if (!sentenceStart && !I_ALLOWED.has(m[0])) fail(`${lang} "${k}": "${m[0]}" starts with a capital I mid-sentence: ${str}`);
  }
}));
// owner-editable texts in config.js follow the same rule
(function () {
  const ctx = { window: {} }; require('vm').runInNewContext(read('config.js'), ctx);
  const walk = (v, p) => {
    if (typeof v === 'string') {
      if (/^https?:\/\//.test(v)) return;
      if (/[a-zα-ωά-ώ]I[a-zα-ωά-ώ]/.test(v)) fail(`config.js ${p}: capital I inside a word: ${v}`);
    } else if (v && typeof v === 'object') Object.keys(v).forEach((k) => walk(v[k], p + '.' + k));
  };
  walk(ctx.window.SITE_CONFIG || ctx.SITE_CONFIG, 'SITE_CONFIG');
})();
// plain text nodes in the template (outside tags, scripts, noscript) must not have the problem either
const tplText = tpl.replace(/<script[\s\S]*?<\/script>|<noscript[\s\S]*?<\/noscript>|<!--[\s\S]*?-->/g, ' ').replace(/<[^>]*>/g, ' ');
if (/[a-z]I[a-z]/.test(tplText)) fail('template text contains a capital I inside a word');

// every key referenced by the template or code must exist, and every key must be used
const used = new Set();
const app = read('app.js');
(tpl.match(/data-i18n="[^"]+"/g) || []).forEach((m) => used.add(m.slice(11, -1)));
(tpl.match(/data-i18n-attr="[^"]+"/g) || []).forEach((m) =>
  m.slice(16, -1).split(',').forEach((p) => used.add(p.split(':')[1])));
(app.match(/\bt\('([^']+)'/g) || []).forEach((m) => { const k = m.slice(3, -1); if (!k.endsWith('.')) used.add(k); });
['meta.home.title', 'meta.home.desc'].forEach((k) => used.add(k));
for (let i = 1; I.el['faq.q' + i]; i++) { used.add('faq.q' + i); used.add('faq.a' + i); }
for (let i = 1; i <= 12; i++) used.add('month.' + i);
used.add('months.open');
SPORTS.forEach((g) => { used.add(`meta.${g}.title`); used.add(`meta.${g}.desc`); });
(read('tools/gen_pages.js').match(/\b(?:el|en)\['([^']+)'\]/g) || []).forEach((m) => used.add(m.slice(4, -2)));
used.forEach((k) => { if (!(k in I.en)) fail(`key "${k}" used in code/template but not defined`); });
kEn.forEach((k) => { if (!used.has(k) && !k.startsWith('sport.')) fail(`key "${k}" is defined but never used`); });

// no hard-coded Greek in code or template (noscript fallback is the one allowed exception)
['app.js', 'sw.js'].forEach((f) => { if (GREEK.test(read(f))) fail(f + ' contains Greek text'); });
tpl.split('\n').filter((l) => GREEK.test(l) && !/<noscript>/.test(l)).forEach((l) => fail('template has hard-coded Greek: ' + l.trim()));

// generated files on disk must equal the generator output
const out = gen.all();
Object.keys(out).forEach((f) => { if (read(f) !== out[f]) fail(`${f} is out of date: run node tools/gen_pages.js`); });
if (!read('index.html').includes(`<title>${I.el['meta.home.title']}</title>`)) fail('index.html <title> differs from i18n el');
if (!read('en/index.html').includes(`<title>${I.en['meta.home.title']}</title>`)) fail('en/index.html <title> differs from i18n en');
if (I.en['footer.disclaimer'] !== 'Past results do not guarantee future ones. 21+ only. Gamble responsibly.') fail('EN disclaimer text changed');
if (I.el['footer.disclaimer'] !== 'Τα αποτελέσματα του παρελθόντος δεν εγγυώνται τα μελλοντικά. Μόνο για 21+. Παίξε υπεύθυνα.') fail('EL disclaimer text changed');

// single picks are public: only these fields, so the pick itself can never leak
const SINGLE_KEYS = ['match', 'sport', 'league', 'odds', 'price', 'starts', 'url'];
JSON.parse(read('singles.json')).forEach((x, i) => {
  Object.keys(x).forEach((k) => { if (!SINGLE_KEYS.includes(k)) fail(`singles.json #${i}: field "${k}" is not allowed (it would be public)`); });
  SINGLE_KEYS.forEach((k) => { if (!(k in x)) fail(`singles.json #${i}: missing "${k}"`); });
  if (!/(Z|[+-]\d\d:\d\d)$/.test(x.starts || '')) fail(`singles.json #${i}: "starts" needs a time zone offset`);
});

// the headline claim must match the months in config.js
const rec = gen.loadConfig().record.positive;
['el', 'en'].forEach((l) => { if (!I[l]['hero.title'].startsWith(rec.length + ' ') || !I[l]['months.note'].includes(rec[rec.length - 1].slice(0, 4))) fail(`${l}: hero.title / months.note do not match record.positive in config.js`); });
rec.forEach((m, i) => { if (i && (+m.slice(5) - +rec[i - 1].slice(5) + 12) % 12 !== 1) fail('record.positive has a gap: ' + m); });

// the record of past picks is private: neither the data nor its totals may come back
['public.json', 'picks.json'].forEach((f) => { if (fs.existsSync(path.join(root, f))) fail(`${f} must not be published`); });
Object.keys(out).filter((f) => f.endsWith('.html')).forEach((f) => {
  if (/\bROI\b|\bW-L\b|win rate|net units|καθαρά units|ποσοστό επιτυχίας/i.test(out[f])) fail(`${f} mentions a results figure`);
});

// config must keep the Telegram link
if (!/telegramUrl:\s*["']https:\/\/t\.me\/svaconsult["']/.test(read('config.js'))) fail('telegramUrl in config.js changed');

console.log(bad ? `${bad} problem(s)` : `OK: ${kEl.length} keys, el/en in sync, generated pages current, no hard-coded text`);
process.exit(bad ? 1 : 0);
