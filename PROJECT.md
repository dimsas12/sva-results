# SVA CONSULT website redesign

Working notes for the redesign. Keep this file current: goals, decisions, open items, how to preview and deploy.
This repository is public, so nothing private goes in here (no results figures, no pick lists).

## Goal

Make the site far more attractive to a new visitor and get more of them to
1. join the free Telegram channel, and
2. subscribe to Exclusive.

It should feel like a premium sports-data product with real motion (smooth movement, transitions, custom graphics),
not a generic tipster page or a template. The identity stays: logo, blue, dark sections, big condensed type.

## Rules

- Mobile first. Most visitors arrive from TikTok and Telegram on a phone: no lag, no layout jumps, fast on mobile data.
- Respect `prefers-reduced-motion`. Text stays readable and everything works if the animation does not load.
- Every number, result and pick comes from the real record. Verify before showing. No invented testimonials,
  user counts, urgency or profit guarantees.
- A clear 21+ and responsible gambling notice with the Greek helpline (KETHEA gambling line 1114, free call; checked 23 Dec 2026).
- Do not break: Tribute payment links, Telegram links, the single pick unlock (`singles.json`, pushed to `main` by the daily scans),
  the months claim switch (`record` in `config.js`).
- The live site is not replaced until the owner approves.

## Content that stays (wording, numbers and links from the live site)

Months in profit with the monthly strip · one night's work (prices compared, numbers filter, injury and price cuts,
the picks sent, the result) · a free pick example with odds, stake, reasons and risk · sports and leagues ·
stake percentage with a bankroll example · plans (Free, Exclusive monthly, Exclusive yearly, single locked pick, Tribute) ·
FAQ · EL/EN switch · responsible play wording.

## Process

1. Audit the current site. Done, 23 Dec 2026 (summary below).
2. Two design directions for the hero and the night section, as working previews. Done, 23 Dec 2026: `preview/a`, `preview/b`.
3. Owner picks one. **Waiting.**
4. Build the full site in that direction on this branch.
5. Test phone and desktop widths, both languages, every link and button, performance.
6. Owner approves, then merge to `main` and publish.

## Audit of the current site (23 Dec 2026)

Works: strong type and colour identity; the night told with real numbers; honest wording; very light (no libraries, about 60 KB of fonts);
both languages complete; reduced motion handled.

Weak:
- The hero is a flat blue block with no graphic of its own; nothing in it says "data".
- The night is the centrepiece but it is a list of names being struck through. The 3,314 prices are a number, never a picture.
- On a phone the pinned night needs eight taps or a very long scroll, with the names dimmed and small.
- On desktop the night leaves half the screen empty and body text is small.
- Stake, sports and plans sections are plain blocks; the slider moves numbers and nothing else.
- The free channel button appears in the hero and the free pick section only; the phone join bar points to the plans alone.
- Age notice says 18+ and sits only in the footer.

## The two directions

Both use the site's own `i18n.js` and `config.js`, so wording and links are the live ones. New lines (age notice, preview note)
are in `preview/shared.js`.

- **A, "Night shift"** (`preview/a`): dark hero with a dot grid, a court drawing itself and month slabs rising.
  The night is one pinned canvas of 3,314 dots, one per price compared. The scroll position drives every dot: all but 89 fall,
  twelve fly to a name each, the cuts strike names out, two are left and turn green. Next button kept on phones.
- **B, "The cut"** (`preview/b`): blue hero with a chart of the record that draws itself (shape only: no axis, no figures).
  The night is told chapter by chapter in the normal page flow, nothing pinned. A bar under the header counts what is left
  (3,314, 89, 12, 9, 6, 3, 2) and the two picks end as tickets that get a "won" band.

## Decisions

- No animation library. Canvas, SVG and CSS only, so the page stays light (each preview adds under 25 KB before compression).
- Motion sits on top of a finished still page (`.motion` / `.js` class added by the script only when it can run).
- Dots, not invented odds: each dot stands for one real price compared; no made-up numbers are drawn.
- Age notice is 21+ in the header and next to the helpline.
- Previews carry `noindex` and live under `preview/`, on this branch only.

## Open items

- Owner: choose A or B (or parts of each).
- Owner: results chart. B's hero chart shows the shape of the record at each month end. Confirm that this much is fine to show,
  since the full record was taken off the site.
- Owner: 21+ wording replaces 18+ everywhere, and whether the helpline line also goes in the header menu.
- After the choice: free pick, sports, stake slider, plans, single pick, FAQ, sport pages, 404, share images, tests.
- Months claim: recheck at the start of each month (see README).

## Preview

```
python3 -m http.server 8801        # from the repository root
# http://localhost:8801/preview/a/   and   /preview/b/     (?lang=el or ?lang=en)
```

Nothing on this branch is published. GitHub Pages serves `main` only.

## Deploy (unchanged)

Edit, run `node tools/gen_pages.js`, `node tests/check_i18n.js`, `node tests/browser_check.js`, push to `main`.
`svaconsult/svaconsult.github.io` copies `main` on a schedule; run its "Publish site" workflow to publish at once.
