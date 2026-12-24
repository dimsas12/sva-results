# SVA CONSULT website

Static site (plain HTML/CSS/JS and one WebGL scene, no build step, no dependencies, no cookies) served by GitHub Pages at https://svaconsult.github.io/. Greek and English.

The site describes the service and shows no results figures. `tests/check_i18n.js` guards this.

This repository is the source. The repository `svaconsult/svaconsult.github.io` copies it on a schedule and publishes it at the new address (Actions tab there, "Publish site", to publish at once).
`singles.json` is read straight from here (`dataUrl` in `config.js`), so single picks do not wait for that copy.
`moved.js` sends visitors of the old address (dimsas12.github.io/sva-results) to the same page at the new one.

| Page | What it is |
|---|---|
| `/`, `/en/` | Home: months that closed positive, one real NBA scan cut by cut while scrolling, a free pick, sports, stake in euros, plans, single pick, FAQ |
| `/nba/`, `/european-basketball/`, `/football/` and under `/en/` | One sport: markets, competitions, times, checks |
| `/results/`, `/en/results/` | Only send old links to the home page |
| `404.html` | Shown for any wrong address |

- `config.js`: Telegram link, Tribute checkout, plan prices, contact, support organisation, site address.
- `i18n.js`: every text, in both languages. Scan times are written in the FAQ and on the sport pages.
- `tools/*.template.html`: page structure. `app.js`: the interface. `scene.js`: the 3D layer (raw WebGL, no library).
- After editing a template, `i18n.js` or `config.js` run `node tools/gen_pages.js` and commit the result.

## The months claim

`record` in `config.js` lists the full months that closed positive. Check it at the start of every month; the comment there says what to change. After `goodUntil` the page stops showing the claim by itself.

## Motion and 3D

The still page is the base: everything in `style.css` above the motion block. The motion block only applies when the visitor has not asked
for less motion and `app.js` has started (it adds `.ready` to the page, `.live` to the night scene and `.in` to what comes on screen).

`scene.js` draws one fixed WebGL canvas (`#gl`) between the backgrounds of the sections and their texts: one light for every price
compared (3,314 on the home page, the page's own count on a sport page). The scroll moves the camera and chooses the shape
(arena, court or pitch, floor, logo); the pointer or a finger pushes the lights. `app.js` owns the steps of the night (`watchScroll`)
and tells the scene how far it is. While the scene runs the page has the class `gl`; without WebGL, with reduced motion, after a lost
context or on a machine that cannot keep up, that class is absent and the night is drawn by the 2D canvas of `app.js` as before.
There is no video and no outside file: everything is drawn in the browser. See `PROJECT.md` for the notes.

The regular page is what loads. A visitor whose browser can draw the scene is asked once, in a small card, "Want to see it in 3D?"
(`#mode` in the layout, `watchMode` in `app.js`, texts `mode.*`). The answer is kept in that browser (`localStorage`, key `sva_3d`:
`1` for 3D, `0` for the regular page) and can be changed with the link at the bottom of every page. Visitors who asked their
device for less motion, or whose browser has no WebGL, are not asked and get the regular page.

## Plans

The buttons open the Tribute checkout (`exclusiveUrl`). `plans` holds the prices shown on the page and must match Tribute. `firstMonth` is the discounted first month there: set it to 0 when that discount is switched off.

## Single picks

`singles.json` lists picks sold one at a time. While nothing is on sale a locked card shows instead (`singlePrice` in `config.js`), and each pick locks again at its start time.
The file is public, so it must never contain the pick itself: Tribute delivers that after payment.

```json
[{"match": "Team A v Team B", "sport": "Football", "league": "La Liga", "odds": 2.15, "price": 3,
  "starts": "2026-12-22T22:00+02:00", "url": "https://web.tribute.tg/p/..."}]
```

## Tests

```
node tests/check_i18n.js        # texts in sync, generated pages current, singles.json safe, no results
node tests/browser_check.js     # end to end in Chromium (needs playwright; BASE_URL=... for a live site)
```
