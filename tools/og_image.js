// Draws the link-preview images og.png (Greek) and og-en.png (English): the headline and
// the logo. No figures on them, so they do not go out of date. Needs playwright; run when the look changes:
//     node tools/og_image.js
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const I = require('../i18n.js');

const root = path.join(__dirname, '..');
const b64 = (f) => fs.readFileSync(path.join(root, f)).toString('base64');
const font = (family, file, range) => `@font-face{font-family:${family};font-weight:900;src:url(data:font/woff2;base64,${b64('fonts/' + file)})${range ? ';unicode-range:' + range : ''}}`;

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
  for (const [lang, file] of [['el', 'og.png'], ['en', 'og-en.png']]) {
    await page.setContent(`<style>${font('Geo', 'Head-Latin.woff2')}${font('GeoEl', 'Head-Greek.woff2', 'U+0370-03FF')}
      body{margin:0;background:radial-gradient(circle,rgba(110,160,255,.3) 2px,transparent 3px) 0 0/26px 26px,linear-gradient(180deg,#000a2e,#00020c);color:#fff;font:900 172px/.88 GeoEl,Geo;height:630px;position:relative;overflow:hidden}
      .b{position:absolute;left:60px;top:46px;font-size:56px}
      h1{position:absolute;left:60px;bottom:52px;margin:0;font-size:inherit;max-width:900px;text-transform:uppercase;text-wrap:balance}
      .m{position:absolute;right:-70px;top:-60px}</style>
      <html lang="${lang}"><div class="b">SVA CONSULT</div><img class="m" width="480" height="480" src="data:image/svg+xml;base64,${Buffer.from(fs.readFileSync(path.join(root, 'logo.svg'), 'utf8')).toString('base64')}"><h1>${I[lang]['hero.fallback']}</h1>`);
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: path.join(root, file) });
  }
  await browser.close();
})();
