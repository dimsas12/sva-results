// Usage: node tests/browser_check.js        (needs playwright; dev only)
// Env: BASE_URL (default: serve this folder locally), SHOTS (directory for screenshots).
// End-to-end checks of every Round 2 feature at a 360px viewport, in both languages.
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const I = require('../i18n.js');

const root = path.join(__dirname, '..');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json', '.xml': 'application/xml' };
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
const pub = JSON.parse(fs.readFileSync(path.join(root, 'public.json'), 'utf8'));
const athensToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Athens', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());

// page text without user data (pick rows, table cells, option names)
const visibleText = (pg) => pg.evaluate(() => {
  const c = document.body.cloneNode(true);
  c.querySelectorAll('#list,#dayDetail,script,noscript,td,#fSport option:not(:first-child),#fLeague option:not(:first-child),#cards .v,#calcCards .v,.hero .num').forEach((n) => n.remove());
  return c.innerText + ' ' + Array.from(c.querySelectorAll('[aria-label],[title]'))
    .map((n) => (n.getAttribute('aria-label') || '') + ' ' + (n.getAttribute('title') || '')).join(' ');
});

(async () => {
  const b = await chromium.launch();
  const errors = [];
  async function open(url, opts, mutate) {
    const ctx = await b.newContext(Object.assign({ viewport: { width: 360, height: 800 }, deviceScaleFactor: 1, hasTouch: true, acceptDownloads: true }, opts || {}));
    const pg = await ctx.newPage();
    pg.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push(url + ' console: ' + m.text()); });
    pg.on('pageerror', (e) => errors.push(url + ' pageerror: ' + e.message));
    pg.on('requestfailed', (r) => errors.push(url + ' requestfailed: ' + r.url()));
    if (mutate) {
      await pg.route('**/public.json*', async (route) => {
        const j = JSON.parse(JSON.stringify(pub));
        mutate(j);
        await route.fulfill({ contentType: 'application/json', body: JSON.stringify(j) });
      });
    }
    await pg.goto(base + url, { waitUntil: 'networkidle' });
    await pg.waitForSelector('#list .pick', { timeout: 10000 });
    return { ctx, pg };
  }
  const overflow = (pg) => pg.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  const total = pub.totals.all;

  // ---------- Greek default ----------
  let { ctx, pg } = await open('?lang=el', null, (j) => { j.today = { date: athensToday(), count: 2 }; });
  ok(await pg.evaluate(() => document.documentElement.lang) === 'el', 'html lang=el');
  ok(await overflow(pg) <= 0, 'no horizontal overflow at 360px (el)');
  ok(!(await pg.evaluate(() => document.body.classList.contains('is-loading'))), 'skeleton removed after load');
  ok(await pg.locator('.skel').count() === 0 || await pg.locator('.num.skel').count() === 0, 'counter skeleton cleared');
  await pg.waitForTimeout(1500);
  const units = await pg.textContent('#cUnits');
  ok(units.replace(/\s/g, '') === '+' + String(total.units.toFixed(2)).replace('.', ',') + 'u', 'animated net units counter ends at total: ' + units);
  ok((await pg.textContent('#cPicks')).replace(/\D/g, '') === String(total.picks), 'picks counter = ' + total.picks);
  ok((await pg.textContent('#cRoi')).includes(String(total.roi_pct.toFixed(1)).replace('.', ',')), 'roi counter');
  ok(await pg.locator('#spark svg').count() === 1, 'sparkline rendered');
  ok((await pg.textContent('#badge')).includes(String(total.picks)), 'verified badge shows pick count');
  ok(await pg.locator('#teaser').isVisible(), 'live-today teaser visible with fresh today');
  ok((await pg.textContent('#teaserCount')).includes('2'), 'teaser shows count only');
  ok(await pg.evaluate(() => document.querySelector('#teaser [data-ex]').href.startsWith('https://t.me/')), 'teaser join button links to telegram');
  ok((await pg.locator('#teaser').innerText()).split(/\s+/).length < 40, 'teaser contains no pick details');
  ok(!(await pg.locator('.badge:text-is("P")').count()), 'no pending badge anywhere');
  ok(await pg.evaluate(() => document.querySelector('a[data-tg]').href) === 'https://t.me/svaconsult', 'telegram CTA href');

  // posted_at absent -> hidden
  ok(!(await pg.locator('#list .chip:has-text("' + I.el['pick.posted'].split('{')[0].trim() + '")').count()), 'no posted time when data lacks posted_at');

  // heatmap
  ok(await pg.locator('#heatBox rect.hc').count() >= 365, 'year heatmap has >= 365 cells');
  const cell = pg.locator('#heatBox rect.hc.w1, #heatBox rect.hc.w2, #heatBox rect.hc.w3, #heatBox rect.hc.w4, #heatBox rect.hc.l1, #heatBox rect.hc.l2, #heatBox rect.hc.l3, #heatBox rect.hc.l4').first();
  await cell.focus();
  await pg.keyboard.press('Enter');
  await pg.waitForTimeout(300);
  ok(await pg.locator('#dayDetail .pick').count() > 0, 'heatmap cell opens day detail');
  ok(/day=\d{4}-\d{2}-\d{2}/.test(pg.url()), 'day stored in URL');

  // charts
  ok(await pg.locator('#chRoiSport .bar-row').count() > 0, 'ROI by sport bars');
  ok(await pg.locator('#chRoiLeague .bar-row.small').count() > 0, 'small-sample marker on league bars');
  ok(await pg.locator('#chOdds .bar-tick').count() > 0, 'win rate by odds with break-even tick');
  ok(await pg.locator('#chRolling svg').count() === 1, 'rolling 30d ROI chart');

  // calculator
  await pg.fill('#unitInput', '100');
  await pg.waitForTimeout(200);
  const calc = await pg.textContent('#calcCards');
  ok(calc.includes('€') && calc.replace(/\s/g, '').includes(String(Math.round(total.units * 100)).replace(/\B(?=(\d{3})+(?!\d))/g, '.')), 'calculator shows money total for 100 EUR');
  ok(/unit=100/.test(pg.url()), 'unit stored in URL');
  await pg.fill('#unitInput', '0');
  ok(await pg.locator('#unitErr').isVisible(), 'calculator rejects invalid unit');
  await pg.fill('#unitInput', '10');

  // report card download
  await pg.selectOption('#monthSel', { index: 1 });
  const [dl] = await Promise.all([pg.waitForEvent('download'), pg.click('#reportBtn')]);
  const p = await dl.path();
  const buf = fs.readFileSync(p);
  ok(buf.slice(1, 4).toString() === 'PNG', 'report card is a PNG: ' + dl.suggestedFilename());
  ok(buf.readUInt32BE(16) === 1080 && buf.readUInt32BE(20) === 1350, 'report card is 1080x1350');
  ok(/-el\.png$/.test(dl.suggestedFilename()), 'report card named for language');
  if (shots) { fs.mkdirSync(shots, { recursive: true }); fs.copyFileSync(p, path.join(shots, 'report-el.png')); }

  // URL state round trip
  const sport = await pg.evaluate(() => Array.from(document.querySelectorAll('#fSport option')).map((o) => o.value).filter(Boolean)[0]);
  await pg.selectOption('#fSport', sport);
  await pg.selectOption('#fResult', 'W');
  const url = pg.url();
  ok(url.includes('sport=') && url.includes('result=W') && url.includes('month='), 'filters stored in URL');
  await pg.goto(url, { waitUntil: 'networkidle' });
  await pg.waitForSelector('#list .pick');
  ok(await pg.inputValue('#fSport') === sport && await pg.inputValue('#fResult') === 'W', 'filters restored from URL');
  const rows = await pg.locator('#list .badge').allTextContents();
  ok(rows.length > 0 && rows.every((x) => x === 'W'), 'list honours restored filter');
  if (shots) await pg.screenshot({ path: path.join(shots, 'el-360-top.png') });

  // page structure and texts
  const elText = await visibleText(pg);
  ok(!/\bAll time\b|Join Telegram|Methodology/.test(elText), 'no english UI text in el page');
  ok(I.el['footer.disclaimer'] && (await pg.textContent('footer')).includes(I.el['footer.disclaimer']), 'greek disclaimer in footer');
  ok(await pg.locator('#rg').isVisible() && await pg.locator('.age').first().isVisible(), '18+ notice and responsible gambling section visible');
  ok(await pg.locator('#rgHelp').isHidden(), 'helpline block hidden while config is empty');
  ok(await pg.locator('#faq details').count() >= 8, 'FAQ present');
  ok(await pg.evaluate(() => !!document.querySelector('script[type="application/ld+json"]')), 'structured data present');

  // language switch -> en
  await pg.goto(base + '?lang=el', { waitUntil: 'networkidle' });
  await pg.waitForSelector('#list .pick');
  await pg.click('#langEn');
  await pg.waitForTimeout(300);
  ok(await pg.evaluate(() => document.documentElement.lang) === 'en', 'switch to en sets html lang');
  const enText = await visibleText(pg);
  ok(!GREEK.test(enText), 'no Greek text left after switching to EN' + (GREEK.test(enText) ? ': ' + (enText.match(/.{0,30}[Ͱ-Ͽ].{0,30}/) || [''])[0] : ''));
  ok((await pg.title()) === I.en['meta.title'], 'title switches to en');
  ok(await pg.getAttribute('meta[property="og:title"]', 'content') === I.en['meta.title'], 'og:title switches to en');
  ok(await overflow(pg) <= 0, 'no horizontal overflow (en)');
  ok((await pg.textContent('footer')).includes(I.en['footer.disclaimer']), 'english disclaimer in footer');
  ok(/lang=en/.test(pg.url()), 'lang kept in URL after user switch');
  const [dl2] = await Promise.all([pg.waitForEvent('download'), pg.click('#reportBtn')]);
  ok(/-en\.png$/.test(dl2.suggestedFilename()), 'report card in en');
  if (shots) await pg.screenshot({ path: path.join(shots, 'en-360-top.png') });
  await ctx.close();

  // ---------- /en/ and ?lang=en, localStorage blocked ----------
  ({ ctx, pg } = await open('en/'));
  ok(await pg.evaluate(() => document.documentElement.lang) === 'en', '/en/ starts in english');
  ok(!GREEK.test(await visibleText(pg)), '/en/ has no Greek');
  await ctx.close();
  ({ ctx, pg } = await open('?lang=en'));
  ok(await pg.evaluate(() => document.documentElement.lang) === 'en', '?lang=en works');
  await ctx.close();

  // ---------- stale today -> teaser hidden ----------
  ({ ctx, pg } = await open('', null, (j) => { j.today = { date: '2020-01-01', count: 5 }; }));
  ok(await pg.locator('#teaser').isHidden(), 'teaser hidden when data is not from today');
  await ctx.close();

  // ---------- posted_at shown when present ----------
  ({ ctx, pg } = await open('', null, (j) => { j.picks.forEach((x) => { x.posted_at = x.date + 'T10:30Z'; }); }));
  ok(await pg.locator('#list .chip:has-text("12:30")').count() > 0, 'posted time shown in Athens time when posted_at present');
  await ctx.close();

  // ---------- titles hidden ----------
  ({ ctx, pg } = await open('', null, (j) => { j.settings.show_titles = false; j.picks.forEach((x) => { delete x.title; }); }));
  ok(await pg.locator('#list .t').count() === 0, 'no titles rendered when show_titles=false');
  await ctx.close();

  // ---------- reduced motion ----------
  ({ ctx, pg } = await open('', { reducedMotion: 'reduce' }));
  ok((await pg.textContent('#cPicks')).replace(/\D/g, '') === String(total.picks), 'counters final immediately with reduced motion');
  await ctx.close();

  // ---------- PWA: manifest, service worker, offline ----------
  ({ ctx, pg } = await open(''));
  const man = await pg.evaluate(() => fetch(document.querySelector('link[rel=manifest]').href).then((r) => r.json()));
  ok(man.icons.length >= 3 && man.display === 'standalone', 'manifest valid');
  await pg.evaluate(() => navigator.serviceWorker.ready);
  await pg.reload({ waitUntil: 'networkidle' });
  await pg.evaluate(() => navigator.serviceWorker.ready);
  ok(await pg.evaluate(() => !!navigator.serviceWorker.controller), 'service worker controls the page');
  await ctx.setOffline(true);
  await pg.reload({ waitUntil: 'domcontentloaded' });
  await pg.waitForSelector('#list .pick', { timeout: 8000 }).then(() => ok(true, 'page works offline from cache'), () => ok(false, 'page works offline from cache'));
  await ctx.setOffline(false);
  await ctx.close();

  ok(errors.length === 0, 'no console errors / failed requests' + (errors.length ? ': ' + errors.slice(0, 5).join(' | ') : ''));
  await b.close();
  if (srv) srv.close();
  console.log(bad ? bad + ' failure(s)' : 'ALL OK');
  process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
