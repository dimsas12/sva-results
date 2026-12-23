// Generates the static pages from tools/layout.template.html + home/sport.template.html + i18n.js + config.js:
//   one page per entry of PAGES in Greek, the same under en/ in English, 404.html, sitemap.xml, robots.txt,
//   and results/ + en/results/, which only send old links to the home page
// Texts are pre-filled in each language, so search engines and link previews that do not run
// JavaScript see real content. Run after editing a template, i18n.js or config.js:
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

function csp(cfg) {
  return ["default-src 'none'", "script-src 'self' https://plausible.io", "style-src 'self'",
    "img-src 'self' data: blob:", "font-src 'self'", `connect-src 'self' ${new URL(cfg.dataUrl).origin} https://plausible.io`,
    "manifest-src 'self'", "worker-src 'self'", "base-uri 'none'", "form-action 'none'"].join('; ');
}

// page -> address. Keep in step with PAGES in app.js. The sport pages share one template.
const PAGES = { home: '', nba: 'nba/', europe: 'european-basketball/', football: 'football/' };
const templateOf = (page) => (page === 'home' ? page : 'sport');
const ogImage = (cfg, lang) => cfg.siteUrl + (lang === 'en' ? 'og-en.png' : 'og.png');

// one slab per month that closed positive, plus the one still being played
function monthsHtml(cfg) {
  const slab = (m, open) => `      <li${open ? ' class="open"' : ''}><span data-i18n="month.${m}"></span>` + (open ? '<em data-i18n="months.open"></em>' : '<i aria-hidden="true"></i>') + '</li>';
  const ms = cfg.record.positive.map((ym) => +ym.slice(5));
  return ms.map((m) => slab(m)).concat(slab(ms[ms.length - 1] % 12 + 1, true)).join('\n');
}

function jsonLd(cfg, lang, page, pageUrl) {
  const site = cfg.siteUrl;
  const graph = [
    { '@type': 'Organization', '@id': site + '#org', name: cfg.name, url: site, logo: site + 'icon-512.png',
      sameAs: cfg.telegramUrl ? [cfg.telegramUrl] : [] },
    { '@type': 'WebSite', '@id': site + '#site', url: site, name: cfg.name, inLanguage: ['el', 'en'], publisher: { '@id': site + '#org' } },
    { '@type': 'WebPage', '@id': pageUrl + '#page', url: pageUrl, name: I[lang][`meta.${page}.title`], description: I[lang][`meta.${page}.desc`],
      inLanguage: lang, isPartOf: { '@id': site + '#site' }, primaryImageOfPage: ogImage(cfg, lang) }
  ];
  if (page !== 'home') {
    const home = site + (lang === 'en' ? 'en/' : '');
    graph.push({ '@type': 'BreadcrumbList', itemListElement: [
      { '@type': 'ListItem', position: 1, name: cfg.name, item: home },
      { '@type': 'ListItem', position: 2, name: I[lang][page + '.h1'], item: pageUrl }] });
  }
  if (page === 'home') {
    const faq = [];
    for (let i = 1; i <= faqCount(); i++) {
      faq.push({ '@type': 'Question', name: I[lang]['faq.q' + i],
        acceptedAnswer: { '@type': 'Answer', text: I[lang]['faq.a' + i] } });
    }
    graph.push({ '@type': 'FAQPage', '@id': pageUrl + '#faq', inLanguage: lang, mainEntity: faq });
  }
  return JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }).replace(/</g, '\\u003c');
}

// links between our own pages: data-go="home#plans" (app.js keeps them right after a language switch)
function fillLinks(html, lang, prefix) {
  return html.replace(/href="#" data-go="(\w+)(#\w+)?"/g, (m, page, hash) =>
    `href="${(prefix + (lang === 'en' ? 'en/' : '') + PAGES[page]) || './'}${hash || ''}" data-go="${page}${hash || ''}"`);
}

function generate(tpls, page, lang, cfg) {
  const site = cfg.siteUrl;
  const en = lang === 'en';
  const pageUrl = site + (en ? 'en/' : '') + PAGES[page];
  const prefix = '../'.repeat((en ? 1 : 0) + (page === 'home' ? 0 : 1));
  const map = {
    MAIN: tpls[templateOf(page)].trim(), PAGE: page,
    LANG: lang, LOCALE: en ? 'en_GB' : 'el_GR',
    TITLE: esc(I[lang][`meta.${page}.title`]), DESC: esc(I[lang][`meta.${page}.desc`]),
    CANON: pageUrl, ALT_EL: site + PAGES[page], ALT_EN: site + 'en/' + PAGES[page], PREFIX: prefix,
    DEFAULT_LANG_META: en ? '<meta name="sva-default-lang" content="en">\n' : '',
    CSP: csp(cfg), OG_IMAGE: ogImage(cfg, lang), JSONLD: jsonLd(cfg, lang, page, pageUrl), FAQ: faqHtml(),
    MONTHS: monthsHtml(cfg), COUNT: String(cfg.counts[page] || ''),
    FONT: en ? 'latin' : 'greek', FONTH: en ? 'Latin' : 'Greek',
    PRICE_NOW: String(cfg.firstMonth || cfg.plans.monthly), PRICE_YEAR: String(cfg.plans.yearly)
  };
  let h = tpls.layout;
  Object.keys(map).forEach((k) => { h = h.split('{{' + k + '}}').join(map[k]); });
  if (/\{\{[A-Z_]+\}\}/.test(h)) throw new Error('gen_pages: unresolved placeholder ' + h.match(/\{\{[A-Z_]+\}\}/)[0]);
  const money = new Intl.NumberFormat(I.locales[lang], { style: 'currency', currency: 'EUR', minimumFractionDigits: 0, maximumFractionDigits: 2 });
  h = h.replace(/(data-price="([\d.]+)">)(<)/g, (m, open, n, close) => open + money.format(+n) + close);
  h = h.replace(/(data-count="(\d+)">)(<)/g, (m, open, n, close) => open + new Intl.NumberFormat(I.locales[lang]).format(+n) + close);
  return fillLinks(fillTexts(h, lang), lang, prefix);
}

function sitemap(cfg) {
  const s = cfg.siteUrl;
  const urls = Object.values(PAGES).map((p) => {
    const alt = `    <xhtml:link rel="alternate" hreflang="el" href="${s}${p}"/>\n    <xhtml:link rel="alternate" hreflang="en" href="${s}en/${p}"/>\n    <xhtml:link rel="alternate" hreflang="x-default" href="${s}${p}"/>\n`;
    return [s + p, s + 'en/' + p].map((u) => `  <url>\n    <loc>${u}</loc>\n${alt}    <changefreq>weekly</changefreq>\n  </url>\n`).join('');
  }).join('');
  return '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n' + urls + '</urlset>\n';
}

// GitHub Pages shows this for any wrong address, at any depth, so every link in it is absolute.
function notFound(cfg) {
  const s = cfg.siteUrl, el = I.el, en = I.en;
  const origin = new URL(s).origin;
  return `<!DOCTYPE html>
<html lang="el">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src ${origin}; img-src ${origin}; font-src ${origin}; base-uri 'none'; form-action 'none'">
<meta name="robots" content="noindex">
<title>${esc(el['nf.title'])} – ${esc(cfg.name)}</title>
<link rel="icon" type="image/svg+xml" href="${s}favicon.svg">
<link rel="stylesheet" href="${s}style.css">
</head>
<body>
<main class="wrap nf">
  <img src="${s}logo.svg" width="64" height="64" alt="${esc(cfg.name)}">
  <h1>${esc(el['nf.title'])}</h1>
  <p class="cta-row"><a class="btn" href="${s}">${esc(el['nf.home'])}</a><a class="btn line" href="${s}#plans">${esc(el['nf.plans'])}</a></p>
  <h2 lang="en">${esc(en['nf.title'])}</h2>
  <p class="cta-row" lang="en"><a class="btn" href="${s}en/">${esc(en['nf.home'])}</a><a class="btn line" href="${s}en/#plans">${esc(en['nf.plans'])}</a></p>
</main>
</body>
</html>
`;
}

// The results page is gone. Its address still works for old links and bookmarks.
function redirect(cfg, lang) {
  const to = cfg.siteUrl + (lang === 'en' ? 'en/' : '');
  return `<!DOCTYPE html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<meta http-equiv="refresh" content="0; url=${to}">
<title>${esc(cfg.name)}</title>
</head>
<body><p><a href="${to}">${esc(cfg.name)}</a></p></body>
</html>
`;
}

function robots(cfg) {
  return `User-agent: *\nAllow: /\n\nSitemap: ${cfg.siteUrl}sitemap.xml\n`;
}

function all() {
  const cfg = loadConfig();
  const tpls = {};
  ['layout', 'home', 'sport'].forEach((n) => { tpls[n] = fs.readFileSync(path.join(__dirname, n + '.template.html'), 'utf8'); });
  const out = {};
  Object.keys(PAGES).forEach((p) => {
    out[PAGES[p] + 'index.html'] = generate(tpls, p, 'el', cfg);
    out['en/' + PAGES[p] + 'index.html'] = generate(tpls, p, 'en', cfg);
  });
  out['results/index.html'] = redirect(cfg, 'el');
  out['en/results/index.html'] = redirect(cfg, 'en');
  out['404.html'] = notFound(cfg);
  out['sitemap.xml'] = sitemap(cfg);
  out['robots.txt'] = robots(cfg);
  return out;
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
