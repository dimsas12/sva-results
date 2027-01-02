// Site settings. After editing run: node tools/gen_pages.js   (and commit the result)
window.SITE_CONFIG = {
  name: "SVA CONSULT",
  telegramUrl: "https://t.me/svaconsult",

  // Public address of the site (canonical links, sitemap, share image).
  siteUrl: "https://svaconsult.github.io/",

  // Where singles.json is published. The live site reads it from here, so a pick on sale shows up
  // without redeploying. The site's own copy is the fallback.
  dataUrl: "https://dimsas12.github.io/sva-results/",

  // Tribute checkout of the Exclusive subscription ("Links > Web link" in the Tribute app).
  exclusiveUrl: "https://web.tribute.tg/s/12g1",

  // Prices in EUR. They must match the subscription periods set in Tribute.
  plans: { monthly: 19.99, yearly: 180 },

  // Price of the first month while Tribute's first-payment discount on the monthly plan is on.
  // Set to 0 when the discount is switched off there.
  firstMonth: 10,

  // Price of a single pick (EUR), shown on the locked card while nothing is on sale. 0 = no card.
  singlePrice: 3,

  // The headline claim: full months that closed positive in the Exclusive record, with no gap.
  // When a month closes positive: add it, move goodUntil a month on, and update hero.title, months.note and
  // faq.a7 in i18n.js. If a month closes negative, take the claim down. After goodUntil the page hides it by itself.
  record: { positive: ["2026-07", "2026-08", "2026-09", "2026-10", "2026-11", "2026-12"], goodUntil: "2027-02-05" },

  // Prices or lines checked in one real scan, shown on each sport page (text: nba.n, europe.n, football.n).
  counts: { nba: 3314, europe: 1802, football: 870 },

  // Where a visitor can ask a question before paying.
  contactUrl: "https://t.me/usr27773",

  // Empty values are hidden on the page.
  responsibleGambling: {
    supportName: "KETHEA",
    supportUrl: "https://www.kethea.gr/",
    helplineName: "KETHEA",
    helplineNumber: "1114"
  },

  // Privacy-friendly analytics (Plausible, cookieless). Empty = OFF: nothing is loaded.
  // Set to your domain, e.g. "example.com", to enable. Respects Do Not Track.
  analytics: { plausibleDomain: "" }
};
