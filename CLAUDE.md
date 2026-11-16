# Lovefinch (the repository, folder and Vercel project are still called aamantran)

Cinematic 3D invitation websites (weddings, engagements, first birthdays) for India.
A customer picks a template, adds their details in the studio, pays for a plan, and
gets a link (`name.lovefinch.in`) that guests open from WhatsApp, almost always on
a phone. Plain HTML, CSS and ES modules (three.js, GSAP, Lenis from jsDelivr, with
pinned versions) and a small Python dev server. No build step yet.

## Read first

1. `docs/ROADMAP.md`: where things stand, what's next (checklists), and the owner's
   decisions and preferences. **Start here, and update it when you finish work.**
2. `docs/ARCHITECTURE.md`: how it works now, and the agreed plan to scale to
   hundreds of templates (one repo, `template.json` contract, frozen versions on a
   CDN, an edge Worker for customer links, Postgres).
3. `docs/HOSTING-AND-COSTS.md`: the free-tier stack (Cloudflare Pages, Workers and
   R2, Neon, Razorpay) and when to start paying.

## Run it

```bash
python serve.py 5180          # http://localhost:5180/ and /studio/
python serve.py 5180 --lan    # phones on the same Wi-Fi can scan the QR codes
```

Published test invitations open at `http://<name>.localhost:5180/` or `/i/<name>/`.
Drafts and sites are written to `data/` (git-ignored).

## Map

| Path | What |
|---|---|
| `index.html`, `site/landing.js`, `site/landing.css` | Landing page and its scroll choreography |
| `site/scene.js` | The 3D phone: model, screens (films, chat, thank-you, soon), poses |
| `site/base.css` | House palette, type, buttons and links (shared with the studio) |
| `site/catalog.json` | Brand, plans and prices, occasions, templates with films and posters |
| `site/qr.js` | Styled QR codes (landing and studio) |
| `studio/`, `site/studio.js`, `site/studio.css` | The studio. Per-template forms are in `FORMS` (moving to `template.json`) |
| `engagement-palace/`, `wedding-gatefold/` | The first two templates. Since 16 Nov 2026 Palace Courtyard is the only design in the catalogue (owner's decision); Pearl Gate's code is kept but it is out of the studio and the landing. Each reads its data via `shared/invite-source.js`. The engagement one plays its story in steps, one for each scroll (see below) |
| `engagement-dawn/` | "First Light": the sunrise engagement design, made of photographs (see below). The palace design's engine on a new scene. Out of the catalogue since 16 Nov 2026, code kept |
| `engagement-royal/` | "Royal Courtyard": Palace Courtyard's story in the owner's photographs (see below). Out of the catalogue since 16 Nov 2026, code kept |
| `art/dawn/`, `art/palace/` | The owner's original photographs for First Light and Royal Courtyard (not deployed). The site uses the compressed copies and cut-outs in each template's `art/` |
| `tools/art/royal.py` | Prepares Royal Courtyard's photographs: lines them up, cuts out the flowers, doors, gates and petals, writes `royal.json` |
| `tools/sounds/dawn.py` | Makes First Light's own two sounds (the swell and the chime) |
| `api/`, `vercel.json`, `package.json` | The hosted backend on Vercel: drafts, name check, payment (`orders.js`, `payments/verify.js`, `razorpay-webhook.js`, helpers in `_pay.js`), free early-access publishing (`invitations.js`, closed once Razorpay keys are set) and customer links at `/i/<name>/` (`site.js`). Same contract as `serve.py`, which has no Razorpay and publishes free |
| `db/` | Postgres schema for Neon and `migrate.mjs` (`npm run migrate`, after `vercel env pull`) |
| `serve.py` | Dev server: static files, `/api/drafts`, `/api/invitations`, `/api/names`, customer links |
| `tools/capture.py` | Records each template as the landing's preview film and stills (`tools/visual-check/capture.mjs` does the same, and works in the cloud) |
| `tools/visual-check/` | Headless checks of the landing page (see its README) |
| `tools/check-domains.py` | Asks the .in registry which domain names are free (run locally) |

## How the landing page moves (read before touching `landing.js` or `scene.js`)

- **Heights:** on a phone the window's height changes as the address bar slides away.
  `measure()` therefore uses `M.H`, the held scenes' height (100svh), for scroll, and
  `M.C`, the canvas's height (100lvh, `#probe`), to place the phone. A height-only
  resize on a touch screen is ignored. Never measure with `innerHeight`.
- **Poses:** the page sets a pose for the phone `{x, y, h, rx, ry, rz, turns, dark,
  shadow, glue}` in screen terms. `frames` maps scroll positions to poses.
  - `measure()` fits each pose to the words: `beside()` on wide screens (the phone is
    centred in the room right of the text), `between()` on narrow ones (the phone
    sits between text blocks). Never hard-code positions that ignore the layout.
  - On phones (`NARROW`) the phone faces the reader square on (`ANGLES_NARROW` is all
    zeros, and the pose's `sway: 0` stops its idle turning: even a tenth of a radian
    read as tilted on a phone), scenes hold for less (the phone heights at the end of
    `landing.css`), and `measure()` pulls each scene up
    (a negative top margin) so its words arrive as the last scene's leave. Without
    that, each hand-over scrolled half a screen of empty page. Because they overlap,
    those scenes let taps through (`pointer-events: none`, except on their links and
    buttons). Otherwise a scene's empty space covered the buttons of the one before
    it: the hero's two buttons did nothing on phones.
  - Segments marked `'linear'` move the phone **with the page**: `glue: 1` means the
    scene follows exactly, with no smoothing. `'jump'` switches while the phone is out
    of sight. The scene never sweeps the phone across the window to an off-screen
    target; that caused the "rocket" jumps.
- **The opening:** the loading curtain (the owner wants it) holds the name while the
  page and the 3D phone get ready, its gold line filling as each part loads. Then it
  lifts. An inline script in `index.html` sets `html.opening`, which keeps the headline
  and the bar hidden until the lift. As the curtain rises, the headline rises line by
  line and the rest follows. These use Web Animations, not GSAP, so a busy main thread
  can't make them stutter. With them the phone flies in, the page's original opening
  and the owner's choice: it rises from below the fold, turning from its back to its
  screen (`load` in `measure()`), and lands in the hero's pose (square on, on a phone).
  The film plays as it lands. The flight follows its own clock (`fly()`,
  `INTRO_TIME`), glued (no scene smoothing), and never advances more than a frame at
  once, so a stall pauses it rather than making it leap. `html.opened` marks the end,
  which the checks wait for. The page reserves the scrollbar's room
  (`scrollbar-gutter: stable`), so unlocking it after the curtain doesn't narrow it
  under the phone.
  Check with `node intro.mjs`.
- **Collection turns** are time-based (`turnTo()`, `TURN_TIME`), not scrubbed. Crossing
  a hand-over point plays one full turn. Screens change only while the back faces
  the viewer (`setScreen(name, quiet)`).
- **Screens:** `scene.setScreen()` chooses what shows. A change in view dims and wakes
  the screen. Films wait for `scene.playFilms(true)`, called when the opening lands.
  Swapping between a picture and a film must rebuild the screen shader (`setMap()`),
  or films come out washed.
- **The finale:** `.closing` is sticky inside `.finale`. The footer rises over it. The
  page settles on the closing, or on the fully raised footer (the settle ticker in
  `landing.js`). On phones the settle is its own GSAP glide, cancelled by a touch.
  The canvas opacity never goes below 0.001, because a fully transparent WebGL canvas
  loses its surface and stalls when it comes back.
  - **On phones the finale works differently** (owner's report: it glitched on scroll).
    - Night doesn't fade the whole page. A 1.2 s colour fade turned the screen grey
      mid-scroll. Instead `.finale` is its own dark block, under the canvas (no layer
      of its own), with the closing's words lifted above the canvas.
    - The page and the bar turn dark at once, as the block's edge passes under the bar
      (`M.bar`).
    - The footer is a whole window tall, so it covers the phone, and the canvas never
      fades there. Half-faded, the phone hung over the closing like a ghost.
- **QR codes** (`site/qr.js`) keep a 2-module quiet margin inside the SVG, and draw
  the alignment squares whole. Both are needed for large codes to scan.

## The engagement template plays in steps (`engagement-palace/js/main.js`)

- The page never scrolls. One master timeline (100 units) holds the whole story.
- Each scroll gesture (a wheel turn, a swipe, an arrow key) plays one step through,
  in its own time. `STOPS` are where the story rests; `LEGS` say how each step plays.
  - Step 1: the flowers part, ending on the first (wooden) door.
  - Step 2: the doors open, then through them the gate opens, then the card and
    the names.
  - Scrolling up plays the same two steps back.
  - The playhead runs at an even pace, forward and back, because every part of the
    story eases itself. Easing the whole way back rushed the walk out of the
    courtyard.
- A gesture is spent once it has played a step, and scrolls while a step plays are
  ignored, so a trackpad's momentum never runs on into the next step.
- "Scroll to open" shows only while the story is at rest. That was the owner's brief:
  a guest should always know when to scroll and when to watch.
  - On a touch screen (`pointer: coarse`) it reads "Swipe up to open". In place of the
    mouse wheel, a hand holds a phone and its thumb swipes up the screen (owner's
    idea). A couple's own wording for the hint wins.
- With no scrolling the address bar never slides, so the stage is `100svh`.
- Every letter of the end card stays readable (owner's brief). Petals fall behind the
  words and in front of the card only beside them (`keepClear`, `bands()`); the small
  lines have size floors, and a short card closes its line spacing (`--tight`) before
  the names shrink. `template-petals.mjs` and `template-fit.mjs` hold both.
- Music and sound (`js/music.js`): the track starts with the guest's first touch,
  click or key (a scroll can't start sound), and each moment's sound plays as the story
  passes it, forward or back (`CUES` in `main.js`: a sound for each way). The owner
  picked them by ear (soft swooshes, and twinkles across the card; never literal foley, which sounded
  like a door at midnight). The sound button turns both off.
- A guest first sees the welcome on the curtain (names, "Open the invitation"); its tap
  starts the music and opens the story (owner's brief). The studio's preview shows it too
  (owner's report: it had skipped it); only a browser driven by script
  (`navigator.webdriver`) skips it, and `?gate=1` shows it for a check.
- The curtain's rings (the inline script in each `index.html`) are drawn by a worker on
  an OffscreenCanvas, so they keep drawing while the 3D scene's setup holds the page
  (a second or more on a phone); their speed is aimed to finish as the loading does
  (owner's report: they stuck half-way). Palace Courtyard uploads its pictures one a
  frame and reports each. The page draws them itself where a worker can't.
- The names are written in the script the couple picks in the studio (`nameFont`; the
  list, sizes and loading are in `shared/name-fonts.js`; styles read `--script` and
  `--script-scale`). Great Vibes is the default and comes first. First Light and Royal Courtyard share it.
- `window.__seek(p)` jumps to any point (0 to 1). The visual checks and the film
  capture use it; the studio uses its `invite:goto` message (it lifts the welcome) and reloads the frame to replay.

## First Light is photographs brought to life (`engagement-dawn/`)

- The owner found the palace design "cartoonish" beside photographic invitations. This
  one draws nothing by hand: four photographs (the owner's, made in Gemini) and one
  shader (`js/stage.js`). It has no faith's symbols (owner's brief: for everyone).
- Three photographs are the same lake from the same spot (before sunrise, first light,
  golden morning) and line up to the pixel; the fourth looks out through the pavilion's
  arch. If one is replaced, the constants at the top of `stage.js` and in its shader
  (the shore, the sun, the pavilion, the arch's opening) must match the new picture.
- What the shader adds: moving water, drifting mist, stars and lamps that flicker, a
  dawn that spreads from where the sun rises (never a flat fade), the sun's rays and
  sparkle, and the flight in through the arch. Birds, dust and petals are a plain
  canvas over the scene and under the words.
- The story, `STOPS` `[0, 46, 100]`: the sunrise; then the flight in and the card. The
  card's part (80 to 100) is the palace card's own, at its pace. The hint names what the
  next step brings ("for the sunrise", "to step inside").
- The words lie on the sky, so a soft brightness (`#veil`) and a halo keep every letter
  readable. Petals and dust fall behind the words.
- On a screen wider than the pictures, their edges carry on sideways (`pic()` in the
  shader): mirrored on the left; on the right, where a mirror would show a second sun,
  the lake's edge is drawn out and the arch's pillar repeats into a wall.
- Without WebGL2 the photographs themselves fade and grow (`#still`). `?gl=0` shows it.
- Sounds (`tools/sounds/dawn.py` makes the first three): `swell` as the sky turns,
  `chime` as the sun shows, `flight` for the flight (the one time the guest moves),
  `twinkles` on the card. The owner asked for them to be chosen for them, so they were
  chosen by measuring the music: its notes (the swell is D and A, which grate least
  against it), the room it leaves (above 5 kHz), and what a phone's speaker can play
  (nothing depends on a note below 300 Hz). Keep to those three rules for a new sound.
  The music is a little softened before sunrise and opens out with it.
- In the catalogue it has `"landing": false`: it is in the studio's picker, and joins the
  landing page once its own film is recorded (the phone there plays one film an occasion).

## Royal Courtyard is Palace Courtyard in photographs (`engagement-royal/`)

- The owner's brief (15 Nov 2026): Palace Courtyard's exact story and steps, without its
  drawn ("cartoonish") look. Palace Courtyard itself is kept as it was.
- Seven photographs (and one of petals) that the owner made in Gemini, each from the one
  before, so each is a "station" inside the last: the entrance behind flowers, the
  entrance, the doors close, the courtyard through the open doors, the golden gates
  close, the garden through the open gates, the arch where the card is written.
  `tools/art/royal.py` measures how they line up (feature matching) and cuts out what
  moves; `art/royal.json` holds the measures. Re-run it whenever a picture changes.
- `js/stage.js` draws it in WebGL2: the camera flies from one station to the next and
  hands over as they match (`state.cam`, 0 to 3); the flowers part in two halves; the
  doors and gates are cut out of their pictures and swing on their hinges in perspective
  onto what lies behind them, the doorway around them never changing; a light through
  the doors; a zoom blur on the flights; photographed petals on the card.
- Steps as in Palace Courtyard: `STOPS` `[0, 30, 100]`; the same sounds, cues, welcome,
  card and wax seal, and the music muffled behind the doors.
- It is a portrait on every screen (owner's decision: no desktop pictures for now). On
  a wider screen it stands in a column (`#col`, `--colw`, 0.6 of the height) over a
  blurred copy of the station's picture (`#back`). `placeCard()` measures the column.
- Without WebGL2 the stations' pictures fade one into the next (`?gl=0`).
- Checks: `template-fit.mjs` and `template-actions.mjs` with `--id engagement-royal`.
- In the catalogue with `"landing": false`, like First Light, until its film is recorded.

## Before pushing a change to the landing page

Run the checks in `tools/visual-check/` with the dev server up (`npm install` there
once):

- `node film.mjs` and `node film.mjs --w 1440 --h 900`, then review every frame of
  `out/*/sheet.png`;
- `node fling.mjs --from 1 --to 0 --step 70` (and `--from 0 --to 1`), which must
  report 0 jumps;
- `node behave.mjs`, `node intro.mjs`, `node qr.mjs` and `node media.mjs`;
- `node phone-taps.mjs`, and `node film.mjs --w 390 --h 664` and `--w 375 --h 548`
  (the heights a phone browser really shows).

For the studio on phones, open it at 390×664 and walk it: form, picker, Preview (and
back), Get your link, Publish.

For the studio, run `node studio.mjs`. For the engagement template, run
`node template-fit.mjs --quick`, `node template-actions.mjs` and `node template-petals.mjs`.
For First Light and Royal Courtyard, the first two with `--id engagement-dawn` and
`--id engagement-royal` (neither has a petals check).

## Conventions

- Comments explain *why*, in plain English, the way the existing files do. Keep that
  voice.
- Copy is short, warm and literal. Indian English, ₹ prices, India time (`+05:30`).
- New libraries come from jsDelivr with exact versions in the import map
  (`index.html`).
- Films are H.264, BT.709, limited range (`media.mjs` explains the ffmpeg command).
  Never re-grade them.
- Work on a branch, and push only when asked or when a piece of work is complete.
  Commit messages say what changed and why.
