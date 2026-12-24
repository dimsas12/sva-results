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

## The 3D layer (branch `redesign-3d`, 24 Dec 2026)

Owner's brief: one long home page where the scroll drives a live 3D story that reacts to the visitor; keep everything in "Rules".

- `scene.js`, raw WebGL (WebGL 1), about 40 KB, no library and no asset files. One fixed canvas `#gl` above the section backgrounds
  and under the texts (`.gl` rules at the end of `style.css`), so the same lights pass behind every section.
- The story, one light per price compared: the lights fly in and take their seats in an arena (hero) -> the camera goes inside
  (3,314) -> a leaning sheet of blue light turns once around the house and puts all but 89 out -> twelve lights come to the names,
  each tied by a thread to its light in the stands; a cut name loses its light -> two are sent (a pulse runs down the thread) ->
  both win and the whole house stands up once in green -> the lights leave and draw the court or pitch of the sport under the
  pointer (on phones: the sport in the middle of the screen) -> a floor of lights where one in a hundred stands up (a 1% stake)
  and a wave runs when the slider moves -> the same floor under the plans -> the logo.
- Reacts to: scroll (camera, shape, speed streaks), pointer or finger (lights are pushed and lit, camera leans), hover on a sport,
  the bankroll slider, and the tilt of the phone where the browser gives it without a permission prompt.
- `app.js` still owns the steps of the night, the names and every text; it calls `SVA3D.night(step, enter)`. The lights follow the
  steps a little behind the words so the blade can be seen. The DOM of the night is unchanged, so the tests of the steps still hold.
- Colours by place: white and blue on navy, ink on the white band, white on the blue band (the shader is told where those bands are).
- Speed: 3,314 points and a few lines, no post-processing. Pixel ratio capped at 1.5 (desktop) and 2 (phones); half the frames when
  nothing moves; if frames are slow the picture is made smaller, and if that is not enough the scene stops and the 2D night takes over.
- Fallbacks: reduced motion -> still page, no canvas. No WebGL, lost context or a too-slow machine -> no `.gl`, 2D night of `app.js`.
- The visitor chooses (owner's request, 24 Dec 2026, when asking to put this live): the regular page loads first and a small card asks
  once "Want to see it in 3D?". Yes starts the scene in place; no keeps the regular page. The answer stays in the browser
  (`sva_3d`) and the footer has a link to change it (the page loads again). No one is asked where 3D cannot run or with reduced motion.
- Footage: the brief asked for clips made with Muse Video 2 on Higgsfield. The Higgsfield connector available to the session was
  read-only (it cannot generate), no `higgsfield` command was installed, and the workspace had 10 credits. No footage was made,
  0 credits were spent, and the page has no video element or empty slot: the 3D scenes carry those moments.
- Not checked: a real Intel Iris Xe or NVIDIA laptop, a real iPhone or Android phone. Built and tested in headless Chromium
  (software WebGL) only.

## Decisions

- No animation library. Canvas, SVG, CSS and (since 24 Dec 2026, with the owner's leave to replace this rule) one hand-written WebGL scene, `scene.js`. Still no library: the whole home page is about 220 KB with fonts and icons before compression.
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

## Test results, 3D layer (24 Dec 2026)

- `node tests/check_i18n.js`: OK. `node tests/browser_check.js`: ALL OK, including the new checks (the 3D layer runs on the home page
  and on a sport page; reduced motion has no 3D layer; without WebGL the page works and the night is drawn in 2D).
- Headless Chromium, software WebGL: the scene's own work per frame is about 0.5 ms on desktop and 2 ms (5 ms at worst) on a phone
  profile with a 4x slower processor, while scrolling the whole page. This says nothing certain about a real graphics chip.

## Open items

- Check on a real iPhone before publishing (sticky scene, address bar, dot sharpness).
- Months claim: recheck at the start of each month (see README).

## Preview

```
python3 -m http.server 8801        # from the repository root (Windows: py -m http.server 8801)
# http://localhost:8801/   and   http://localhost:8801/en/
```

On Windows, `tools\preview.cmd` does the same and opens the browser (needs Python or Node).

The 3D layer was merged to `main` on 24 Dec 2026 at the owner's request. GitHub Pages serves `main` only.

## Deploy (unchanged)

Edit, run `node tools/gen_pages.js`, `node tests/check_i18n.js`, `node tests/browser_check.js`, push to `main`.
`svaconsult/svaconsult.github.io` copies `main` on a schedule; run its "Publish site" workflow to publish at once.
