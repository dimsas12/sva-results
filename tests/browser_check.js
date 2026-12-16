// Usage: node tests/browser_check.js        (needs playwright; dev only)
// Env: BASE_URL (default: serve this folder locally), SHOTS (directory for screenshots).
// Checks both languages end to end at a 360px viewport.
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const I = require('../i18n.js');

const root = path.join(__dirname, '..');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml' };
let base = process.env.BASE_URL;
const shots = process.env.SHOTS;
let srv;
if (!base) {
  srv = http.createServer((q, r) => {
    let f = path.join(root, decodeURIComponent(q.url.split('?')[0]));
    if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
    fs.readFile(f, (e, b) => {
      if (e) { r.writeHead(404); r.end(); }
      else { r.writeHead(200, { 'content-type': types[path.extname(f)] || 'text/plain' }); r.end(b); }
    });
  }).listen(8124);
  base = 'http://localhost:8124/';
}
const GREEK = /[Ͱ-Ͽἀ-῿]/;
let bad = 0;
const ok = (c, m) => { if (!c) { console.error('FAIL: ' + m); bad++; } else console.log('ok  : ' + m); };

// page text without user data (pick rows)
const visibleText = (pg) => pg.evaluate(() => {
  const c = document.body.cloneNode(true);
  // remove user data: pick rows, table data cells and the league/sport option names
  c.querySelectorAll('#list,#dayDetail,script,noscript,td,#fSport option:not(:first-child),#fLeague option:not(:first-child)').forEach((n) => n.remove());
  return c.innerText + ' ' + Array.from(c.querySelectorAll('[aria-label],[title]'))
    .map((n) => (n.getAttribute('aria-label') || '') + ' ' + (n.getAttribute('title') || '')).join(' ');
});

(async () => {
  const b = await chromium.launch();
  async function open(url, opts) {
    const ctx = await b.newContext(Object.assign({ viewport: { width: 360, height: 800 }, deviceScaleFactor: 1, hasTouch: true }, opts || {}));
    const pg = await ctx.newPage();
    const errs = [];
    pg.on('pageerror', (e) => errs.push(e.message));
    pg.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
    pg.on('requestfailed', (r) => errs.push('requestfailed ' + r.url()));
    await pg.goto(url);
    await pg.waitForSelector('.day.has', { timeout: 8000 });
    return { pg, errs, ctx };
  }

  // 1. Greek (default) at 360px
  let { pg, errs, ctx } = await open(base, { locale: 'el-GR' });
  ok(await pg.evaluate(() => document.documentElement.lang) === 'el', 'el-GR browser starts in Greek');
  ok((await pg.title()) === I.el['meta.title'], 'Greek <title>');
  ok(await pg.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'no horizontal overflow at 360px');
  const box = await (await pg.$('#langEn')).boundingBox();
  ok(box && box.x + box.width <= 360 && box.height >= 44, 'language switch visible, touch-sized, on mobile');
  const cta = await pg.$eval('a[data-tg]', (a) => a.href);
  ok(cta === 'https://t.me/svaconsult', 'Telegram button uses config.js (' + cta + ')');
  ok((await pg.$$('a[data-tg]')).length === 2, 'Telegram button at top and bottom');
  ok(/Τελευταία ενημέρωση:/.test(await pg.innerText('#updated')), 'updated line shown');
  ok(/Δωρεάν picks κάθε μέρα/.test(await pg.innerText('.top')), 'top text "Δωρεάν picks κάθε μέρα"');
  const elText = await visibleText(pg);
  const leaks = Object.keys(I.en).filter((k) => !I.NEUTRAL.includes(k) && !k.startsWith('sport.') && !k.startsWith('month.') &&
    !k.startsWith('wd.') && I.en[k].length > 4 && elText.includes(I.en[k]));
  ok(leaks.length === 0, 'no English UI text left in Greek mode' + (leaks.length ? ' -> ' + leaks.join(',') : ''));
  const sportTable = await pg.innerText('#bySport');
  ok(/Μπάσκετ/.test(sportTable) && /Συνδυαστικά/.test(sportTable), 'sports translated to Greek, mixed row "Συνδυαστικά"');
  ok(/μικρό δείγμα/.test(sportTable), '"μικρό δείγμα" tag on small samples');
  ok(await pg.$$eval('#bySport tr.small td.dim', (n) => n.length) > 0, 'ROI grey for small samples');
  ok((await pg.$$eval('#byLeague tr td:first-child', (n) => n.filter((x) => /Συνδυαστικά/.test(x.textContent)).length)) === 1, 'one mixed row in league table');
  ok(/,/.test(await pg.innerText('#cards')), 'Greek decimal comma');
  ok(errs.length === 0, 'no console errors (el): ' + JSON.stringify(errs));
  if (shots) await pg.screenshot({ path: path.join(shots, 'el-360.png'), fullPage: true });

  // 2. switch to English in place
  await pg.click('#langEn');
  ok(await pg.evaluate(() => document.documentElement.lang) === 'en', 'switch sets <html lang=en>');
  ok((await pg.title()) === I.en['meta.title'], 'English <title> after switch');
  ok(await pg.$eval('#m-ogt', (m) => m.content) === I.en['meta.title'], 'og:title switches');
  ok(await pg.$eval('#m-ogd', (m) => m.content) === I.en['meta.desc'], 'og:description switches');
  const enText = await visibleText(pg);
  ok(!GREEK.test(enText), 'no Greek left in English mode' + (GREEK.test(enText) ? ' -> ' + enText.match(/.{0,30}[Ͱ-Ͽ]+.{0,20}/)[0] : ''));
  ok(/\.\d\d/.test(await pg.innerText('#cards')), 'English decimal point');
  ok(await pg.evaluate(() => localStorage.getItem('sva_lang')) === 'en', 'choice stored in localStorage');
  ok(/Past results do not guarantee future ones\. 18\+ only\. Gamble responsibly\./.test(await pg.innerText('footer')), 'English footer');
  ok(/Mixed parlays/.test(await pg.innerText('#bySport')), '"Mixed parlays" row in English');
  ok(/Last updated:/.test(await pg.innerText('#updated')), 'English updated line');
  ok(/January|February|March|April|May|June|July|August|September|October|November|December/.test(await pg.innerText('#calTitle')), 'English month name in calendar');
  ok(/Mon/.test(await pg.innerText('#cal')), 'English weekday names');

  // 3. interactions (English)
  await pg.click('#rangeSeg button[data-range="30"]');
  ok(await pg.$eval('#rangeSeg button[data-range="30"]', (x) => x.getAttribute('aria-pressed')) === 'true', '30-day range selectable');
  ok(/In this period/.test(await pg.innerText('#curve')), 'range caption');
  const svgEl = await pg.$('.curve-svg');
  await svgEl.scrollIntoViewIfNeeded();
  const sb = await svgEl.boundingBox();
  await pg.mouse.move(sb.x + sb.width * 0.6, sb.y + sb.height * 0.5);
  ok(await pg.$eval('.tip', (g) => g.getAttribute('visibility')) === 'visible', 'tooltip appears on hover');
  const tipText = await pg.$eval('.tiptext', (x) => x.textContent);
  ok(/\d{4}: [+-]?\d+\.\d\du/.test(tipText), 'tooltip shows date and units (' + tipText + ')');
  await pg.click('#rangeSeg button[data-range="0"]');
  await pg.click('#byMonth tr:nth-child(3) .linkbtn');
  const sel = await pg.$eval('#monthSel', (s) => s.value);
  ok(/^\d{4}-\d{2}$/.test(sel), 'clicking a month in the table selects it (' + sel + ')');
  ok(await pg.$$eval('#list .pick', (n) => n.length) > 0, 'list shows picks of that month');
  await pg.selectOption('#monthSel', 'all');
  ok(await pg.$$eval('#list .pick', (n) => n.length) === 50, 'list paginated at 50');
  await pg.click('#moreBtn');
  ok(await pg.$$eval('#list .pick', (n) => n.length) === 100, '"Show more" adds 50');
  ok(await pg.$$eval('#list .badge', (n) => n.every((x) => ['W', 'L', 'V'].includes(x.textContent))), 'no pending badges in list');
  ok(await pg.$$eval('#list .chip.date', (n) => n.length) === 100, 'date chips present');
  ok(await pg.$$eval('#list .more', (n) => n.length) > 0, '"more" toggles for long titles');
  await pg.click('#list .more');
  ok(await pg.$eval('#list .more', (x) => x.getAttribute('aria-expanded')) === 'true', 'long title expands');
  await pg.selectOption('#fResult', 'L');
  ok(await pg.$$eval('#list .badge', (n) => n.length > 0 && n.every((x) => x.textContent === 'L')), 'result filter L');
  await pg.click('.day.has');
  ok(!(await pg.$eval('#dayDetail', (e) => e.hidden)), 'day detail opens');
  ok(errs.length === 0, 'no console errors (en switch): ' + JSON.stringify(errs));
  if (shots) await pg.screenshot({ path: path.join(shots, 'en-360.png'), fullPage: true });
  await ctx.close();

  // 4. persistence + first-visit rules
  ({ pg, errs, ctx } = await open(base, { locale: 'en-US' }));
  ok(await pg.evaluate(() => document.documentElement.lang) === 'en', 'non-Greek browser starts in English');
  await pg.click('#langEl');
  await pg.reload();
  await pg.waitForSelector('.day.has');
  ok(await pg.evaluate(() => document.documentElement.lang) === 'el', 'stored choice (el) wins on next visit');
  await ctx.close();
  ({ pg, errs, ctx } = await open(base + '?lang=en', { locale: 'el-GR' }));
  ok(await pg.evaluate(() => document.documentElement.lang) === 'en', '?lang=en forces English');
  await ctx.close();
  ({ pg, errs, ctx } = await open(base + 'en/', { locale: 'el-GR' }));
  ok(await pg.evaluate(() => document.documentElement.lang) === 'en', '/en/ page opens in English');
  ok(errs.length === 0, 'no console errors (/en/): ' + JSON.stringify(errs));
  ok(!GREEK.test(await visibleText(pg)), 'no Greek on /en/');
  await ctx.close();

  // 5. blocked localStorage must not break the page
  ctx = await b.newContext({ viewport: { width: 360, height: 800 }, locale: 'el-GR' });
  await ctx.addInitScript(() => { Object.defineProperty(window, 'localStorage', { get() { throw new Error('blocked'); } }); });
  pg = await ctx.newPage();
  errs = [];
  pg.on('pageerror', (e) => errs.push(e.message));
  await pg.goto(base);
  await pg.waitForSelector('.day.has');
  await pg.click('#langEn');
  ok(errs.length === 0 && await pg.evaluate(() => document.documentElement.lang) === 'en', 'works with localStorage blocked');
  await ctx.close();

  await b.close();
  if (srv) srv.close();
  console.log(bad ? bad + ' FAILED' : 'ALL OK');
  process.exit(bad ? 1 : 0);
})();
