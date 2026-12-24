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
2. Two design directions for the hero and the night section. Done, 23 Dec 2026 (commit 'Redesign: PROJECT.md and two design previews').
3. Owner picked **A, "Night shift"**, 23 Dec 2026.
4. Full site built in that direction on this branch. Done, 23 Dec 2026.
5. Tested: phone, tablet and desktop widths, both languages, links and buttons, reduced motion, performance (results below).
6. Owner asked for two fixes and then to publish (23 Dec 2026): each step of the night must finish its movement, and the Greek must read as natural Greek. Both done, merged to `main` the same day.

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

## What was built (direction A)

- Header: dark, with the 21+ badge next to the language switch.
- Hero: dot grid with a slow reading line, a court that draws itself, the headline rising word by word, month slabs growing in.
- The night: one pinned canvas of 3,314 dots, one per price compared. The scroll position drives every dot: all but 89 fall,
  twelve fly to a name each, the cuts strike names out, two are left and turn green. Next button on phones. A meter shows the step.
- After the night: both buttons (free channel, plans).
- Free pick: the slip tilts in and the WON band wipes across (as before), on a slanted white band.
- Sports: a line drawing per sport (NBA court, European court, pitch) that draws itself; the row fills blue on hover or tap.
- Stake: the slider fills, the euro amounts follow with a bar each, and 100 squares show the bankroll with the three stakes filled in.
- Plans, single pick, FAQ: same content and links, cards rise in, hover lift, dotted blue field.
- Phone bar at the bottom now has two buttons: free channel and plans.
- Sport pages share the new header, hero and styles.

## Decisions

- No animation library. Canvas, SVG and CSS only. The whole home page is about 180 KB with fonts and icons before compression.
- Motion sits on top of a finished still page: `style.css` up to the motion block is the still page; `app.js` adds `.ready`
  (page), `.live` (night) and `.in` (on screen). If the script fails, or with reduced motion, the still page shows.
- Dots, not invented odds: each dot stands for one real price compared; no made-up numbers are drawn.
- No results chart: the full record stays off the site (owner's decision of 23 Dec 2026).
- Age notice is 21+ (header badge, footer, responsible gambling text).
- Inline styles are not allowed by the page's Content-Security-Policy: set CSS variables from `app.js`, never in the HTML.
- The night runs on a clock, not on the scroll position: the scroll only chooses the step, and each step always plays to its end
  (owner's request: nothing may stop mid-movement).
- In the night, a step's own names are highlighted first, crossed out after, and stay brighter than older cuts while that step is on.
  The pick in doubt stays open during its step and is crossed out in the next (owner's request).
- Greek is written as Greek, not translated from the English: betting words as Greek bettors use them (αποδόσεις, ποντάρεις, ματς, σκεπτικό).
- The class `.field` is the blue band. Do not reuse it for anything else.

## Test results (23 Dec 2026)

- `node tests/check_i18n.js`: OK. `node tests/browser_check.js`: ALL OK (every page, EL and EN, 360 / 768 / 1280 wide).
- Phone profile with a 4x slower processor: no layout shift (CLS 0), the night scene holds 60 frames a second (95% of frames within 33 ms).
- Chromium only. Not yet checked on a real iPhone (Safari) or Android phone.

## Open items

- Check on a real iPhone before publishing (sticky scene, address bar, dot sharpness).
- Months claim: recheck at the start of each month (see README).

## Preview

```
python3 -m http.server 8801        # from the repository root
# http://localhost:8801/   and   http://localhost:8801/en/
```

Nothing on this branch is published. GitHub Pages serves `main` only.

## Deploy (unchanged)

Edit, run `node tools/gen_pages.js`, `node tests/check_i18n.js`, `node tests/browser_check.js`, push to `main`.
`svaconsult/svaconsult.github.io` copies `main` on a schedule; run its "Publish site" workflow to publish at once.
