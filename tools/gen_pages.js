// Generates the static pages from tools/index.template.html + i18n.js + config.js:
//   index.html (Greek), en/index.html (English), sitemap.xml, robots.txt
// Texts are pre-filled in each language, so search engines and link previews that do not run
// JavaScript see real content. Run after editing the template, i18n.js or config.js:
//     node tools/gen_pages.js
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const I = require('../i18n.js');

const root = path.join(__dirname, '..');
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function loadConfig() {
  const sandbox = { window: {} };
  vm.runInNewContext(fs.readFileSync(path.join(root, 'config.js'), 'utf8'), sandbox);
  return sandbox.window.SITE_CONFIG;
}

function faqCount() {
  let n = 0;
  while (I.el['faq.q' + (n + 1)]) n++;
  return n;
}

function faqHtml() {
  let h = '';
  for (let i = 1; i <= faqCount(); i++) {
    h += `    <details class="faq-item"><summary data-i18n="faq.q${i}"></summary><p data-i18n="faq.a${i}"></p></details>\n`;
  }
  return h.replace(/\n$/, '');
}

// pre-fill the text of every [data-i18n] element (without placeholders) in the page language
function fillTexts(html, lang) {
  return html.replace(/(<([a-z0-9]+)\b[^>]*\sdata-i18n="([^"]+)"[^>]*>)([^<]*)(<\/\2>)/g, (m, open, tag, key, inner, close) => {
    const text = I[lang][key];
    if (text === undefined) throw new Error('gen_pages: missing i18n key ' + key);
    if (/\{\w+\}/.test(text)) return m;
    return open + esc(text) + close;
  });
}

function csp() {
  return ["default-src 'none'", "script-src 'self' https://plausible.io", "style-src 'self'",
    "img-src 'self' data: blob:", "font-src 'self'", "connect-src 'self' https://plausible.io",
    "manifest-src 'self'", "worker-src 'self'", "base-uri 'none'", "form-action 'none'"].join('; ');
}

function jsonLd(cfg, lang, pageUrl) {
  const site = cfg.siteUrl;
  const faq = [];
  for (let i = 1; i <= faqCount(); i++) {
    faq.push({ '@type': 'Question', name: I[lang]['faq.q' + i],
      acceptedAnswer: { '@type': 'Answer', text: I[lang]['faq.a' + i] } });
  }
  const graph = [
    { '@type': 'Organization', '@id': site + '#org', name: cfg.name, url: site, logo: site + 'icon-512.png',
      sameAs: cfg.telegramUrl ? [cfg.telegramUrl] : [] },
    { '@type': 'WebSite', '@id': site + '#site', url: site, name: cfg.name, inLanguage: ['el', 'en'], publisher: { '@id': site + '#org' } },
    { '@type': 'WebPage', '@id': pageUrl + '#page', url: pageUrl, name: I[lang]['meta.title'], description: I[lang]['meta.desc'],
      inLanguage: lang, isPartOf: { '@id': site + '#site' }, primaryImageOfPage: site + 'og.png' },
    { '@type': 'FAQPage', '@id': pageUrl + '#faq', inLanguage: lang, mainEntity: faq }
  ];
  return JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }).replace(/</g, '\\u003c');
}

function generate(template, lang, cfg) {
  const site = cfg.siteUrl;
  const en = lang === 'en';
  const pageUrl = en ? site + 'en/' : site;
  const map = {
    LANG: lang, LOCALE: en ? 'en_GB' : 'el_GR',
    TITLE: esc(I[lang]['meta.title']), DESC: esc(I[lang]['meta.desc']),
    CANON: pageUrl, ALT_EL: site, ALT_EN: site + 'en/', PREFIX: en ? '../' : '',
    DEFAULT_LANG_META: en ? '<meta name="sva-default-lang" content="en">\n<meta name="sva-data-base" content="../">\n' : '',
    CSP: csp(), OG_IMAGE: site + 'og.png', JSONLD: jsonLd(cfg, lang, pageUrl), FAQ: faqHtml()
  };
  let h = template;
  Object.keys(map).forEach((k) => { h = h.split('{{' + k + '}}').join(map[k]); });
  if (/\{\{[A-Z_]+\}\}/.test(h)) throw new Error('gen_pages: unresolved placeholder ' + h.match(/\{\{[A-Z_]+\}\}/)[0]);
  return fillTexts(h, lang);
}

function sitemap(cfg) {
  const s = cfg.siteUrl;
  const alt = `    <xhtml:link rel="alternate" hreflang="el" href="${s}"/>\n    <xhtml:link rel="alternate" hreflang="en" href="${s}en/"/>\n    <xhtml:link rel="alternate" hreflang="x-default" href="${s}"/>\n`;
  return '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n' +
    `  <url>\n    <loc>${s}</loc>\n${alt}    <changefreq>daily</changefreq>\n  </url>\n` +
    `  <url>\n    <loc>${s}en/</loc>\n${alt}    <changefreq>daily</changefreq>\n  </url>\n</urlset>\n`;
}

function robots(cfg) {
  return `User-agent: *\nAllow: /\n\nSitemap: ${cfg.siteUrl}sitemap.xml\n`;
}

function all() {
  const cfg = loadConfig();
  const tpl = fs.readFileSync(path.join(__dirname, 'index.template.html'), 'utf8');
  return {
    'index.html': generate(tpl, 'el', cfg),
    'en/index.html': generate(tpl, 'en', cfg),
    'sitemap.xml': sitemap(cfg),
    'robots.txt': robots(cfg)
  };
}

module.exports = { all, loadConfig, csp };

if (require.main === module) {
  const out = all();
  Object.keys(out).forEach((f) => {
    fs.mkdirSync(path.dirname(path.join(root, f)), { recursive: true });
    fs.writeFileSync(path.join(root, f), out[f]);
    console.log('wrote ' + f);
  });
}
