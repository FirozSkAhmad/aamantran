# Visual checks

Headless checks of the real landing page. They are how every change to the 3D phone,
the scroll choreography and the films has been verified. Run them before pushing any
change to `site/`.

## Setup (once)

```bash
cd tools/visual-check
npm install
```

You also need:
- Playwright with Chromium. A cloud sandbox usually has a global install, and the
  checks find it. Elsewhere, run `npm i -D playwright && npx playwright install chromium`.
- `python3` with Pillow, for contact sheets.
- `ffprobe`, for `media.mjs`.

The dev server must be running: `python serve.py 5180` from the repo root. Set `BASE`
to point the checks somewhere else.

Every CDN library (three, gsap, lenis, qrcode-generator) and both web fonts are served
from this folder's `node_modules`. The checks therefore behave the same with or
without internet access.

## The checks

| Command | What it proves |
|---|---|
| `node film.mjs` | A frame every 0.4 screens down the whole page at phone size, plus `out/phone/sheet.png`. Review every frame: the phone must never overlap words. |
| `node film.mjs --w 1440 --h 900` | The same at desktop size (`out/desktop/`). |
| `node film.mjs --w 1291 --h 588 --name short` | A short laptop window (the owner's own screen). |
| `node film.mjs --w 390 --h 664 --name iphone14-safari` | What a phone browser really shows: Safari's bars leave 390×664 of an iPhone 14, and 375×548 of an iPhone SE. Check phones at these heights, not at full screen size. |
| `node film.mjs --at 0,2700,15000` | Only those scroll positions. |
| `node film.mjs --intro` | The opening animation, frame by frame. |
| `node fling.mjs --from 1 --to 0 --step 70` | Fast scroll up the whole page. Must report `jumps: 0`. Also run `--from 0 --to 1`. |
| `node phone-taps.mjs` | Taps everything on the landing as a phone does (390×664 by default; `--w 360 --h 640` for a small Android): every link and button at least 40 px tall, in-page links scroll to their sections, Personalise, plans and films open the right pages, every question opens and closes, and nothing is wider than the screen. |
| `node intro.mjs` | The opening, frame by frame, with scrollbars shown as on Windows: no layout shift when the page unlocks, no resize or snap while the phone arrives, and no frame where it jumps. `--w 390 --h 844` for a phone. |
| `node behave.mjs` | The film starts only after the phone lands, and the page settles on the closing scene and then the footer. `--turn` also films one collection turn into `out/turn/`. |
| `node qr.mjs` | The styled QR codes still decode, at small and large sizes. |
| `node media.mjs` | Every film is standard BT.709 web video, and its first frame matches its poster. |
| `node template.mjs --id engagement-palace` | A template's story frame by frame. Guests play the engagement one in steps; the checks jump through it with `window.__seek(p)` (`--at 0.9,1` for its end card; `--data file.json` for other details, e.g. long or Hindi names; `--tier low --reduced` for an older phone with reduced motion). |
| `node template-cost.mjs` | What a template costs a phone: seconds until ready, texture memory uploaded, and draw calls per frame along the story. Run it before and after adding detail (point `BASE` at a second server running the old version to compare). |
| `node template-fit.mjs` | The engagement end card for any couple on any screen: 11 sizes (320×568 to 1920×1080) × names (long, the studio's 24-character maximum, Hindi, Telugu, Tamil, a long venue, empty lines). It measures that names stay inside the arch, the "&" has clear space from both names (each photographed alone on a plain background), words stay above the buttons, and buttons stay on screen. A software renderer is slow at large sizes with both 3D layers, so allow it time. Frames go to `out/fit/<size>/`. Use `--quick` for phones only, `--sizes 390x844 --cases tamil` to narrow. |
| `node template-actions.mjs` | The card's buttons as guests use them: Directions (Maps links trusted only from Google, addresses and coordinates become directions) and Save the date (Google Calendar on Android and computers, Apple or Google on iPhone, a valid .ics). |
| `node template-petals.mjs` | The engagement template's rose petals belong to the card: none before it appears, none left after scrolling back out, none out over the sky beside the arch, never one behind the arch, and the shower falls in front of the words (phone, computer, older phone). |
| `node studio.mjs` | The studio at 10 window sizes (320×568 to 1920×1080, including a short 1351×590 laptop): the whole preview phone and its controls show, the QR code isn't covered, the design's name fits the bar, and the design picker opens inside the window, works by keyboard and mouse, and switches designs. |
| `node capture.mjs engagement` | Re-records a template's preview film and stills for the landing (same recording as `tools/capture.py`, for machines without Python Playwright). |

## On a real Android phone

Emulation is not the phone: its GPU, its network and its real frame rate only show on
the device. With the phone plugged in by USB and USB debugging on (Developer options):

```bash
adb forward tcp:9222 localabstract:chrome_devtools_remote   # the phone's Chrome DevTools
adb reverse tcp:5181 tcp:5181                               # the phone's localhost:5181 is this PC
python serve.py 5181                                        # a local copy, reached over the cable
```

Then Playwright's `chromium.connect_over_cdp('http://localhost:9222')` drives the
phone's own Chrome tab: screenshots come from the phone, and `adb shell input swipe
540 1750 540 1050 260` scrolls with a real finger-like swipe (momentum included).
Measure the frame rate in the page with a `requestAnimationFrame` counter, and the
opening with `performance.mark`s. `adb reverse/forward --remove-all` when done.

Measured on a Motorola Edge 40 Neo (Mali-G610, 8 cores, 90 Hz, Chrome 156; 5 Nov
2026): 84 fps average while swiping the whole page, 11 of 6,566 frames over 50 ms,
none over 100 ms.

The opening marks each step as `open:boot`, `open:catalog`, `open:fonts`,
`open:images`, `open:lighting`, `open:textures`, `open:compiled`, `open:scene`,
`open:lift` (the curtain starts to rise), `open:reveal` (the headline starts to rise)
and `open:phone` (the phone starts to arrive). Read them with
`performance.getEntriesByType('mark')`, clearing the cache first for a first visit
(`Network.clearBrowserCache` over DevTools). On that phone the curtain starts to rise
2.4 s into a first visit on a good connection and about 2.1 s on a return visit.

## Things learned the hard way

- **A software renderer is slow.** It draws a few frames a second, so time-based
  animations look further along than they are. A time-based fling (`--speed`) takes
  huge steps per frame and reports false jumps. Use `--step`, and film turns with
  `behave.mjs --turn`, which slows the page clock.
- **Wait long enough** (`--wait`, default 2.3 s) for the phone to settle into each pose.
- **Reduced motion holds the films still.** Never test colour with `reducedMotion: true`.
- **A software renderer can freeze for seconds on one frame.** `behave.mjs` waits
  for 4 s of stillness before reading where the page settled. A real freeze on the
  page (for example a canvas losing its surface) shows up as a large frame gap. To
  find one, trace `requestAnimationFrame` gaps.
- **The screen dims and wakes** when it changes design in view. A black screen in a
  frame is usually that moment caught mid-change, not a bug.
