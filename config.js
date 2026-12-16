// Site settings. Edit and commit to change the page (no build step).
window.SITE_CONFIG = {
  name: "SVA CONSULT",
  telegramUrl: "https://t.me/svaconsult",

  // Public address of the site (canonical links, sitemap, share image).
  // After changing it, run: node tools/gen_pages.js   (and commit the result)
  siteUrl: "https://dimsas12.github.io/sva-results/",

  // Target of the "Join Exclusive" buttons. Leave "" to use telegramUrl instead.
  exclusiveUrl: "",

  // Free vs Exclusive texts in "How to join". Leave "" to use the default texts.
  join: {
    free: { el: "", en: "" },
    exclusive: { el: "", en: "" }
  },

  // TODO before promoting the site: fill in your responsible-gambling support details.
  // Empty values are hidden on the page.
  responsibleGambling: {
    supportName: "",     // e.g. name of the support organisation
    supportUrl: "",      // https://...
    helplineName: "",    // e.g. name of the helpline
    helplineNumber: ""   // e.g. phone number
  },

  // Privacy-friendly analytics (Plausible, cookieless). Empty = OFF: nothing is loaded.
  // Set to your domain, e.g. "example.com", to enable. Respects Do Not Track.
  analytics: { plausibleDomain: "" }
};
