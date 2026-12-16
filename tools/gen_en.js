// Generates en/index.html from index.html (English meta tags for link previews, which
// do not run JavaScript). Run after editing index.html:  node tools/gen_en.js
const fs = require('fs');
const path = require('path');
const I = require('../i18n.js');
const BASE = 'https://dimsas12.github.io/sva-results/';

function generate(html) {
  let h = html;
  const rep = (from, to) => {
    if (!h.includes(from)) throw new Error('gen_en: pattern not found: ' + from);
    h = h.split(from).join(to);
  };
  rep('<html lang="el">', '<html lang="en">');
  rep(I.el['meta.title'], I.en['meta.title']);
  rep(I.el['meta.desc'], I.en['meta.desc']);
  rep('<link rel="canonical" href="' + BASE + '">', '<link rel="canonical" href="' + BASE + 'en/">');
  rep('<meta property="og:url" content="' + BASE + '">', '<meta property="og:url" content="' + BASE + 'en/">');
  rep('content="el_GR"', 'content="en_GB"');
  ['href="favicon.svg"', 'href="apple-touch-icon.png"', 'href="style.css"',
    'src="config.js"', 'src="i18n.js"', 'src="logic.js"', 'src="app.js"'].forEach((a) => {
    rep(a, a.replace('="', '="../'));
  });
  rep('<meta name="viewport" content="width=device-width, initial-scale=1">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">\n' +
    '<meta name="sva-default-lang" content="en">\n<meta name="sva-data-base" content="../">');
  return h;
}

module.exports = { generate };

if (require.main === module) {
  const root = path.join(__dirname, '..');
  const out = generate(fs.readFileSync(path.join(root, 'index.html'), 'utf8'));
  fs.mkdirSync(path.join(root, 'en'), { recursive: true });
  fs.writeFileSync(path.join(root, 'en', 'index.html'), out);
  console.log('en/index.html written');
}
