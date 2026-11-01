# Palace Courtyard (`engagement-palace`): polish plan

The first template Aamantran will sell, so it has to be beautiful and fabulous.
The owner asked (31 Oct 2026) for:
- a far better **end frame**;
- the couple's **names moved from the top of the screen towards the centre**;
- an invitation with real feeling, nothing like a plain card.

Research first, then this plan, then building step by step, checking each step.

---

## 1. What the end frame looks like now

Filmed with `tools/visual-check/template.mjs` (phone 390×844 and desktop 1440×900).

- **Crammed at the top.** Rings, names, "ARE GETTING ENGAGED", ornament, countdown,
  date and venue all sit in the top ~45% of the screen. The names are near the very
  top, and the bottom half is empty pool.
- **Wrong hierarchy.** The countdown number (16u) is about as big as the names
  (9.4u). The eye goes to "42", not to the couple.
- **No keepsake.** The words float in the sky. Nothing says "card", so there is no
  monogram, frame, families or blessing, and nothing a guest would keep.
- **Edges.** At the end the open golden gates show as half-cut lattice strips at
  both edges on phones, and as thin gold bars on desktop.
- **Small things.** "Crafted with love by…" is unreadable over the floor tiles. The
  date line is a meta string joined with dots.

The journey before the end (flowers part, doors open, walk into the courtyard, gates
open, petals fall) is strong and stays as it is.

## 2. What the research says

**Peak-end rule** (Kahneman et al., 1993). People judge an experience mostly by its
most intense moment and by how it ends, not by its average or its length. The end
frame is the moment guests remember and screenshot, so it deserves the most care.
The reveal of the names should be the emotional peak.

**Emotional design** (Don Norman, 2004). Design works on three levels at once:
- *visceral*: the instant "wow" of how it looks;
- *behavioural*: it's easy to read and use (directions, save the date);
- *reflective*: what it means to the guest. Being invited to someone's new
  beginning, by both families, with their blessings.

The current end frame is weakest on the reflective level.

**Luxury invitations in 2026 are restrained.**
- One focal gold element (foil names or a single monogram) reads as more luxurious
  than heavy ornament.
- Text is centred, with generous margins and a clear type scale.
- Vellum (translucent paper) overlays and blind-embossed borders add refinement
  without noise.
- Gold pairs with ivory, and with emerald for a formal feel. Emerald, gold and
  ivory is also the classic Indian royal palette, which the template already uses.

**Indian engagement cards follow a familiar order:**
1. a blessing or invocation;
2. the hosts (both families, given equal weight);
3. the couple's names;
4. the ceremony with date, time and venue;
5. a closing request for the guests' presence and blessings.

Guests first look for *who, when and where*. If they have to work to find these,
excitement turns into frustration.

**Script for names.** Copperplate scripts read as formal and engraved. Pinyon
Script is the closest to traditional roundhand, and Great Vibes is the more
legible. Both are on Google Fonts under the SIL Open Font License, which allows
commercial use. Scripts work for names at large sizes only, never for details.

**Digital invitations.**
- Single column on phones, and body text no smaller than about 16 px.
- Must work silently and on mobile data.
- Actions must be obvious and phone-friendly: directions, and add to calendar.

**Design skill.** Anthropic's `frontend-design` skill is installed in
`.claude/skills/frontend-design/`. Its rules:
- spend boldness in one place;
- plan colours, type and layout before building;
- avoid template defaults (all-caps eyebrows everywhere, meta strings joined with
  middle dots);
- one orchestrated reveal rather than scattered effects;
- critique your own screenshots.

## 3. The design

### Concept: the card in the arch

The guest has walked through the palace doors and into the courtyard, and the
golden gates have opened. Inside the flower-garlanded arch, a **vellum card**
appears. It is translucent ivory paper with an arched top echoing the jharokha, a
fine gold double border, and the courtyard still softly visible through it. On it,
the couple's **names are written in gold** at the centre of the screen. That
writing is the peak. Below sit the details, quiet and orderly. A **gold seal** at
the foot of the card holds the countdown.

### Colours

| Name | Hex | Use |
|---|---|---|
| Emerald ink | `#123f3a` | details text, the names' engraved edge |
| Soft emerald | `#3d6e69` | secondary lines (intro, closing) |
| Antique gold | `#b0812a` | rules, borders, ampersand, seal |
| Foil light | `#f2d68c` | highlight in the gold foil gradient and sheen |
| Deep gold | `#7d5a17` | shadow side of the foil |
| Vellum | `rgba(255, 250, 240, .8)` over a 6 px blur | the card |

### Type

- **Names:** Great Vibes (originally Pinyon Script, changed after owner review), the one bold element, in a gold-foil gradient with a
  fine emerald engraved edge, so it stays legible on ivory. Stacked on three lines:
  name, ampersand, name.
- **Everything else:** Cormorant Garamond (already loaded).
  - Italic for the human lines (intro, headline, closing, "days to go").
  - Small, letterspaced capitals only for the date and time line. That's stationery
    convention, not a label style.
- **Scale:** names 15u, intro and headline 3.6u, date figures 6u, details 3.4u,
  closing 3u. Here u is the arch unit already computed in `main.js`.

### Layout (phone)

```
 ┌───────── flower garland arch ─────────┐
 │   ╭────────── vellum card ─────────╮   │
 │  ╱             ⚭  (rings)            ╲  │
 │ │      Together with their families  │  │   intro, italic
 │ │                                    │  │
 │ │            𝒾𝓈𝒽𝒾𝓉𝒶                  │  │   names, gold script,
 │ │               &                    │  │   the centre of the screen
 │ │            𝒦𝒶𝒷𝒾𝓇                   │  │
 │ │                                    │  │
 │ │        are getting engaged         │  │   headline, italic
 │ │         ───── ◆ ─────              │  │
 │ │   SUNDAY  │  13 DEC 2026  │ 7 PM   │  │   date trio with gold rules
 │ │      Rambagh Palace, Jaipur        │  │   venue
 │ │  We would be honoured by your      │  │   closing, italic, small
 │ │      presence and blessings        │  │
 │ ╰────────────────(42)────────────────╯  │   gold seal: days to go
 │    [ Directions ]   [ Save the date ]    │
 │        crafted with love by …           │   readable over the floor
```

- The card fills the arch opening from just under the crown to just above the
  buttons. Its content is centred vertically, so the names sit at about 45% of the
  screen height.
- Desktop: the same card, centred in the arch, sized by the same unit. The card
  never stretches wider than a comfortable reading measure.
- Everything is centred: invitations are symmetrical, like the arch around them.

### Motion: one orchestrated reveal (scroll-scrubbed, positions on the 0–100 timeline)

| When | What |
|---|---|
| 62–84 | The gates open. They now swing fully out of frame instead of stopping as half-cut strips. |
| 80–84 | The vellum card unveils: fade, slight rise, scale 0.97 → 1, blur in. Its gold border draws itself. |
| 83 | The rings appear. |
| 84 | The intro line fades in. |
| **85–91** | **The names are written in gold, left to right (a mask wipe like ink), then the ampersand: the peak.** |
| 90–94 | Headline, ornament, date trio, venue and closing settle in, quietly and close together. |
| 93–96 | The seal presses in, and the days count up. |
| 96–98 | The buttons and the brand line appear. |
| at rest | Every ~7 s, a slow sheen of light crosses the gold names. The petals keep falling. |

With reduced motion: no write-on (a simple fade) and no sheen.

### Content (optional fields, with defaults)

- `intro`, default "Together with their families": the hosts line.
- `headline`, existing, default "are getting engaged".
- `closing`, default "We would be honoured by your presence and blessings": the
  request for blessings.

All three are editable in the studio. An empty value hides the line.

### Review against defaults (as the skill asks)

- The current headline is tracked-out capitals ("ARE GETTING ENGAGED"), a template
  tell. It becomes italic and lower case, so it reads as a sentence spoken to the
  guest.
- The date line "Sunday • 7:00 pm" is a dot-joined meta string. It becomes a
  stationery date trio with vertical gold rules, a classic invitation device.
- The countdown was a big-number-plus-label, the generic stat treatment. It becomes
  a seal, so it belongs to the card's world.
- Boldness is spent once, on the gold script names. Everything else is quiet.

## 4. Steps (each one checked before the next)

1. **Layout and hierarchy.** Build the card, centred composition, stacked script
   names, date trio, venue, closing, seal, buttons and readable brand line, as a
   static end frame.
   *Check:* end frames at phone, desktop and short laptop sizes; long names
   ("Venkata Lakshmi" and "Siddharth Ramakrishnan"); Hindi names; empty optional
   fields.
2. **The gates.** They swing fully out of frame at the end. *Check:* the frames
   from 70% to 100%.
3. **The reveal.** Unveil the card, write the names, press the seal, add the resting
   sheen. *Check:* frames every 2% through 78–100%; reduced motion.
4. **Content fields.** Add `intro` and `closing` to `invite.json`, the template and
   the studio form (`site/studio.js` FORMS). *Check:* the studio preview updates as
   you type, and empty fields hide.
5. **Landing preview.** Re-record the film and stills with `tools/capture.py` so the
   landing phone shows the new ending, then run `media.mjs` and `film.mjs`.
6. **Wrap up.** Update `docs/ROADMAP.md`, then commit and push.

## Revision after owner review (31 Oct 2026)

The owner didn't like the separate vellum card. A card with its own arched border,
inside the garlanded arch, read as a frame inside a frame, and its proportions never
matched the arch. Decision: **the ivory fills the arch's whole opening.** It is drawn
in the 3D scene (`ivory` in `stage.js`), cut to the exact shape of the arch's cusped
opening (`geo.opening`) and set just behind the carved frame. The arch itself is the
card's border, with its carved inner edges giving real depth, and there is no second
border.
- The words sit on the ivory between the pillars (`openingBox()` in `stage.js`,
  `placeCard()` in `main.js`).
- The seal now sits in the flow of the text, above the buttons.
- The paper is solid at rest, because any translucency showed ghosts of the arcade.

## Second review (31 Oct 2026)

Owner feedback on the filled arch: better. Requests and what was done:
- **"Make the background a little transparent."** The ivory now carries its own
  translucency: about 96% solid behind the words, easing to about 70% at the carved
  edges, so the courtyard glows through at the sides without ghosting the text.
- **"More rose petals, like a shower."** The pool went from 70 to 160 (80 on older
  phones). Nearly all fall in the finale, refilling faster, mostly small with a few
  large.
- **"The names are mixing."** Pinyon Script's hairline joins ran the letters together.
  Seven faces were compared side by side, and **Great Vibes** was chosen: heavier
  strokes, distinct letters, elegant swash capitals. The research also names it the
  most legible formal script.
- **Directions.** The studio has a "Google Maps link or address" field. The button
  opens that link if it's a real Google Maps link (maps.app.goo.gl, goo.gl/maps,
  maps.google.*, google.*/maps). Otherwise it opens Google Maps directions to the
  typed address, coordinates or venue. Phones open the Maps app; computers a new tab.
  Anything else (other sites, look-alike hosts, `javascript:`) is never followed.
- **Save the date.** Android phones and computers open Google Calendar with the
  event filled in: title, exact start and end (UTC), venue, and a link back to the
  invitation. iPhones get a small choice of Apple Calendar (a valid .ics, which
  opens the iPhone's own "Add event" screen) or Google Calendar.
- **Tests.**
  - `template-fit.mjs`: 53 of 53 cards fit across 11 screen sizes and 8 kinds of
    names.
  - `template-actions.mjs`: 20 of 20 button checks pass.
  - The studio's map field reaches the preview's Directions link.
  - The smallest phones (≤ 370 px) get slimmer buttons, so both fit side by side.

## Third review (31 Oct 2026)

- **"Rose petals should be in front."** The words are an HTML layer above the 3D scene,
  so every petal fell behind them. A second, see-through WebGL canvas (`#fx`, above
  the words, `pointer-events: none`) now draws only the nearest petals (20, falling
  0.6–1.6 units from the camera), with the same camera and light. Far petals pass
  behind the card and near ones across it, which gives real depth. Older phones
  (low tier) and reduced motion skip this layer.
- **"The & collides with the K of Kabir."** Great Vibes' capital swashes rise into the
  line above. The ampersand now has its own breathing room between the names, set
  between two fine gold rules. `template-fit.mjs` measures the clear space between
  the gold ink of each name and the ampersand. Each is photographed alone on a plain
  background, because colour-based detection mistook the carved wood and the
  translucent ivory for gold. It also covers the deepest descenders and tallest
  swashes ("Pooja & Kabir", "Jahnavi & Lakshmi").
- **"42 days to go looks like a gold coin."** It is now a deep-red **wax seal** with an
  irregular pressed edge, an embossed inner ring and gold lettering. That's a
  classic mark of luxury stationery, and its red picks up the roses and petals.
- The card's bottom is now measured from the buttons' actual position (a 14 px gap),
  not a share of the screen. The extra room for the ampersand had brought the words
  within 3 px of the buttons on a 1291×588 laptop.
- **Tests:** every fit check passes at 320×568 to 1920×1080, with names clear of the
  ampersand in all cases. The button checks pass with the petal layer above the
  buttons.

## Fourth review (1 Nov 2026)

- **"Rose petals must never go behind the frame. Remove those."** Every petal in the
  scene is now born between the guest and the arch's front face, however close the
  arch has come, and is let go if it ends up past it. None ever falls into the
  courtyard behind the pillars. In the finale, the scene's petals shrink away as the
  card appears, and the whole shower (44 petals) falls on the front layer, in front
  of the frame and the words alike. Older phones (no front layer) get the same
  44-petal shower in the scene, kept in front of the arch and drawn at the front
  layer's size. `template-petals.mjs` counts the petals behind the arch at nine
  points of the story, six times each, on a phone, a computer and an older phone.
  The count is always 0.
- The studio side of this review (the phone cut off in a short window, the plain
  dropdown) is in `docs/ROADMAP.md`.

## Detailing pass (1 Nov 2026): plan

The owner: "our business depends entirely on quality and detailing. Polish every frame
that is missing detail." Filming the story frame by frame (phone 390×844, desktop
1440×900) showed where detail is missing:

| Frames | What guests see | What's missing |
|---|---|---|
| 46–77% (through the doors, the gates, the gates opening) | the courtyard: sky, the far side of the pool, the floor | The far side is a thin strip of plain arches at the horizon. Above it is empty sky, and on desktop that's half the screen. The pool is a flat teal band with nothing on it. The floor is bare in front of the gate. |
| 82–100% on desktop (the end card) | the courtyard around the arch | The same thin strip and empty sky, all around the card. |
| 45–55% (passing through the doorway) | the doorway's edges | The wall is paper-thin: no depth where the doorway cuts through it. |
| 9–36% (the doors) | the floor in front of the doors | Plain tiles, with nothing to welcome the guest at the threshold. |

Research (Rajput palace courtyards such as City Palace Udaipur, Sahelion ki Bari and
Padmini's palace; Rajput and Mughal miniature gardens; Indian wedding stationery
motifs) points to a few things that read as "palace celebration" straight away:

- a skyline of domed chhatris and a central pavilion;
- jharokha balconies and chhajja eaves;
- a lotus pool with a line of fountains;
- brass diyas and lamp stands;
- marigold and mango-leaf garlands;
- a rangoli at the entrance (a custom on auspicious days);
- white doves or pigeons in the sky.

Engagements are mostly held in the evening (the sample is at 7 pm), so warm,
golden-hour light and lamplight suit the mood.

**Plan (each step checked on phone and desktop before the next):**

1. **A palace across the pool.** Replace the strip with a two-storey palace wing:
   - a lamplit arcade at water level;
   - jharokhas with curved roofs and jali screens above;
   - chhajja eaves on brackets and a crenellated parapet;
   - chhatris along the roof, and a grand domed pavilion at the centre, with gold
     finials;
   - marigold swags along the balconies.

   It's tall enough that its domes rise into the sky around the arch, and it's
   reflected in the pool.
2. **The sky and the pool come alive.**
   - The sky moves to golden hour: the blue stays overhead, with warm light low down
     and a soft sun behind the central dome.
   - A few white doves fly slowly across.
   - Floating diyas, with flames that flicker, sit among pink and white lotuses and
     lily pads.
   - A line of fountain jets runs down the centre of the pool, seen through the
     lattice gates and as they open.
3. **The courtyard floor and the walls.**
   - A flower rangoli lies in front of the gates, and another at the outer door's
     threshold.
   - Tall brass lamp stands, with flickering flames, flank the arch.
   - The doorway gets real wall thickness.
4. **Checks.**
   - Film every frame at phone and desktop sizes.
   - Measure frame time: the extra detail must not slow phones, so older phones get
     fewer particles.
   - Run the fit, button and petal checks again.

Everything is drawn in code, as before (SVG rasterised once into textures, plus a few
instanced sprites and one particle system). Nothing is downloaded.

## Detailing pass (1 Nov 2026): what was built

- **The palace across the pool** (`palaceSVG` in `art.js`, which replaces the old
  strip of arches). It has:
  - stepped ghats and a lamplit arcade, with a brass lantern in every arch;
  - a band of rosettes;
  - chhajja eaves on brackets;
  - jali screens and a jharokha every third bay, each with a curved bangaldar roof;
  - marigold swags between the jharokhas;
  - a crenellated parapet with chhatris;
  - a central pavilion: three lit arches, a marigold toran, a pierced parapet, and
    a drum and great dome with lotus petals and a gold finial;
  - a light haze for distance.

  It's reflected in the pool. The ivory behind the words is now nearly opaque
  (0.995 at the heart, 0.74 at the edges), so the palace never shows through the
  names.
- **Golden-hour sky:** the blue stays overhead and warms to apricot at the horizon.
  A soft sun glows behind the dome, cloud banks are lit warm from below, and high
  streaks of cloud sit near the top.
- **The pool:**
  - floating clay diyas on rings of rose petals, lining a channel of six fountains;
  - pink and white lotuses, buds and lily pads towards the edges;
  - every flame has its own flickering glow;
  - the fountains are particles worked out on the GPU, with no per-frame CPU work;
  - the water is deeper near the rim and lighter towards the palace.

  The water no longer writes depth, so whatever floats on it shows whole. The ivory
  draws after the pool, so nothing on the water ever shows on the card.
- **Five white doves** cross the sky, beating their wings and gliding (three draw
  calls for the whole flock).
- **Brass samai lamps** stand either side of the arch, with five flickering flames
  each and marigolds wound round the stem. On wide screens they stand just outside
  the final view, so they frame the walk up to the arch but never poke into the end
  card.
- **Two flower rangolis**, one before the gates and one at the palace door, each
  ringed with twelve diyas. Brass urlis of floating flowers and diyas flank the door.
- **The palace door is recessed:** the doorway is a short stone passage (0.3 deep),
  with the doors at its far end and the sunlight behind them.
- **Cost** (`template-cost.mjs`, phone size, compared with the version before):
  - draw calls per frame went from 19–20 to 30–32;
  - texture memory went from 65 to 82 MB at 1× pixel ratio;
  - the new art rasterises in about 90 ms (palace), 29 ms (pond sheet) and 18 ms
    (rangoli) on the test machine.

  Older phones get a smaller pond sheet and rangoli, a palace texture without
  oversampling, and fewer fountain drops. With reduced motion there are no
  fountains, doves or flicker.
- **Checks:** every frame was filmed at phone and desktop sizes (and as an older phone
  with reduced motion). The card-fit, button and petal checks pass.

## Owner review of the detailing (1 Nov 2026): lighter, minimal, aesthetic

> "The design in front of the doors became heavy, and at the second door the lamps on
> both sides and the design in front are heavy too. Don't keep heavy things: minimal,
> aesthetic, beautiful and gorgeous. That's how we're targeting Gen Z."

**Research.**
- 2026 stationery and wedding-design writing is led by "quiet luxury" and editorial
  minimalism: restraint, a soft neutral palette (ivory, stone, sand, sage, muted
  blush), and negative space used as an active element, so a single motif stands
  out.
- Writing on modern Indian weddings describes Mughal symmetry reinterpreted with
  contemporary restraint: parchment, sand, muted blush and oxidised gold, held
  within negative space.
- Gen Z couples lean to soft pastels and clean, airy looks.
- Studies of visual complexity find an inverted-U for preference in general. For
  architectural façades, simpler ones were preferred.

**Principles for this template from now on:**
1. One hero per frame: the carved door, then the golden gate, then the palace across
   the pool, then the card. Everything else is quiet backdrop.
2. Floors stay clean. Negative space is part of the design.
3. Colour stays soft and tonal: ivory, sand, blush, sage and champagne gold. The
   saturated colour belongs only to the arch's garland and the petals.
4. Symmetry with restraint: a few things, placed with care, rather than many.

**Changes:**
- Removed the rangoli at the palace door and its ring of diyas, the brass urlis, and
  the rangoli, diyas and samai lamps at the gates.
- The pool now has a single line of diyas either side of the fountains (6 a side,
  1.6 apart), with soft halos. Seven small clusters of lotus and lily pad sit on each
  side, mirrored (the sides answer each other without being identical), with open
  water between them. This replaces 52 diyas and 70 scattered lotuses and pads.
- Lotuses are blush, lily pads sage, and the diyas float on a few blush petals.
- The garlands on the far palace are soft apricot, champagne and dusty rose, with
  sage leaves.
- Three doves instead of five.
- Kept: the palace across the pool, the golden-hour sky, the fountains, and the
  recessed palace door. These give depth and atmosphere without crowding the hero
  of each frame.
- Cost is now 27–28 draw calls per frame and 77 MB of textures (it was 31 and
  82 MB). The petal check still finds no petal behind the arch.

## Owner review (1 Nov 2026): no fountains, a steady doorway, petals only on the card

- **"Remove the fountain in the lake."** Done. The pool keeps its single line of
  diyas and the lotus clusters.
- **"The bottom line of the first door flickers when I scroll."** The doorway's stone
  passage had a sill exactly at floor level, so the sill and the floor shared one
  plane and fought over which to draw (z-fighting). The doorway's opening now
  reaches 3 cm below the floor, so the floor alone is drawn there.
- **"Rose petals should be shown on the card itself, not when I scroll out."**
  Petals now belong to the card:
  - none fall on the way in (the few drifting petals are gone);
  - the shower starts as the card appears;
  - if the guest scrolls back out, the petals in the air shrink away with the card.

  They fall over the card and its garland, not across the open sky beside the arch:
  the spread is the card's edge plus half the carved band, as a share of the
  screen. Each petal's sideways sway is now the same on screen at every depth, so
  petals near the eye don't wander off the arch.
- `template-petals.mjs` now also checks that no petal is in sight before the card,
  that none is left after scrolling back out, and that none falls out over the sky.

## Progress (31 Oct 2026)

- [x] **Step 1, layout and hierarchy** (later revised, see above). The vellum card has an arched top and a gold
  double border. The names are stacked in gold Pinyon Script at the centre. Below
  them: italic intro and headline, the stationery date trio, venue and city, and the
  closing line. The countdown is a gold seal. The brand line is readable.
  - Long names wrap onto two balanced lines, and both names share one size.
  - Names in Indian scripts use the Tiro faces (downloaded only when used).
  - Empty lines hide.
- [x] **Step 2, the gates.** They open to exactly edge-on for each screen shape
  (`jali.open` in `stage.js`), so they show only as hairlines.
- [x] **Step 3, the reveal.** The vellum unveils, the names are written in gold left
  to right with a soft ink edge (`--write` mask), the ampersand joins them, the
  details settle, the seal presses in and counts up, and a sheen crosses the names
  every 7 s at rest.
- [x] **Step 4, content fields.** `intro` and `closing` are in `invite.json` and the
  studio form, with live preview, and empty values hide.
- [ ] **Step 5, landing preview: still to do.** The landing's film and card still show
  the old ending. A software renderer (cloud sandbox) is too slow and freezes on
  full-size frames, so record on a machine with a GPU:
  `python tools/capture.py engagement` (Windows with Edge; `pip install playwright
  imageio-ffmpeg pillow`). Then run `node tools/visual-check/media.mjs`.
  `tools/capture.py` already encodes BT.709 and steps CSS animations on its virtual
  clock. `tools/visual-check/capture.mjs` is the same recording for Node.
- [ ] **Owner review** on a real phone.

## Sources

- [Peak-end rule (Laws of UX)](https://lawsofux.com/peak-end-rule/), with Kahneman, Fredrickson, Schreiber & Redelmeier (1993), *When More Pain Is Preferred to Less*
- [How the peak-end rule affects user experience (UX Planet)](https://uxplanet.org/alls-well-that-ends-well-how-the-peak-end-rule-affects-user-experience-f2170f98dc63)
- [Emotional design (Wikipedia)](https://Www.Wikipedia.org/wiki/Emotional_design)
- [Don Norman: three ways good design makes you happy (TED)](https://rosetta.to/u/ted/the-three-ways-that-good-design-makes-you-happy-don-norman?t=433)
- [Luxury wedding invitations: the 2026/2027 guide (Happy Invitation)](https://www.happyinvitation.com/luxury-wedding-invitations-the-2026-2027-elegant-high-end-guide/)
- [2026 wedding invitation trends (Paperlust)](https://paperlust.co/blog/2026-wedding-invitation-trends/)
- [Elegant wedding invitation designs (InviteDrop)](https://www.invitedrop.com/blog/elegant-wedding-invitation-designs)
- [Engagement invitation wording for a ring ceremony (ShareInvite)](https://www.shareinvite.in/blog/engagement-invitation-wording-for-ring-ceremony)
- [Best engagement invitation ideas (ShareInvite)](https://www.shareinvite.in/blog/best-engagement-invitation-ideas)
- [Indian wedding invitation wording (MakeYourInvitation)](https://makeyourinvitation.com/wedding-invitation-wording)
- [Trending wedding invitation designs India 2026 (Digital Invites)](https://www.digitalinvites.co.in/blog/trending-wedding-invitation-designs-india-2026)
- [What details guests actually notice (Proof & Parchment)](https://pandpcalligraphy.com/what-details-guests-actually-notice-on-wedding-invitations/)
- [Your invitation is the first guest experience (Elegant Wedding)](https://elegant-wedding.com/invitation-first-guest-experience/)
- [Digital invitation design tips 2026 (InviteDrop)](https://www.invitedrop.com/blog/digital-invitation-design-tips)
- [How to do a digital wedding RSVP that works](https://jamesdunnington.com/digital-wedding-rsvp/)
- [Wedding font pairings (Figma)](https://www.figma.com/resource-library/wedding-font-pairings/)
- [Anthropic frontend-design skill](https://github.com/anthropics/skills/tree/main/skills/frontend-design)
