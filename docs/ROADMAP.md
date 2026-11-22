# Roadmap and decisions

The living record of where Aamantran stands. **Update it at the end of every piece of
work**: tick what's done, add what was learned, and note any decision the owner made.

---

## Where things stand (1 November 2026)

- **Branch `landing-redesign`** holds all the landing-page work below. It is not yet
  merged into `main`. Merge it (or open a PR) before starting step 1, so `main` is
  the single source of truth.
- Branch `phone-titanium-back` is an abandoned experiment (blue titanium phone). It is
  superseded by `landing-redesign` and safe to delete.
- Two templates are live in the collection: **Palace Courtyard** (`engagement-palace`,
  engagement) and **Pearl Gate** (`wedding-gatefold`, wedding, four themes). **Balloon
  Garden** (first birthday) is listed as "in preparation", with no template yet.
- The brand is **Lovefinch** (owner's choice, 16 Nov 2026): `lovefinch.in` bought at GoDaddy; `site/catalog.json` carries the name, domain and `hello@lovefinch.in`. Still to do: point the domain at Vercel (wildcard needs Vercel nameservers), then Zoho mail for `hello@`, `SITE_DOMAIN` in Vercel, Google sign-in redirect addresses, Razorpay. The trademark search for "Finch" on IP India is still the owner's to do.

### Done on `landing-redesign`

- [x] The 3D phone is black glass with a brushed-gold frame, with a Pro-style camera
  plateau (three lenses, flash, depth sensor) and gold lens rings.
- [x] Scroll choreography: the phone's position is fitted to the words around it at
  every screen size, so the phone and the text never overlap (`beside()` / `between()`
  in `site/landing.js`).
- [x] The opening: the loading curtain lifts, the headline rises, and the phone
  rises turning from its back to the screen. The film holds on its first frame
  (poster) and plays only after the phone lands.
- [x] Collection: each design hand-over plays one complete, timed turn (1.9 s). The
  phone slows as its back shows, then always lands on the next design's screen. A
  fast scroll drops extra turns rather than spinning.
- [x] Details: three screens (chat message, the film, the thank-you note), all facing
  the reader.
- [x] Fast scrolling up or down never makes the phone jump. Glued segments follow
  the page exactly, and it never sweeps across the window to an off-screen spot.
- [x] The closing scene holds still and the page settles on it. The next scroll
  brings up the footer sheet, and scrolling up settles back on the closing.
- [x] Footer rebuilt: centred, built for thumbs first, no glow.
- [x] Steps light up in turn, the link types into a browser address bar, the
  pick plan is marked, and there is a frosted nav bar.
- [x] QR codes: round dots in a gold viewfinder. The quiet margin is part of the code
  (2 modules, so it scales), and alignment squares are drawn whole. Without both,
  large codes failed to decode. `qr.mjs` checks 4 link lengths × 5 sizes (90–300 px).
- [x] The settle uses its own glide on phones (the browser's smooth scroll varies
  in length), and a finger on the screen cancels it. The 3D canvas never fades to
  fully transparent under the footer: a transparent canvas lost its drawing
  surface, and getting it back froze frames when the phone faded in again.
- [x] Films show their true colours: the screen shader is rebuilt when switching
  between picture and film, and both films are converted to BT.709 (grade untouched).
- [x] `tools/visual-check/`: filmstrips, jump detection, behaviour checks, QR and
  media checks.
- [x] Architecture plan (`docs/ARCHITECTURE.md`) and hosting/costs plan
  (`docs/HOSTING-AND-COSTS.md`).
- [x] **Palace Courtyard polish** (the lead template). Research-led end card: ivory
  filling the whole arch (the arch is the border), gold script names at the centre written on as the peak, a
  stationery date trio, a countdown seal, blessing lines, and the gates opening
  edge-on. Plan, research and progress are in `docs/templates/engagement-palace.md`.
- [x] Design skill: Anthropic's `frontend-design` in `.claude/skills/`.
- [x] **Phones, properly** (owner: "most people open it on mobile, and on my phone it
  isn't looking great"). The cloud session can't reach the owner's phone, so every
  check now runs at the heights a phone browser really shows. Safari's bars leave
  390×664 of an iPhone 14 and 375×548 of an iPhone SE; Chrome leaves about 360×640
  of a small Android. Until now, every phone check had used the whole screen
  (390×844). Fixed:
  - **The studio on phones was broken, by my picker change.** A misplaced brace
    closed the phone section of `studio.css` early, so every phone rule after it (the
    full-screen preview, the bottom Preview / Get your link buttons, the form
    spacing) applied only below 340 px. The preview phone sat half off-screen under
    the form. The rules are back in place.
  - **The studio's phone preview:** the "Replay / Show the card" bar covered the
    "Back to my details" button, so you couldn't leave the preview. It now has a
    slim top bar: back on the left, "Replay" and "Card" on the right, and the
    invitation below it, never under it.
  - **"Get your link" on phones** is a sheet that rises from the bottom, with
    Publish always in reach. The link field no longer runs off the edge and hides
    `.lovefinch.in`.
  - **The landing no longer jumps as the address bar slides away.** Everything was
    measured with the window's height, which changes as the bar moves, and each
    change re-measured and snapped the phone mid-scroll. Scroll now uses the
    scenes' own height (100svh), and the phone uses the canvas's height (100lvh).
    A height-only resize on a touch screen is ignored.
  - **The 3D phone has room on real phone heights:**
    - In the hero it had shrunk to a sliver behind the button on an iPhone SE.
      Phones under 760 px tall now show the one-line promise, without the eyebrow
      or the second sentence. The hero is exactly the screen's height, and the
      phone fills the space down to the button: about half the screen on an
      iPhone 14.
    - In the collection, "Personalise" and "Watch the film" sit side by side.
    - The collection's and the details' text boxes are measured to their tallest
      item.
  - Phones start the 3D scene at 1.75 pixels per point (it was 2), and still step
    down on slower devices.
  - Every link is at least 44 px tall to a thumb (wordmark, text links, email),
    without moving anything.
  - `phone-taps.mjs` checks every tap: sizes, in-page links, studio and film links,
    plans, questions, and no sideways scroll.
- [x] Owner review of the landing (1 Nov 2026):
  - **The phone lands smoothly.** It used to hitch as it came into view, because
    it followed the opening tween exactly while out of sight, then switched to the
    scene's smoothing, which starts from zero speed. Now it follows the tween all the
    way.
  - The opening flight has its own clock that never advances more than one frame,
    so a stall pauses it rather than making it leap.
  - The scrollbar's room is reserved from the start (`scrollbar-gutter: stable`), so
    the page no longer narrows under the phone when the curtain lifts (on Windows).
  - The film's first frame is sent to the GPU under the curtain, not at the moment
    of landing.
  - A resize never snaps the phone mid-flight.
  - `intro.mjs` checks all of this.
  - **The collection keeps the hero's right margin**, so the phone stands in the
    same place as in the hero and doesn't leave a wide empty strip on the right.
  - **No camera island** on the phone's screen: the invitation fills the glass.
  - **The camera plateau's four corners match.** The bevelled outline repeated a
    point where its ends meet and where each edge meets a corner's arc (a rounding
    error apart), which kinked the rim into a small lip. The same fix cleans the
    phone body's rim.
  - The Palace Courtyard film and stills were re-recorded from the current template
    (in the cloud, with `capture.mjs`).
- [x] Palace Courtyard, second review:
  - names in Great Vibes;
  - gently translucent ivory;
  - a petal shower;
  - Directions via Google Maps, with a studio field for a Maps link or address;
  - Save the date via Google Calendar (Apple or Google on iPhone);
  - tests: 53/53 fit checks and 20/20 button checks.
- [x] Palace Courtyard, third review:
  - near petals fall in front of the words, on a second see-through layer;
  - the "&" gets its own space between gold rules, with the gap to each name
    measured;
  - the countdown is a red wax seal.
- [x] Fourth review (studio and petals):
  - Rose petals never fall behind the arch. The whole finale shower falls in front
    of the frame and the words. `template-petals.mjs` checks this.
  - The studio shows the whole preview phone in any window, including a short
    laptop (1351×590). Its grid row was growing with the phone, so the phone was
    sized to the grown row and ran off the bottom.
  - At mid widths (861–1180 px), the phone and the QR code had been placed in
    different rows, and the code was hidden. They now share the right-hand column
    side by side.
  - The design picker is a designed button (picture, name, occasion) that opens a
    small gallery grouped by occasion. Designs still being made show as "Arriving
    soon". It works by keyboard and closes on Esc or a click elsewhere. On phones it
    is a full-width sheet over a veil. `studio.mjs` checks all of this at 10 sizes.
- [x] Palace Courtyard detailing pass, for every frame that lacked detail:
  - a two-storey palace with domes and chhatris across the pool;
  - a golden-hour sky with doves;
  - a pool of lotuses and floating diyas around a line of fountains;
  - brass samai lamps by the arch;
  - flower rangolis at the gates and the door;
  - a recessed palace door.

  The plan, what was built and its cost are in `docs/templates/engagement-palace.md`.
  `template-cost.mjs` measures load time, texture memory and draw calls.
- [x] Lighter after owner review ("too heavy, keep it minimal and aesthetic for
  Gen Z"):
  - the rangolis, the lamps at the gate and the urlis at the door are gone;
  - the pool is quieter, with one line of diyas and a few mirrored lotus clusters;
  - the colours are soft and tonal.
- [x] No fountains in the pool. The first doorway's floor line no longer flickers
  (the sill no longer shares the floor's plane). Rose petals fall only with the
  card, over the card, and leave with it when the guest scrolls back.

---

## Next

### Now

- [ ] Whenever the Palace Courtyard template changes again, re-record its film and
      stills: `node tools/visual-check/capture.mjs engagement` (works in the cloud, about
      ten minutes) or `python tools/capture.py engagement` locally, then
      `node tools/visual-check/media.mjs`. The film bakes in the countdown seal's
      number on the day it is recorded.
- [ ] Owner review of the new end card on a real phone.

### Step 1: template contract and frozen versions (on the current dev server)

Goal: adding a template touches only its own folder, and a published invitation can
never change under a customer.

- [ ] Move `engagement-palace/` and `wedding-gatefold/` to `templates/<id>/`. Keep
      the public URL `/<id>/` working: `serve.py` maps it to `templates/<id>/`.
      Update the paths in `tools/capture.py`.
- [ ] Add `templates/<id>/template.json` (format in ARCHITECTURE.md §2.2). Move each
      template's entry out of `site/catalog.json` and its form out of `FORMS` in
      `site/studio.js` into it.
- [ ] Add `tools/build-catalog.py`. It generates `site/catalog.json` (brand, plans and
      occasions from `site/site.json`, templates from every `template.json`). Run it
      from `serve.py` on start, or as a step before deploy.
- [ ] Studio: read the form from the template's `fields` instead of `FORMS`. The
      field kinds stay the same: `when`, `theme`, `events`, `toggle`, `textarea`,
      `date`, and plain text.
- [ ] Versions: each `template.json` has a `version`. Publishing stores it in the
      site record. `tools/release-template.py <id>` copies the template to
      `releases/<id>/<version>/`, and `serve_site` serves from that frozen copy.
      Shared code (`shared/`) is copied into each release.
- [ ] Move `shared/invite-source.js` towards `packages/invite-sdk/`: countdown, maps
      and calendar links, and the device tier, so templates stop duplicating them.
- [ ] Check the studio, a draft and a published link still work for both templates,
      and run `tools/visual-check` (`behave`, `fling`, `qr`, `media`).

### Step 2: before launch

- [x] Tested on the owner's own phone (Motorola Edge 40 Neo, Chrome 156) over USB, 5
      Nov 2026: every section fits the 432 px screen and scrolls at 84 fps. Two fixes
      came from it: no empty screen after "How it works" and "Your link", and a faster
      opening (it was waiting on the gold line's animation, and fetching scripts one
      by one). Method in `tools/visual-check/README.md`.
- [x] A phone experience of its own (owner's feedback, 5 Nov 2026): the 3D phone faces
      the reader on phones (a three-quarter turn made its screen a sliver), scenes hold
      for less, and each scene's words arrive as the last one's leave. The page went
      from 19.1 to 12.8 screens on a 432 x 862 phone, and the empty half-screens at
      every hand-over are gone. Desktop is unchanged.
- [x] A faster opening on phones (5 Nov 2026, measured on the same phone): the
      curtain now starts to rise 2.4 s into a first visit on a good connection (3.6 to
      4.7 s when the phone's network is slow) and 2.1 to 3.0 s on a return visit, from
      about 4.6 s and 2.5 s. The house fonts are served from this site
      (`site/fonts.css`), the 3D phone loads its pictures while the fonts arrive and
      fetches the other designs' after the curtain, the name settles in 1.2 s, and the
      curtain moves from its first frame with a soft lower edge, as the headline and
      the phone arrive. `open:*` performance marks time each step.
- [x] The phone square on to phones, and the opening reworked and then restored
      (owner's feedback, 5 Nov 2026).
      - **Square on:** the phone still looked tilted in the hero, the statement and the
        closing. Now every pose on a phone is square on, with no idle sway. Desktop
        keeps its three-quarter angles.
      - **Opening, tried and dropped:** the owner found the opening "glittery". Two
        calmer versions were tried the same day: no curtain with the phone fading in,
        then the phone gliding up without turning.
      - **What the owner chose:** the loading curtain and the original flight, where
        the phone rises turning from its back to its screen. That is the opening now.
        It lands square on, on a phone.
      - **Kept from the rework:** the headline's rise uses Web Animations, which run
        off the main thread. The other designs' pictures go to the GPU only after the
        phone lands.
      - **Measured on the owner's Motorola (return visit):** no frame over 50 ms while
        the words and the phone rise, and the film starts 1.96 s into the flight.

- [x] The engagement invitation plays in steps (owner's brief, 5 Nov 2026). A long
      scroll to scrub through it left guests unsure how far to go.
      - Now one scroll parts the flowers, and it rests at the first door. The next
        plays the rest: the doors open, through them the gate opens, then the card
        and the names. Scrolling up plays the same two steps back (owner's choice).
      - "Scroll to open" shows only while it is at rest, never during an animation. On
        phones it reads "Swipe up to open", and in place of the mouse a hand holds a
        phone while its thumb swipes up the screen (owner's idea).
      - A scroll during a step, or a trackpad's leftover momentum, is ignored.
      - The page no longer scrolls, so a phone's address bar stays put and the
        buttons are always on screen.
      - On the owner's Motorola: 60 fps, no frame over 50 ms, forward and back.
      - The studio's Replay plays the two steps with a pause between. The checks and
        the film capture jump with `window.__seek(p)`.
- [x] The engagement invitation's "Crafted with love by" link works on phones (owner's
      report, 6 Nov 2026).
      - It was a 16 px line, hard to tap; it is now a 36 px tap target with the site's
        name underlined.
      - On the sample invitation its address had been "#", so a tap went nowhere; it
        now opens the site's home page. (Customer links already had the real address.)
- [x] The engagement invitation's door knockers redrawn (owner's report, 6 Nov 2026).
      - The rings hung against the doors' meeting edge, which cut each one into a "C";
        they were flat circles with a dashed highlight.
      - Now each ring hangs whole, clear of the edge, from a gilded rosette plate by a
        staple. It is a shaded torus (light above left, deep below right) with fine
        dark edges, one line of light and a soft shadow on the wood.
      - The bolt above has a line of light and two brackets.
      - The landing's preview film, poster and card still were re-recorded the same day
        (`python tools/capture.py engagement`). They now show the new knockers, the
        thumb hint, the stepped story and the end view's zoom.
      - The film is H.264, BT.709 throughout, limited range, 12.2 s at 30 fps, and its
        first frame matches the poster. The recorders now tag the frames themselves
        (`setparams`): the ffmpeg 7 here had left the primaries and transfer "unknown".
- [x] The end card zooms out a touch, so more of the arch's top shows (owner's request,
      6 Nov 2026).
      - The view's lens widens 5 % through the walk into the courtyard. That is
        `END_ZOOM` in `engagement-palace/js/stage.js`, the owner's pick of five levels
        shown side by side.
      - The arch, its finial, its flowers and the card's layout are unchanged; the
        card's words come out at 95–98 % of their size.
      - Tried before and reverted:
        - lowering the arch with a shorter finial (the owner didn't like it);
        - stepping the camera back, which puts it in the doorway, so the doors frame a
          wide screen.
- [x] The engagement invitation's opening flowers fill a computer's screen as they fill
      a phone's (owner's request, 6 Nov 2026). Spread over a wide screen, the same
      flowers had left the palace wall showing between the door and the edges.
      - A first try filled the gap with a grid of same-sized daisies. The owner said
        it wasn't looking good: it read as wallpaper.
      - Now wide screens get what a phone has: a frame of blooms round the door, the
        size a phone's are beside it, growing larger and nearer the camera towards
        the edges (so they part first), with a few below the door.
      - The mix is roses, cosmos, peonies and daisies with sprigs between them, never
        the same bloom twice running.
      - The owner's screenshot (1907×863) still showed gaps: wall at the sides, floor
        below the door. Now the layout fills every gap itself. It checks the screen on
        a fine grid, nearest the door first, and adds a bloom wherever none covers,
        outside the door's window. Bare wall outside the door is down from 8–13 % to
        about 1.3 % at every desktop size (a phone shows 3 %).
      - Phones are unchanged.
      - Checked from 768×1024 to 2560×1080; the flowers part cleanly with no slow
        frame.
- [x] The engagement invitation has music and sound (owner's brief, 8 Nov 2026: an
      immersive experience, sound as the flowers, doors and gates open, easy for
      guests). The owner chose free stock music, picked by ear, with no studio option.
      - **The music** is "Love BGM" (flute and piano) from Pixabay: free for commercial
        use, no credit needed, not to be sold on its own. Only its first 54 seconds
        (owner's choice, the same day), cut from the original where the music itself
        rests before its next part, and looped. 1.3 MB, streamed.
      - **The story's sounds**, each at its moment, picked by the owner by ear. The soft
        swoosh as the flowers part was liked from the start. A real wooden door "sounded
        like a door opened at midnight"; harps and a shimmer in the music's key weren't
        liked either. So a listening page played 4 to 6 choices for each moment over the
        music (pitched ones tuned into its key, D minor / F major; all at one loudness),
        with "no sound" among them, and the owner chose one family of soft air: the
        flowers' swoosh deeper and slower as the doors open, a light swoosh as the golden
        gates open, and on the card the "magic twinkle" from the gates' choices (a soft
        spell there first went unnoticed). One twinkle, cued with the names, was heard
        only between "Kabir" and the line below (its first 0.4 s were near silent), and
        the owner wanted the card to sound from its first words to its last: now four
        twinkles in a rising cascade, each higher than the last (their ring is above
        5 kHz, where the ear hears sparkle, not notes), from the rings
        and "Together with their families" to "Crafted with love by".
        Scrolling back: the light swoosh as the gates close, the deep one as the doors
        close, the swoosh as the flowers close in; the names fade quietly. The
        `ui-sound-design` skill (installed) set the rules: quiet, smooth, under the
        music. Chosen from Pixabay by their measured sound (no creak or screech), set to
        one loudness, 190 KB in all.
      - The card's rings are the cover's (owner's ask): a diamond on each, a larger and
        a smaller; before, only one ring had a stone.
      - **Behind the closed doors** the music is heard softly, muffled as if inside the
        palace, and opens out as the doors open.
      - **It opens with the music** (owner's request, the same day: "it has to start
        with music"). No browser plays sound before the guest's first tap (Chrome,
        Safari, WhatsApp's browser alike), and on an iPhone a swipe doesn't count. So
        the curtain, once the invitation is ready, becomes a welcome: the rings, the
        couple's names in gold, their own line ("are getting engaged"), an "Open the
        invitation" button, and "Best with sound on". A tap anywhere
        on it (or Enter, Space, arrow down) starts the music and lifts the curtain onto
        the flowers; then swiping works as before. A swipe or scroll on the welcome
        waits for the tap. Long names scale to fit (checked to the 24-letter maximum,
        three-word and Telugu names, down to 320 px).
      - **The cover, redesigned** (owner's feedback, the same day: the rings' loading
        animation looked hurried, the rings needed diamonds, the names should sit side by
        side on a computer, and the welcome felt childish). Now it is the cover of a
        printed palace invitation: ivory with a faint gold jali, a gold double rule round
        the screen with a lozenge at each corner (clear of a phone's notch). The two
        rings draw with the real loading, one then the other (main.js reports each part,
        `window.__load`; never faster than 1.8 s), then a brilliant-cut diamond settles
        on each and glints. The names are written in gold, side by side on a wide
        screen, one above the other on a phone, and the rings glide up to make room;
        "are getting engaged" sits between hairlines tipped with diamonds, then a slim
        gold "Open the invitation" button (the date, shown here at first, now waits for
        the card, where it arrives with the venue and the countdown: owner's call; no
        music note on it, owner's choice: it read as a media player's button) and a
        small, quiet "Best with sound on" (kept: it says there is music, so it never
        surprises a guest, and nudges one whose phone is on silent).
        Reviewed against Vercel's Web Interface Guidelines (skill installed): names are
        never auto-translated, the welcome is a modal dialog, the phone's bar is ivory
        until it opens. The `web-design-guidelines` and `better-typography` skills were
        installed for this.
      - Then, from the owner's eye: the gap drawn where one ring passed over the other
        (to show them linked) read as a cut, so it is gone; and every number is now in
        lining figures (Cormorant's default old-style figures dropped the 3 of 13 below
        the line and shrank the 0 of 2026), on the welcome and the card alike.
      - The checks and film capture (a browser driven by script) open straight onto the
        story; `?gate=1` or `?gate=0` overrides.
      - **The studio's preview shows the welcome too** (owner's report, 10 Nov 2026: the
        preview beside the form skipped the rings and welcome that its own tab showed;
        the same on a phone). Now the preview opens on the welcome and waits for the tap.
        "Replay the opening" reloads it to the rings. Typing the names keeps the welcome
        up (and resizes it); a detail that lives on the card (date, venue, closing)
        lifts it, and "Show the card" lifts it too. The QR/draft preview already did.
      - **The sound button**, top right, reads "Music" until it plays, then shows moving
        bars. It turns music and sounds off, and that is remembered. The music pauses
        while the page is hidden, waits for the button on "data saver", and on an
        iPhone keeps to the silent switch.
      - Research: the browsers' autoplay rules, WCAG 1.4.2 (a way to stop audio), and
        Pixabay's licence. No skill was needed: the one good music skill (ElevenLabs)
        composes new music, which the owner didn't choose.
      - To change the track or a sound, see the list at the top of
        `engagement-palace/js/main.js` and `js/music.js`.
      - **Live** at https://aamantran-studio.vercel.app/engagement-palace/ (all of the
        above, deployed 9 Nov 2026 from `backend`).
      - Not tested on an iPhone (no iPhone here).
      - [ ] Re-record the landing's preview film of this template
        (`python tools/capture.py engagement`): it still shows the card before the
        welcome, the new rings and the lining figures.
- [x] The engagement invitation's detail pass, frame by frame (owner's brief, 8 Nov
      2026: nothing added, every frame refined, and every letter of the card readable,
      on a computer and a phone). Reviewed at full resolution on the owner's Motorola
      (432×862 at 2.5×) and at 360 to 1440 wide.
      - **No petal covers a letter.** The front layer had dropped petals across the
        names, the date, "Jaipur", the seal and the buttons. Now over the words they
        fall behind them, and in front of the card only beside them, over the garland
        and the pillars. `main.js` measures how far the words reach (`keepClear`); the
        petals sway about their own line, never more than `SWAY`, so they stay on their
        side. The card's lines carry a faint halo the colour of the paper, invisible on
        the card, so a dark petal passing behind never dims a letter.
      - **Petals look like petals.** Near the eye one was a flat polygon of one colour.
        Now the outline is finely divided and each petal is shaded: deeper at its
        base, bright across the middle, a velvety edge, faint veins.
      - **Carved stone, not folded card.** The doorway you walk through and the arch
        round the card showed flat facets on their curves: six straight pieces to a
        lobe, each flat-shaded. Now 18 pieces to a lobe, 64 for the outer arch, and
        smooth shading along the curves with the sharp edges kept (`creased()`).
      - **Every line readable on the smallest phone.** On short screens the quieter
        lines came out 8 to 11 px. Each now has a floor: the intro 13.5 px, the
        closing and the city 13 px, the date's capitals and "days to go" 10.5 px. When
        the card runs out of room, the space between lines closes up first (to half,
        `--tight`), and only then do the names shrink. At 375×548 the names are about as
        large as before (32 px); on most phones larger than before.
      - The date row's two boxes are always the same width and wide enough for
        "Wednesday", which ran past its rules.
      - The buttons and "Crafted with love by" now finish arriving: their fade ran past
        the story's end, so they rested at 99 % opacity, half a pixel low. That line is
        now a solid colour (see-through, a petal showed through its letters), and its
        tap area stops at the screen's edge.
      - Checks: `template-petals.mjs` now fails on any petal in front of the words;
        `template-fit.mjs` has a Wednesday case. The visual checks run on Windows with
        just the Playwright library, using Edge (`lib.mjs`).
      - The landing's preview film, poster and card still were re-recorded the same day
        with the new card (H.264, BT.709, limited range, 12.2 s at 30 fps; the first
        frame matches the poster), and the site was deployed.
- [x] The hero's "Personalise a design" and "View the collection" work on phones
      again (owner's report, 5 Nov 2026). The statement scene, pulled up over the
      hero, lay on top of them and took their taps. The overlapping scenes now let
      taps through except on their own links and buttons. All 20 of the landing's
      links and buttons were tap-checked at 412×804, 390×664 and 375×548.
- [x] The closing and footer on phones no longer glitch (owner's report, 5 Nov 2026).
      Recorded on the Motorola with `adb screenrecord`, two causes showed.
      - **Grey wash:** night faded the whole page's colour over 1.2 s, so mid-scroll
        everything on screen, the questions too, went a muddy grey.
      - **Ghost phone:** the 3D phone faded out in the open as the footer rose, and
        hung there half-transparent.
      - **Now on phones:** the closing is its own dark block that scrolls in with a
        clean edge. The bar turns dark as that edge passes under it. The footer is a
        full-window sheet that slides over the phone and covers it, with no fade.
      - **Also fixed:** the closing's button sat below the edge of an iPhone SE's 548
        px window; the closing is now exactly the window's height on phones.
      - Desktop is unchanged.

- [x] **One design in the collection** (16 Nov 2026, owner's decision): Palace Courtyard,
      in Codex's photographic rebuild, is the only design in the catalogue. Royal Courtyard,
      First Light and the wedding design Pearl Gate are out of the studio and the landing
      (their code is kept; putting one back is its entry in `site/catalog.json`). The
      landing's phone builds a wedding screen only when a wedding design has a film.
      Palace Courtyard's landing film and stills were re-recorded.
- [ ] **Palace Courtyard in photographs (Codex's rebuild) and the names' hand**, 15 and 16
      Nov 2026. Uncommitted until the owner says so.
      - The card's arch (`tools/art/palace_card.py`, from the originals in `art/palace/`):
        recut to the stone, one smooth edge, no drawn lines. The golden gates meet the stone
        with no gap, and only the gold swings: the pale face of the arch's inner frame,
        which the gate picture also held, is now part of the still stone.
      - The couple chooses the hand their names are written in, in the studio ("How your
        names are written"), from nine scripts shown in their own names
        (`shared/name-fonts.js`, `nameFont` in their details). Great Vibes is the
        default and comes first (owner's decision); Mubeen and Shahid will pick Italianno. All three engagement designs use it, and a
        guest's phone fetches only the chosen one.
      - Checked: card fit 24 of 24 and the buttons in all three designs, the petals, the
        picker in the studio on a phone and a computer.
      - The curtain's rings draw in one steady stroke (owner's report: they stuck
        half-way). They are drawn off the page's own thread, so the 3D scene's setup
        (which held the page for 1 to 4 s) no longer stops them, at a speed aimed to
        finish as the loading does. All three engagement designs.
- [ ] **Royal Courtyard** (`engagement-royal/`), built 15 Nov 2026: Palace Courtyard's exact
      story in the owner's photographs, after the owner found the drawn one "cartoonish".
      Palace Courtyard is unchanged.
      - Eight pictures the owner made in Gemini, one frame at a time, each checked
        against the one before for continuity (`art/palace/`): flowers, entrance, doors,
        courtyard, golden gates, garden, the card's arch, petals. Owner's rules learned on
        the way: big flowers in masses, never small or scattered; nothing that reads as a
        snake (twisting vines); no extra pillars or ornament; continuity first.
      - `tools/art/royal.py` lines them up and cuts out the moving parts; the doors and
        gates swing in perspective, the flowers part, the camera flies between them.
      - Phone view only, on every screen (owner's decision): on a tablet or computer a
        centred portrait column over a blurred copy of the scene. Wide pictures later.
      - Checked: a guest's walk through it on a phone and a computer (26 checks, sounds
        included), card fit 24 of 24, the buttons, the studio at every size, an older
        phone, reduced motion and no WebGL.
      - **Still to do:** the owner's review on a real phone; its film for the landing
        page; deploy (needs the owner's go-ahead).
- [ ] **First Light** (`engagement-dawn/`), a second engagement design, begun 15 Nov 2026.
      The owner found Palace Courtyard "cartoonish" beside photographic invitations, and
      wants a design for everyone (no faith's symbols) for a cousin's morning engagement
      on 21 Nov 2026. Four photographs the owner made in Gemini (`art/dawn/`, kept out of
      the deploy) are brought to life by one shader (`js/stage.js`): the water moves, the
      dawn spreads from where the sun rises, birds cross, then a flight in through the
      pavilion's arch, where the card is written on the morning sky.
      - Same engine as the palace design: the welcome, two steps, the card, the music.
      - Music and sounds: the owner asked for them to be chosen for them (15 Nov 2026:
        "do it on your own"), so they were chosen by measuring the music, not by ear.
        - The music stays "Love BGM", the owner's own pick: flute and piano, quiet for
          its first nine seconds (the lake before sunrise), fuller from the tenth.
        - It is in D minor over a bass that stays on A, with a lot of E. The swell as the
          sky turns is therefore D and A (the first version, an F major chord, put an F
          a semitone over that E), with a high shimmer of air where the music leaves
          room, above 5 kHz.
        - The chime as the sun shows is one of the card's twinkles. The flight is a rise
          of air into the swoosh the owner liked first, its loudest moment set at the
          middle of the flight. The card keeps its four twinkles.
        - Nothing depends on a note below 300 Hz: most guests hear it on a phone's own
          speaker.
        - **Nobody has listened to them**: they are measured, not heard. If the owner
          dislikes one, change it in `tools/sounds/dawn.py`.
      - In the studio's picker; kept off the landing page (`"landing": false`) until its
        film is recorded.
      - Checked: card fit 24 of 24 (`template-fit.mjs --id engagement-dawn --quick`),
        buttons (`template-actions.mjs --id engagement-dawn`), and a guest's walk through
        it on a phone and a computer (32 checks).
      - Also checked: the studio with it on desktop and phone, `node studio.mjs` at every
        size, a published link (`/i/<name>/`), and the landing's behave, phone-taps and
        QR checks after the `onLanding` filter. It works without WebGL, on an older
        phone and with reduced motion.
      - **Still to do:**
        - the owner's review on a real phone (never tried on one, nor on an iPhone);
        - its film and stills for the landing page, then drop `"landing": false`;
        - wide (16:9) photographs, if the owner wants the desktop view sharper than the
          mirrored edges;
        - deploy (needs the owner's go-ahead).
- [x] The landing's phone no longer leans towards the cursor (owner's report, 11 Nov 2026:
      it shook as the cursor moved across the window; it turned up to about 9 degrees
      across the whole screen). It keeps its slow idle sway and bob. Checked with the
      cursor at opposite corners: no difference beyond the idle sway.
- [x] A preview of the site on Vercel, so the owner can look without running it
      locally: https://aamantran-studio.vercel.app (it was aamantran-five until 6 Nov 2026,
      when the project's address changed; deployed from `landing-redesign`
      with `vercel deploy --prod`; `.vercelignore` keeps out `data/`, the dev server,
      tools and notes).
      - **A real backend there (5 Nov 2026, branch `backend`):** `api/` (Vercel
        functions in Mumbai, `bom1`) on Neon Postgres (`aamantran-db`, added through
        the Vercel marketplace, free plan, US East). Tables in `db/schema.sql`
        (drafts, sites, payments); `npm run migrate` creates them after
        `vercel env pull`.
        - Drafts (the studio's phone QR), the name check and publishing all work on
          the hosted site, with the same contract as `serve.py`.
        - Customer links open at `/i/<name>/` (`api/site.js`, routed by
          `vercel.json`). Guests read only the site's copy in the private Blob store
          `aamantran-drafts` (`sites/<name>.json`, written at publish), never the
          database, so its free-tier sleep never slows them. The template page comes
          with the details inlined (`#invite-data`, read first by
          `shared/invite-source.js`), the WhatsApp title and description, and the
          thank-you note after expiry.
        - Set `SITE_DOMAIN` in Vercel once the domain and its wildcard record exist;
          links then become `name.<domain>`.
        - Checked: a name typed in the studio, published through the dialog and
          opened on a phone, for both templates; an ended plan shows the note.
      - Still to come here: payment (sites go live at once, `payment_status`
        stays `pending`), clearing old drafts, and moving guest links to the edge
        Worker on the real domain.
- [ ] Choose the brand domain (owner: try `aamantran.co.in` if it frees up around
      12 Nov), then replace `lovefinch.in` / `hello@lovefinch.in`
      in the catalogue (owner).
      - Shortlist and prices researched on 1 Nov 2026. `python tools/check-domains.py`
        asks the .in registry which names are free (the cloud session can't reach
        the registry, so run it locally).
      - Prices: ₹99 first-year offers are real (GoDaddy and others), but .in renews
        at about ₹500–1,100 a year everywhere. Spaceship lists about $6 a year for
        both the first year and renewal, with free privacy.
      - Whichever registrar, point the nameservers at Cloudflare (free). Customer
        links need the wildcard `*.domain`.
- [ ] Cloudflare Pages for `apps/web`, and R2 for media and template releases.
- [ ] Neon Postgres: tables in ARCHITECTURE.md §2.6. Move drafts and sites out of
      `data/`.
- [ ] Cloudflare Worker for `*.domain`: read the site JSON from R2/KV, serve the
      frozen release with the details inlined, the WhatsApp tags and the expiry note.
- [x] Razorpay checkout, built (6 Nov 2026) and waiting for the owner's test keys.
      - **How it works:** the studio's "Get your link" asks for an email and shows the
        price on its button ("Pay ₹999 and publish"). `POST /api/orders` checks the
        name, plan and email, takes the price from the catalogue (never from the
        browser), creates the order at Razorpay, and keeps the invitation in the new
        `orders` table. Razorpay's own window takes the payment (UPI, cards, net
        banking), so no card detail touches us. `POST /api/payments/verify` checks
        Razorpay's signature, and only then does the link go live. A webhook
        (`/api/razorpay-webhook`) does the same if the customer closes the page first.
      - **Safe by design:** a forged or other-order signature publishes nothing; a
        double click or the webhook plus the checkout publish once; the link is held
        15 minutes for whoever is paying; if a link was taken while someone paid, the
        order is marked `needs_refund` (and logged) rather than published twice.
      - **Until keys are set the site behaves as before** (free early access, no
        email asked). Once `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET` are set, the free
        path is closed (`/api/invitations` answers 402) and payment is required.
      - **Tested:** 24 checks of the server against the real database with a pretend
        Razorpay (forged signatures, double verify, webhook, name holds, price), and
        the studio dialog with a stand-in payment window.
      - **Tested against Razorpay's test mode on the live site (6 Nov 2026):** a full
        payment through Razorpay's own window with the domestic test card
        5267 3181 8797 5449 (any future expiry and CVV, any OTP). The order was
        created, the signature verified, the link went live and opened for a guest.
        Findings:
        - The studio's panel is a modal dialog, which the browser draws above
          everything, Razorpay's window included: it hid the payment window. The panel
          now closes while Razorpay is open and comes back after.
        - Razorpay's own card 4111 1111 1111 1111 counts as international and is
          refused ("International cards are not supported"), as international payments
          are not enabled. Use the domestic test card above.
        - UPI isn't offered in a desktop or headless browser (cards, net banking and
          wallets are), so test UPI on a real phone.
        - The webhook was not exercised against Razorpay itself (the keys' webhook
          secret is set; the signature check is covered by the 24 checks).
      - **Test data:** each test order leaves a row in `orders` and the paid one a
        `paytest-…` site; clear them when done (they are harmless).
      - **Google sign-in and editing (18 Nov 2026):** before paying, the studio asks the
        customer to sign in with Google; that account's email owns the invitation
        (`sites.email`), so it replaces the typed email. `api/auth.js` (GET who/config,
        POST a Google credential, DELETE sign out) keeps the session in a signed cookie
        (`api/_auth.js`); `api/my/` lists, reads and saves the signed-in owner's
        invitations (same link, design and end date; details only); `/account/` lists them
        and `/studio/?edit=name` changes one. Off until `GOOGLE_CLIENT_ID` and
        `SESSION_SECRET` (24+ random characters) are set in Vercel; until then the typed
        email works as before. `serve.py` mirrors it (`GOOGLE_CLIENT_ID`, or `DEV_LOGIN=1`
        to sign in with any email on this computer). Tested: session signing, forged and
        expired tokens, wrong audience, cross-origin writes (16 checks, Google mocked);
        the studio dialog, account page and edit mode in a browser against `serve.py`.
        **Not yet run against the real database or Google** (no credentials here).
        - **Google setup (owner):** Cloud Console, Credentials, OAuth client ID (Web).
          Authorised JavaScript origins: `https://aamantran-studio.vercel.app` and, once it
          is live, `https://lovefinch.in` and `https://www.lovefinch.in`. Put the client ID
          in Vercel as `GOOGLE_CLIENT_ID`, add `SESSION_SECRET`, redeploy. The privacy page
          is already there for the consent screen.
      - **Still to build:** emailing the link (needs the domain and a mail service);
        renewing or extending an ended invitation.
      - **Setting it up (owner):**
        1. Razorpay dashboard, switch to **Test Mode**; Account & Settings, API Keys,
           Generate Test Key. This gives a Key ID (`rzp_test_…`) and a Key Secret.
        2. In Vercel (project `aamantran`, Settings, Environment Variables) add
           `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET`. Never paste the secret in chat
           or commit it.
        3. Settings, Webhooks, Add: URL `https://aamantran-studio.vercel.app/api/razorpay-webhook`,
           events `payment.captured` and `order.paid`, and a secret of your choosing, which
           goes in Vercel as `RAZORPAY_WEBHOOK_SECRET`.
        4. Redeploy. Pay with Razorpay's test UPI id `success@razorpay` or test card
           `4111 1111 1111 1111` (any future date, any CVV).
        5. To go live: finish Razorpay KYC, generate Live keys, and swap the three values.
- [ ] Customer photos upload to R2, with size and type limits.
- [ ] Legal pages: terms, privacy and refunds.
- [ ] Move Workers to the $5/month plan on launch day (HOSTING-AND-COSTS.md decision 3).

### Step 3: around 20 or more templates

- [ ] GitHub Actions: build only changed templates and run the budget, phone-size
      screenshot, Indic-script and media checks.
- [ ] A small admin page for the catalogue (featured, ready, order).
- [ ] A collection page with filters (occasion, style) and pagination. The landing
      page keeps 3–5 featured designs.
- [ ] Balloon Garden (first birthday) template.

---

## Owner decisions and preferences

These came up in review. Keep them unless the owner says otherwise.

- **Mobile comes first.** Most guests open links on phones, and most customers will
  too. Every change is checked at phone size, then desktop, then a short laptop
  window (1291×588 is the owner's own).
- **Phone checks use real browser heights,** not screen sizes: 390×664 (iPhone 14,
  Safari), 375×548 (iPhone SE, Safari), 360×640 (small Android, Chrome) and 412×780.
  A full-screen 390×844 hides problems people actually see. Desktop must stay exactly
  as it is while phones improve.
- **Aesthetic, minimal and stylish.** Visitors should feel "wow" in the first second,
  without clutter.
- **The phone is black and gold**, Pro-style (camera plateau, three lenses). Its back
  was built to be seen, so keep showing it.
- **No coin-like spinning.** Turns are slow and complete, and always end on a
  screen, never resting on the back.
- **The film starts only after the phone has landed** in the hero, and the landing is
  smooth, with no hitch as the phone comes into view.
- **No camera island on the phone's screen.** The invitation fills the glass.
- **The phone must never cover words**, at any size or scroll direction. Check
  scrolling up as carefully as down.
- **Screens face the reader.** No poses that tilt the screen away.
- **On phones the 3D phone is square on,** parallel to the phone in your hand: no
  turn and no idle sway, since even a slight angle read as tilted. Only the
  collection's turns move it.
- **Keep the opening as it is:** the loading curtain (the name, and the gold line
  that fills as the page loads), then the phone rising from below, turning from its
  back to its screen. Calmer versions were tried and turned down (5 Nov 2026).
- **The closing scene is a place to land.** The footer comes up only on the next
  scroll.
- **The couple picks the names' script themselves,** seeing their own names in each:
  a script that suits one name can make another hard to read (16 Nov 2026).
- **The films' colours are sacred.** Never re-grade them. Convert only the encoding,
  and check with `media.mjs`.
- **Hero balance:** the phone sits centred in the space right of the words, with no
  empty right side.
- **Keep it free while building**, and pay only for what protects customers once live.
- **The lead template must be fabulous and beautiful, with feeling.** The end card is
  the most important frame (peak-end rule), and the names sit at the centre, not the
  top. Research comes first, then a written plan, then building step by step.
- **Guest actions must just work:** Directions opens Google Maps (app on phones), and
  Save the date adds the event to Google Calendar. Test every change on every screen
  size with the longest names before calling it done.
- **Rose petals belong to the card.** None before it, none over the open sky, and none
  left in the air when the guest scrolls back.
- **Minimal, aesthetic, gorgeous: the brand speaks to Gen Z.** One hero per frame,
  clean floors, generous negative space, and a soft tonal palette (ivory, sand,
  blush, sage, champagne gold). No heavy props: rangolis, lamp stands and bowls in
  front of the doors were rejected as "heavy". Add detail to the backdrop, never
  around the focal point.
- **No frame inside a frame.** On the engagement end card, the ivory fills the arch's
  whole opening, and the arch is the border.
- **Work happens in the GitHub repo** (`FirozSkAhmad/aamantran`). The owner runs it
  locally from `D:\Dev\Projects\aamantran` on Windows, using `git pull` then
  `python serve.py 5180`.


### Automatic WhatsApp opening cards (19 November 2026)

- Every published invitation now supplies a 1200 × 630 PNG at `/api/site?name=…&image=1`, generated from its saved names, headline and chosen name font. Existing and new links use the same automatic route within the existing Vercel function limit.
- The image uses the invitation’s ivory opening card, gold double border, diamond rings and heading ornaments, with centered names. The share image leaves out the opening button and sound note.
- All nine name fonts and their OFL licences are bundled so previews render without a live font download. Long names switch to two centered lines. Image caching lasts up to five minutes and ends with the invitation; the metadata image URL changes when the displayed details change.
- Verified all nine fonts, long names, an empty headline, PNG size/dimensions, GET/HEAD, missing/expired links, escaped user text and automatic image versioning.


### Short invitation links (19 November 2026)

- Published invitations now open directly at `/<name>`, including `/mubeen-and-shahid`. Generated live links, checkout results and Open Graph canonical URLs use the shorter address.
- Existing `/i/<name>/` links continue to open the same invitation. The new route keeps static pages and assets in place; application and template names are reserved when choosing a link.
- The development server accepts the same short paths and preserves relative template assets. Routing and URL generation were checked alongside the existing WhatsApp image.


### Exact venue links and mobile calendars (19 November 2026)

- Palace Courtyard preserves Google place-share links (`share.google`) as supplied, alongside Maps short links and full Maps URLs. Mubeen & Shahid’s venue is restored to the owner’s original share link instead of converting its knowledge ID into an unsupported Maps URL.
- Save the date is a real event link: Android requests Google Calendar with a filled-in web editor as fallback; Apple devices open a standard event file; desktop browsers use the Google Calendar editor. Guests confirm the event in their calendar.
- Published invitations expose `/<name>/event.ics` through the existing backend function, including the legacy `/i/<name>/event.ics` route. The file includes the exact venue link, correct UTC start/end, stable event ID, escaped text and UTF-8 line folding. Apple uses an inline HTTPS event file rather than a forced Blob download.
- Button checks cover shared-place URLs, device-specific calendar links, complete event details and native-link gestures; server checks cover event MIME/filename, HEAD and expired/missing invitations.

- Final venue correction: the owner supplied the actual Google Maps app link, https://maps.app.goo.gl/VYapVQyW5VvxGgxCA. Updated Mubeen & Shahid in both database and published Blob; verified the live invitation and calendar contain this link. The Google Search share link is superseded.

### Private owner analytics (19 November 2026)

- `/admin/` is the application owner's dashboard. It supports Google sign-in restricted to the server-configured `OWNER_EMAIL`, with the existing `ADMIN_KEY` as an owner-only fallback. Buyer account cookies never grant access. Owner sessions use a separate signed, Secure, HttpOnly cookie with an eight-hour lifetime; Google JWT signatures, audience, verified email and CSRF nonce are checked server-side.
- Published links automatically submit first-party page views and trusted opening, Directions and calendar taps. Reports include per-link counts, browser-tab sessions, device/browser/system, approximate country/city, IP address and referral or UTM source. WhatsApp identities, exact GPS and confirmed calendar saves cannot be inferred. Preview bots, automated browser checks, DNT/GPC and signed-in owner visits are excluded. No earlier visits can be recovered.
- Reports and CSV exports are server-protected, private and uncached. Event writes are bounded, deduplicated and fail open so analytics cannot block an invitation. The dashboard supports mobile and desktop, per-link/date filters, 50-row pages and CSV exports capped at 5,000 views.
- `db/analytics.sql` adds isolated analytics tables with row-level security and no public grants. Reports cover 30 days; older records are removed on owner dashboard access. Privacy wording discloses the collected fields and retention behaviour.
- Production requires `ANALYTICS_ENABLED=1`, `OWNER_EMAIL`, a random `OWNER_ANALYTICS_SECRET` (32+ characters), and the existing `ADMIN_KEY` for owner-key login. Google sign-in is optional: set `OWNER_GOOGLE_CLIENT_ID` and authorize the dashboard origin in Google Cloud. The owner chose access-key login for now, so the production owner Google client is blank and the key form opens directly. These settings are separate from public customer Google sign-in, which remains disabled. No new Vercel function is added: analytics shares the existing `/api/site` route to stay within the plan's function limit.
- Verified owner/guest/buyer authorization, real RSA Google JWT signatures and rejected claims, CSRF, cookie tampering/expiry, key fallback, login throttling, CSV formula escaping, trusted server IP/geo, production database queries/RLS and duplicate suppression. Isolated browser checks cover mobile/desktop layout, filters/paging, expired sessions, real clicks, per-tab reuse, bots and privacy opt-outs. Invitation animation, artwork and venue/calendar details are unchanged.

### Venue pin before directions (22 November 2026)

- The owner's Maps short link expanded to a complete saved route, including a fixed sender starting coordinate. Directions now opens the exact destination listing without that saved origin. Guests can choose Directions inside Google Maps from their own location.
- Palace Courtyard converts full route URLs into destination place links and opens typed addresses/coordinates as Maps pins first. Standard place links stay intact. Exact destination place IDs or listing IDs take precedence over route camera coordinates.
- `saveSiteFile` resolves supported Google Maps short-link redirects while publishing or updating the guest copy, covering free publishing, paid checkout and account edits. This lookup never runs during guest page loads or animations. It follows only allowlisted HTTPS Maps links, with bounded redirects/timeouts and the original link retained if Google is unavailable. The database retains the buyer's original input; the published guest copy contains the resolved destination.
- Regression checks cover the actual reported short route, exact destination IDs, last destination coordinates, addresses, place-link preservation, origin removal, redirect limits, unsafe URLs and lookup outages. The Mubeen & Shahid guest copy and saved venue are updated to the same exact venue listing. Invitation artwork, animations, analytics and calendar event times are unchanged.
