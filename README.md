# SVA CONSULT – results page

Static page (plain HTML/CSS/JS, no build step, no dependencies, no cookies, no trackers) served by GitHub Pages.
Greek by default, English via the EL/EN switch, `?lang=en` or `/en/`.

- `public.json` – generated automatically; contains only completed picks (W/L/V). Do not edit by hand.
- `config.js` – channel name and Telegram link.
- `i18n.js` – all page texts in Greek (`el`) and English (`en`). Add a key to both languages.
- `logic.js` – calculations (units, ROI, streaks, drawdown, tables). `app.js` – the UI.
- `en/index.html` – generated from `index.html` (English link previews): run `node tools/gen_en.js` after editing `index.html`.

## Tests (dev only)

```
node tests/check_public.js      # recomputes every number in public.json
node tests/check_i18n.js        # el/en keys in sync, nothing hard-coded, en/index.html up to date
node tests/browser_check.js     # end-to-end in Chromium at 360px (needs playwright; BASE_URL=... to test a live site)
```

## Round 2 additions

- **Hero, counters, sparkline, "Live today" teaser** (count only, from `today` in `public.json`; hidden when stale).
- **Charts:** ROI by sport/league, win rate by odds range, rolling 30-day ROI, year heatmap, profit curve with money calculator.
- **Month report card:** canvas to PNG download (1080x1350), in the current language.
- **PWA:** `manifest.webmanifest` + `sw.js` (network-first; `public.json` is always fetched with `no-store` while online).
- **Shareable views:** filters, month, day, range, unit and year are kept in the query string.
- **Pages are generated** from `tools/index.template.html` + `i18n.js` + `config.js`:
  run `node tools/gen_pages.js` after changing any of them (`node tests/check_i18n.js` fails if the output is stale).
- **Fill in `config.js`:** `responsibleGambling` (support link and helpline, hidden while empty), `exclusiveUrl`,
  `join` texts, optional `analytics.plausibleDomain` (empty = no analytics at all).
- **Optional `posted_at`** per pick in the private `picks.json` (e.g. `2026-12-16T18:30`, Athens time unless it ends with Z/offset)
  shows the Telegram post time; it is hidden when missing.
- Dev checks: `node tests/check_public.js`, `node tests/check_i18n.js`, `node tests/browser_check.js` (needs Playwright).
