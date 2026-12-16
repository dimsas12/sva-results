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
