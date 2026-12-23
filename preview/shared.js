/* Shared by the two design previews. Texts come from the site's own i18n.js and links from config.js,
 * so the wording and the addresses are exactly the live ones. The few new lines are in EXTRA below. */
(function () {
  'use strict';
  var I = window.I18N, cfg = window.SITE_CONFIG || {};
  var EXTRA = {
    el: {
      'x.age': '21+',
      'x.rg': 'Μόνο για 21+. Ο στοιχηματισμός ενέχει κίνδυνο απώλειας χρημάτων. Αν νιώθεις ότι χάνεις τον έλεγχο, κάλεσε δωρεάν τη γραμμή βοήθειας του ΚΕΘΕΑ για τον τζόγο: 1114.',
      'x.note': 'Προεπισκόπηση σχεδίου: μόνο η αρχή της σελίδας και η «νύχτα δουλειάς». Τα υπόλοιπα (δωρεάν pick, αθλήματα, stake, συνδρομές, ερωτήσεις) θα χτιστούν στην κατεύθυνση που θα διαλέξεις. Το site που βλέπει ο κόσμος δεν έχει αλλάξει.',
      'x.sent': 'Στάλθηκε', 'x.cut': 'Κόπηκε', 'x.left': 'απομένουν', 'x.chart': 'Η πορεία του αρχείου από τον Ιούλιο ως τον Νοέμβριο του 2026, στο τέλος κάθε μήνα'
    },
    en: {
      'x.age': '21+',
      'x.rg': '21+ only. Betting carries a risk of losing money. If you feel you are losing control, call the KETHEA gambling helpline free of charge: 1114.',
      'x.note': 'Design preview: only the top of the page and the "one night\'s work" section. The rest (free pick, sports, stake, plans, FAQ) gets built in the direction you choose. The public site has not changed.',
      'x.sent': 'Sent', 'x.cut': 'Cut', 'x.left': 'left', 'x.chart': 'The record from July to November 2026, at the end of each month'
    }
  };
  var lang = 'el', listeners = [];

  function t(key) {
    var s = I[lang][key];
    if (s === undefined) s = EXTRA[lang][key];
    return s === undefined ? key : s;
  }
  function num(n, d) {
    return new Intl.NumberFormat(I.locales[lang], { minimumFractionDigits: d || 0, maximumFractionDigits: d || 0 }).format(n);
  }
  function each(sel, fn, root) { Array.prototype.forEach.call((root || document).querySelectorAll(sel), fn); }
  function calm() { return !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches); }

  function setLang(l) {
    lang = l;
    document.documentElement.lang = l;
    each('[data-i18n]', function (n) { n.textContent = t(n.getAttribute('data-i18n')); });
    each('[data-i18n-aria]', function (n) { n.setAttribute('aria-label', t(n.getAttribute('data-i18n-aria'))); });
    each('[data-count]', function (n) { if (!n.rolling) n.textContent = num(+n.getAttribute('data-count')); });
    each('[data-month]', function (n) { n.textContent = t('month.' + n.getAttribute('data-month')); });
    each('[data-lang]', function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-lang') === l ? 'true' : 'false'); });
    each('[data-tg]', function (a) { a.href = cfg.telegramUrl; });
    each('[data-plans]', function (a) { a.href = cfg.siteUrl + (l === 'en' ? 'en/' : '') + '#plans'; });
    listeners.forEach(function (fn) { fn(l); });
  }

  /* rolls a number from where it is to `to` */
  function roll(n, to, ms) {
    var from = n.shown === undefined ? 0 : n.shown, t0 = null;
    n.rolling = (n.rolling || 0) + 1;
    var mine = n.rolling;
    n.setAttribute('data-count', to);
    if (calm()) { n.shown = to; n.textContent = num(to); n.rolling = 0; return; }
    requestAnimationFrame(function step(ts) {
      if (n.rolling !== mine) return;
      if (t0 === null) t0 = ts;
      var p = Math.min(1, (ts - t0) / ms), e = 1 - Math.pow(1 - p, 4);
      n.shown = Math.round(from + (to - from) * e);
      n.textContent = num(n.shown);
      if (p < 1) requestAnimationFrame(step); else n.rolling = 0;
    });
  }

  /* big headline: one masked span per word, so each word can rise on its own */
  function splitWords(h) {
    var text = h.textContent;
    h.setAttribute('aria-label', text);
    h.textContent = '';
    text.split(' ').forEach(function (w, i) {
      var m = document.createElement('span'), s = document.createElement('span');
      m.className = 'w'; m.setAttribute('aria-hidden', 'true');
      s.textContent = w; s.style.setProperty('--i', i);
      m.appendChild(s); h.appendChild(m); h.appendChild(document.createTextNode(' '));
    });
  }

  var q = null;
  try { q = new URLSearchParams(location.search).get('lang'); } catch (e) { /* old browser */ }
  var first = q === 'en' || q === 'el' ? q : String(navigator.language || 'el').toLowerCase().indexOf('el') === 0 ? 'el' : 'en';

  window.SVA = {
    t: t, num: num, each: each, calm: calm, roll: roll, splitWords: splitWords,
    lang: function () { return lang; },
    onLang: function (fn) { listeners.push(fn); },
    start: function () {
      each('[data-lang]', function (b) { b.addEventListener('click', function () { setLang(b.getAttribute('data-lang')); }); });
      setLang(first);
    }
  };
})();
