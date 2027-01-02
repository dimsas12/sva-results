// Usage: node tests/browser_check.js        (needs playwright; dev only)
// Env: BASE_URL (default: serve this folder locally).
// End-to-end checks of every page, in both languages, on phone, tablet and desktop widths.
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const I = require('../i18n.js');
const cfg = require('../tools/gen_pages.js').loadConfig();

const root = path.join(__dirname, '..');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json', '.xml': 'application/xml' };
let base = process.env.BASE_URL;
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
const digits = (s) => s.replace(/\D/g, '');

(async () => {
  const b = await chromium.launch();
  const errors = [];
  async function open(url, opts, singles) {
    const ctx = await b.newContext(Object.assign({ viewport: { width: 360, height: 800 }, hasTouch: true, serviceWorkers: 'block' }, opts || {}));
    const pg = await ctx.newPage();
    /* headless Chromium draws WebGL in software and then notes that reading the picture back is slow ("GPU stall due to
     * ReadPixels"): that is the test browser talking about itself, not the page (scene.js never reads pixels) */
    pg.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') { if (!/Service Worker registration blocked|GL Driver Message \(OpenGL, Performance.*ReadPixels/.test(m.text())) errors.push(url + ' console: ' + m.text()); } });
    // Chrome skips the page-change animation when the next page's CSS is not in yet; the visitor sees a plain page change
    pg.on('pageerror', (e) => { if (!/Transition was aborted/.test(e.message)) errors.push(url + ' pageerror: ' + e.message); });
    pg.on('request', (r) => { if (/public\.json/.test(r.url())) errors.push(url + ' asks for the results data'); });
    if (singles) await ctx.route('**/singles.json*', (r) => r.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(singles) }));
    await pg.goto(base + url, { waitUntil: 'networkidle' });
    return { ctx, pg };
  }
  const text = (pg) => pg.evaluate(() => document.body.innerText + ' ' + Array.from(document.querySelectorAll('[aria-label],[title]'))
    .map((n) => (n.getAttribute('aria-label') || '') + ' ' + (n.getAttribute('title') || '')).join(' '));

  let ctx, pg;
  for (const lang of ['el', 'en']) for (const [dir, key] of [['', 'home'], ['nba/', 'nba'], ['european-basketball/', 'europe'], ['football/', 'football']]) for (const width of [360, 768, 1280]) {
    ({ ctx, pg } = await open((lang === 'en' ? 'en/' : '') + dir + '?lang=' + lang, { viewport: { width, height: 800 } }, []));
    const tag = key + ' ' + lang + width + ': ';
    ok(await pg.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth) <= 0, tag + 'no horizontal overflow');
    ok(await pg.evaluate(() => document.documentElement.lang) === lang && await pg.title() === I[lang][`meta.${key}.title`], tag + 'language and title');
    const all = await text(pg);
    if (lang === 'en') ok(!GREEK.test(all), tag + 'no Greek');
    ok(!/\bROI\b|W-L|[+−-]\d+[.,]\d+u\b/.test(all), tag + 'no results');
    ok(await pg.locator('[data-i18n]:empty').count() === 0, tag + 'no empty texts');
    ok(all.includes(I[lang]['footer.disclaimer']) && await pg.locator('.top .age').isVisible() && (await pg.textContent('.top .age')) === '21+' && all.includes('1114'), tag + '21+, disclaimer and helpline');
    ok(await pg.locator('[data-tg]').evaluateAll((a, u) => a.length > 1 && a.every((x) => x.href === u), cfg.telegramUrl), tag + 'Telegram links');
    if (key === 'home') {
      ok(await pg.locator('[data-ex]').evaluateAll((a, u) => a.length === 2 && a.every((x) => x.href === u), cfg.exclusiveUrl), tag + 'both paid plans open the checkout');
      const prices = (await pg.locator('.price').allTextContents()).map((x) => x.replace(/[^\d.,]/g, '').replace(',', '.'));
      ok(prices.join() === [0, cfg.firstMonth || cfg.plans.monthly, cfg.plans.yearly].join(), tag + 'prices match config: ' + prices);
      if (cfg.firstMonth) ok((await pg.textContent('#monthPer')).replace(',', '.').includes(String(cfg.plans.monthly)), tag + 'the price after the first month is stated');
      ok(await pg.locator('.single.locked button:disabled').count() === 1 && await pg.locator('.single a, .single .wait').count() === 0, tag + 'locked single pick, no countdown');
      ok(await pg.locator('.months li:not(.open)').count() === cfg.record.positive.length && await pg.locator('.months .open').count() === 1, tag + 'one slab per positive month, plus the open one');
      const beat = async (f) => { await pg.evaluate((q) => { const n = document.getElementById('night'); window.scrollTo({ top: n.offsetTop + q * (n.offsetHeight - innerHeight), behavior: 'instant' }); }, f); await pg.waitForTimeout(1500); };
      ok(await pg.locator('#nightNext').isVisible() === (width < 900), tag + 'the next button is there on small screens only');
      if (width < 900) {
        await beat(0.05);
        const seen = [];
        for (let k = 0; k < 8; k++) {
          seen.push(await pg.evaluate(() => {
            const b = document.getElementById('nightNext').getBoundingClientRect(), hit = [];
            document.querySelectorAll('.beats .now > *, .names b, .names span, .names em').forEach((e) => {
              const r = document.createRange(); r.selectNodeContents(e);
              for (const q of e.tagName === 'svg' ? [e.getBoundingClientRect()] : r.getClientRects()) if (q.width && q.right > b.left && q.left < b.right && q.bottom > b.top + 1 && q.top < b.bottom - 1) hit.push(e.textContent.slice(0, 20));
            });
            return [...document.querySelectorAll('.beats li')].findIndex((x) => x.className === 'now') + (hit.length ? ' covers ' + hit : '');
          }));
          await pg.click('#nightNext'); await pg.waitForTimeout(1300);
        }
        ok(seen.join() === '0,1,2,3,4,5,6,7', tag + 'each tap moves one beat and covers no text: ' + seen);
        ok(await pg.evaluate(() => document.getElementById('night').getBoundingClientRect().bottom < innerHeight / 2), tag + 'the last tap leaves the scene');
      }
      await beat(0.05);
      ok(digits(await pg.textContent('.beats .now strong')) === '3314' && await pg.locator('.names .cut').count() === 0, tag + 'the night starts with every name');
      await beat(0.56);
      ok(await pg.locator('.names .now').count() === 3 && await pg.locator('.names .now.cut').count() === 3 && await pg.locator('.names .cut:not(.now)').count() === 6, tag + 'the names a step cuts stand apart from the older cuts');
      await beat(0.7);
      ok(await pg.locator('.names li:not(.cut)').count() === 3 && await pg.locator('.names .ask:not(.cut)').count() === 1, tag + 'the pick in doubt is still open while its step is on');
      await beat(0.81);
      ok(await pg.textContent('.beats .now strong') === '2' && await pg.locator('.names li:not(.cut)').count() === 2, tag + 'two names are left at the end');
      ok(await pg.evaluate(() => document.querySelector('.names li:last-child').getBoundingClientRect().bottom <= innerHeight), tag + 'every name fits on the screen');
      await beat(0.98);
      ok(await pg.locator('.night.won .beats .now h3').count() === 1 && await pg.locator('.names em:visible').count() === 2, tag + 'the last beat says how both picks ended');
      ok(await pg.evaluate(() => { const c = document.querySelector('.check').getBoundingClientRect(), n = document.querySelector('.names').getBoundingClientRect(); return c.width > 0 && (c.bottom <= n.top || c.right <= n.left); }), tag + 'the green check does not touch the names');
      ok(await pg.evaluate(() => [...document.querySelectorAll('.names .keep')].every((x) => x.getBoundingClientRect().right <= innerWidth)), tag + 'both results fit the width');
      ok(await pg.locator('.slip-won strong').count() === 1, tag + 'the free pick shows its result');
      await pg.locator('#bankRange').fill('2000');
      ok((await pg.locator('#stakeRows dd').allTextContents()).map(digits).join() === '10,16,20', tag + 'stakes follow the bankroll');
    }
    if (width === 360) {
      await pg.click('#menuBtn');
      await pg.click('#nav [data-go="home#sports"]');
      await pg.waitForURL(/#sports$/);
      ok(pg.url().includes('/en/') === (lang === 'en'), tag + 'menu keeps the language');
    }
    await ctx.close();
  }

  // the months claim goes away by itself once its check is too old
  ({ ctx, pg } = await open('?lang=en', null, []));
  await ctx.addInitScript((late) => { const D = Date; window.Date = class extends D { constructor(...a) { super(...(a.length ? a : [late])); } }; }, Date.parse(cfg.record.goodUntil) + 36 * 36e5);
  await pg.reload({ waitUntil: 'networkidle' });
  ok(await pg.locator('#months').isHidden() && await pg.textContent('#heroTitle') === I.en['hero.fallback'], 'an old months claim is not shown');
  await ctx.close();

  // less motion: nothing pinned, everything readable at once
  ({ ctx, pg } = await open('?lang=el', { reducedMotion: 'reduce' }, []));
  ok(await pg.evaluate(() => getComputedStyle(document.querySelector('.scene')).position === 'static' && Array.from(document.querySelectorAll('.beats li')).every((n) => getComputedStyle(n).opacity === '1')), 'reduced motion shows the still page');
  ok(await pg.evaluate(() => !document.documentElement.classList.contains('gl') && !window.SVA3D.live && getComputedStyle(document.getElementById('gl')).display === 'none') && await pg.locator('#mode').isHidden() && await pg.locator('#footMode').isHidden(), 'reduced motion: no 3D layer and no question');
  await ctx.close();

  /* the 3D layer: it runs on the home page and on a sport page, and the 2D night takes over where there is no WebGL */
  /* the question: the regular page loads, the visitor is asked once, and the answer is kept */
  ({ ctx, pg } = await open('?lang=el', { viewport: { width: 1280, height: 800 } }, []));
  await pg.waitForTimeout(900);
  ok(await pg.evaluate(() => !window.SVA3D.live && !document.documentElement.classList.contains('gl') && getComputedStyle(document.getElementById('dots')).display === 'block') && await pg.locator('#mode').isVisible() && await pg.locator('#footMode').isVisible(), 'first visit: the regular page loads and the 3D question shows');
  ok((await pg.textContent('#mode .mode-q')) === I.el['mode.ask'] && (await pg.textContent('#modeSwitch')) === I.el['mode.on'], 'the question and the footer switch are in Greek');
  await pg.click('#mode2d');
  ok(await pg.locator('#mode').isHidden() && await pg.evaluate(() => !window.SVA3D.live && localStorage.getItem('sva_3d') === '0'), 'answer "no": the regular page stays');
  await pg.reload({ waitUntil: 'networkidle' });
  await pg.waitForTimeout(600);
  ok(await pg.locator('#mode').isHidden() && await pg.evaluate(() => !window.SVA3D.live) && (await pg.textContent('#modeSwitch')) === I.el['mode.on'], 'the answer "no" is remembered, without asking again');
  await Promise.all([pg.waitForNavigation({ waitUntil: 'networkidle' }), pg.click('#modeSwitch')]);
  await pg.waitForTimeout(600);
  ok(await pg.evaluate(() => window.SVA3D.live && localStorage.getItem('sva_3d') === '1') && (await pg.textContent('#modeSwitch')) === I.el['mode.off'], 'footer switch turns 3D on');
  await Promise.all([pg.waitForNavigation({ waitUntil: 'networkidle' }), pg.click('#modeSwitch')]);
  await pg.waitForTimeout(600);
  ok(await pg.evaluate(() => !window.SVA3D.live && localStorage.getItem('sva_3d') === '0'), 'footer switch turns 3D off');
  await ctx.close();
  ({ ctx, pg } = await open('en/?lang=en', { viewport: { width: 360, height: 800 } }, []));
  await pg.waitForTimeout(900);
  ok((await pg.textContent('#mode .mode-q')) === I.en['mode.ask'] && await pg.evaluate(() => { const r = document.getElementById('mode').getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1 && r.height < innerHeight * 0.45; }), 'the question fits a 360 px phone, in English');
  await ctx.close();

  for (const dir of ['', 'football/']) {
    ({ ctx, pg } = await open(dir + '?lang=el', { viewport: { width: 1280, height: 800 } }, []));
    await pg.waitForTimeout(900);
    await pg.click('#mode3d');
    await pg.waitForTimeout(600);
    ok(await pg.locator('#mode').isHidden() && await pg.evaluate(() => localStorage.getItem('sva_3d') === '1'), (dir || 'home') + ': answer "yes" closes the question and is kept');
    ok(await pg.evaluate(() => window.SVA3D.live && document.documentElement.classList.contains('gl') && getComputedStyle(document.getElementById('gl')).position === 'fixed' && getComputedStyle(document.getElementById('gl')).pointerEvents === 'none' && document.getElementById('gl').width > 0), (dir || 'home') + ': the 3D layer runs');
    if (!dir) ok(await pg.evaluate(() => getComputedStyle(document.getElementById('dots')).display === 'none'), 'home: the 2D dots are off while the 3D layer runs');
    await ctx.close();
  }
  ctx = await b.newContext({ viewport: { width: 1280, height: 800 }, hasTouch: true, serviceWorkers: 'block' });
  pg = await ctx.newPage();
  pg.on('pageerror', (e) => errors.push('no WebGL pageerror: ' + e.message));
  await pg.addInitScript(() => { const real = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (kind) { return /webgl/.test(kind) ? null : real.apply(this, arguments); }; });
  await pg.goto(base + '?lang=el', { waitUntil: 'networkidle' });
  await pg.evaluate(() => { const n = document.getElementById('night'); scrollTo({ top: n.offsetTop + 0.56 * (n.offsetHeight - innerHeight), behavior: 'instant' }); });
  await pg.waitForTimeout(2500);
  ok(await pg.evaluate(() => !window.SVA3D.live && !document.documentElement.classList.contains('gl') && getComputedStyle(document.getElementById('dots')).display === 'block' && document.querySelectorAll('.names .cut').length > 0 && document.querySelectorAll('.plan').length === 3), 'without WebGL the page works and the night is drawn in 2D');
  ok(await pg.locator('#mode').isHidden() && await pg.locator('#footMode').isHidden(), 'without WebGL nobody is asked about 3D');
  await ctx.close();

  // language switch
  ({ ctx, pg } = await open('?lang=el', null, []));
  await pg.click('#langEn');
  ok(await pg.title() === I.en['meta.home.title'] && !GREEK.test(await text(pg)) && /lang=en/.test(pg.url()), 'switch to English');
  await ctx.close();

  // single picks: on sale before the start, gone after it, only Tribute/Telegram links
  const at = (min) => new Date(Date.now() + min * 60000).toISOString();
  const one = (o) => Object.assign({ match: 'A v B', sport: 'Football', league: 'Test', odds: 2, price: 3, starts: at(60), url: 'https://web.tribute.tg/p/1' }, o);
  ({ ctx, pg } = await open('?lang=en', null, [one(), one({ match: 'Started', starts: at(-1) }), one({ match: 'Bad link', url: 'https://example.com/' })]));
  ok(await pg.locator('.single').count() === 1 && await pg.locator('.single a').count() === 1 && (await pg.textContent('.single')).includes('€3'), 'only the open single pick is on sale');
  await ctx.close();

  // the old results page and its data
  for (const [from, to] of [['results/', cfg.siteUrl], ['en/results/', cfg.siteUrl + 'en/']]) {
    ctx = await b.newContext(); pg = await ctx.newPage();
    await ctx.route(cfg.siteUrl + '**', (r) => (r.request().url().includes('/results/') ? r.continue() : r.fulfill({ contentType: 'text/html', body: 'home' })));
    await pg.goto(base + from).catch(() => {});
    await pg.waitForURL(to, { timeout: 5000 }).catch(() => {});
    ok(pg.url() === to, from + ' sends visitors home');
    await ctx.close();
  }
  ok((await fetch(base + 'public.json')).status === 404, 'public.json is not served');

  // service worker: an older version's stored results are wiped, and the page works offline
  ({ ctx, pg } = await open('', { serviceWorkers: 'allow' }));
  await pg.evaluate(async () => { await navigator.serviceWorker.ready; });
  await pg.reload({ waitUntil: 'networkidle' });
  ok((await pg.evaluate(() => caches.keys())).join() === 'sva-site-v21', 'only the current cache is kept');
  await ctx.setOffline(true);
  errors.push = () => 0; // going offline on purpose: singles.json fails
  await pg.reload({ waitUntil: 'domcontentloaded' });
  ok(await pg.locator('.plan').count() === 3, 'page works offline from cache');
  await ctx.close();

  ok(errors.length === 0, 'no console errors / failed requests' + (errors.length ? ': ' + errors.slice(0, 5).join(' | ') : ''));
  await b.close();
  if (srv) srv.close();
  console.log(bad ? bad + ' failure(s)' : 'ALL OK');
  process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
