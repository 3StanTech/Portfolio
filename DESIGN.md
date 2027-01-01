---
name: Tristan Portfolio
description: A dark glass-and-starlight portfolio for a Philippines full-stack developer. Black page, clear lens glass, Geist type with at most one amber DM Serif italic accent word per heading, a live galaxy with a black hole. Dark only.
colors:
  page: "#000000"
  ink: "#F5F5F7"
  ink-soft: "rgb(245 245 247 / .66)"
  ink-dim: "rgb(245 245 247 / .58)"
  hair: "rgb(245 245 247 / .13)"
  hair-strong: "rgb(245 245 247 / .28)"
  glass-tint: "#222A39"
  stage: "#0B0C10"
  sheet: "rgb(18 22 32 / .94)"
  steel-light: "#9DBBE6"
  amber: "#D9822B"
  amber-soft: "#E9A25C"
  amber-light: "#FFC98F"
  rail-a: "#5B86C4"
  rail-b: "#9DBBE6"
typography:
  display:
    fontFamily: "Geist Variable, Geist Fallback, system-ui, sans-serif"
    fontSize: "clamp(50px, 1.5rem + 5.6vw, 106px)"
    fontWeight: 700
    lineHeight: 0.98
    letterSpacing: "-0.055em"
  headline:
    fontFamily: "Geist Variable, Geist Fallback, system-ui, sans-serif"
    fontSize: "clamp(40px, 1.5rem + 3.6vw, 82px)"
    fontWeight: 700
    lineHeight: 1
    letterSpacing: "-0.052em"
  section:
    fontFamily: "Geist Variable, Geist Fallback, system-ui, sans-serif"
    fontSize: "clamp(28px, 1rem + 1.4vw, 40px)"
    fontWeight: 700
    lineHeight: 1.06
    letterSpacing: "-0.04em"
  lead:
    fontFamily: "Geist Variable, Geist Fallback, system-ui, sans-serif"
    fontSize: "21px"
    fontWeight: 400
    textColor: "{colors.ink-soft}"
  body:
    fontFamily: "Geist Variable, Geist Fallback, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.65
  label:
    fontFamily: "Geist Mono, ui-monospace, monospace"
    fontSize: "12.5px"
    fontWeight: 500
    letterSpacing: "0.07em"
    textTransform: "uppercase"
  accent:
    fontFamily: "DM Serif Display, DM Serif Fallback, Georgia, serif"
    fontStyle: "italic"
    fontWeight: 400
    textColor: "{colors.amber}"
rounded:
  pill: "999px"
  panel: "26px to 34px (18px on Hiring, Glasswork --radius is unitless)"
  image: "20px to 26px, superellipse(1.5)"
  menu-item: "16px"
spacing:
  gutter: "24px (16px at 860px and below)"
  maxw: "1200px"
  section: "64px (48px at 860px and below)"
  page-top: "clamp(120px, 16vh, 156px)"
components:
  button-glass:
    class: ".btn.glass[data-kind=dark][data-tier=clear][data-pill]"
    textColor: "{colors.ink}"
    hoverTextColor: "{colors.amber-soft}"
    rounded: "{rounded.pill}"
    minHeight: "48px"
    padding: "0 22px"
  island:
    class: ".isl.glass[data-glass=smoke] (SiteHeader.astro)"
    rounded: "{rounded.pill}"
    glass: "clear over the sky, smoked over content"
  contact-menu:
    class: ".pop.glass[data-glass=smoke][data-tier=regular]"
    rounded: "24px"
    glass: "clear over the sky, smoked over content"
    hoverTextColor: "{colors.amber-light}"
  kicker:
    class: ".mono.kicker"
    typography: "{typography.label}"
    marker: "7px amber diamond"
  glass-panel:
    class: ".glass[data-kind=dark][data-tier=regular|thick]"
    backgroundColor: "transparent (lens glass; {colors.glass-tint} only as the adaptive tint over content)"
    rounded: "{rounded.panel}"
  rows:
    class: ".rows"
    border: "1px {colors.hair} between rows"
  chip:
    class: ".pill"
    typography: "Geist Mono 500 12.5px"
    textColor: "{colors.ink-soft}"
    border: "inset 1px {colors.hair}"
    rounded: "{rounded.pill}"
  link-go:
    class: ".link-go"
    textColor: "{colors.steel-light}"
    hoverTextColor: "{colors.amber-light}"
  page-head:
    class: ".p-head > .container.inner (kicker, .h1, optional .lead)"
    align: "center"
    padding: "clamp(120px, 16vh, 156px) 0 56px"
    titleSize: "clamp(48px, 1.5rem + 5vw, 100px)"
  tile:
    class: ".tile.glass[data-tier=regular] (Home rail)"
    rounded: "30 (image 20px, superellipse)"
    width: "up to 344px; narrows with viewport to preserve the neighbours' slivers"
    padding: "10px"
    hover: "lift 6px, glare"
    caption: "title and client type only (no number)"
    edge: "dims to 0.22 and settles back to 0.9 scale while crossing either edge of the row"
  bento:
    class: ".bento (grid holding .prail)"
    columns: "3 (1 at 960px and below)"
    gap: "18px"
  process-rail:
    class: ".bento .prail.glass.rv"
    rounded: "34"
    padding: "30px 44px 26px folded, 40px 44px 44px open (24px / 28px at 760px and below)"
    fold: "descriptors fold until hover, keyboard focus or the touch \"+\" button; readable by screen readers while folded"
    line: "{colors.rail-a} to {colors.rail-b}, glow --rail-glow"
    stepName: "Geist 700 44px (34px at 760px and below), {colors.amber}"
    node: "14px diamond on {colors.stage}"
  inspector:
    class: ".ins (ProjectInspector.astro)"
    columns: "300px index + stage (1 column at 960px and below)"
    index-marker: "hollow 10px amber-outline diamond per build; the moving amber diamond fills the one on show"
    stage: "{colors.stage}, radius 34px, superellipse"
    sheet: ".ins-body.glass, radius 26, adaptive tint"
  closer:
    class: ".closer (Closer.astro)"
    padding: "200px 0 140px"
    kicker: "Geist 600 17px, {colors.amber}"
    titleSize: "clamp(44px, 1.5rem + 4.8vw, 104px)"
  footer:
    class: ".foot"
    heading: "Geist 650 19px, {colors.ink}"
    links: "glass pills 40px (Résumé) + 40px round icons (GitHub, Facebook)"
---

# Design System: Tristan Portfolio

## 1. Overview

**Creative North Star: "Glass and starlight"**

The site is a dark product page for one developer: a pitch-black sky with a live galaxy,
clear lens-glass controls and panels that catch the light at their rims, large tight Geist
headlines, and at most one warm amber word in a heading, set in DM Serif Display italic. It should
feel like an Apple product page and still read instantly for a café owner on a phone.

The register is **brand**: the portfolio is the strongest sample of the work it sells, so
craft, speed and accessibility are the pitch. The system is internally called **G4** (the
approved mock round). It is **dark only**: there is no light theme, no theme toggle and no
`prefers-color-scheme` path.

**Key characteristics:**
- Black page (`--page`) with a fixed galaxy canvas behind everything (`<canvas class="sky">`
  in `Base.astro`, drawn by `src/scripts/galaxy.js`; `src/scripts/site.js` fetches it with the
  black hole as `src/scripts/sky.js` once the controls work): stars on pure black, no nebula and
  no glow pools. A black hole (`src/scripts/hole.js`) lies
  between the hero's horizon and every closer's: its interior and soft rims live in the
  document, so they scroll with the content and never trail it; the interior's points fall
  toward the hole's middle, which is fixed in the page. Pages change through a
  fall-in transition (`src/scripts/warp.js`).
- Glass for controls and panels only: lens glass on Glasswork (MIT, `src/vendor/glasswork/`),
  set in `src/styles/material.css`. Chromium draws the rim refraction. CSS keeps the glass and
  light edge when the lens module or IntersectionObserver is unavailable.
- Geist for everything, Geist Mono for labels, DM Serif Display italic amber for an optional accent word.
- Amber is the one warm colour: accent words, kicker diamonds, hover, focus. Steel blue is
  the cool hint: links, the process rail, the galaxy's cool stars.
- Motion is a fixed, owner-approved set (section 6); reduced motion and Save-Data suppress effects and start tours paused.
- Every page is built and tested to load in under one second on an emulated slow 4G phone (section 8).

## 2. Colors

All colours are tokens in `src/styles/tokens.css`. Rules never hold a hex value; a new colour
becomes a named token first. One exception: neutral white and black alpha overlays (hover
fills, shadows, the black hole's interior darkening) may be written inline as
`rgb(255 255 255 / a)` or `rgb(0 0 0 / a)`; they carry no hue. Canvas colours with a hue
(the galaxy's) are tokens too; channel tokens hold `R G B` so code can add its own alpha.

| Role | Token | Use |
|---|---|---|
| Page | `--page` `#000` | `<html>` background; `body` has none so the canvas shows |
| Ink | `--ink` `#F5F5F7` | headings, body copy, button labels |
| Ink soft | `--ink-soft` (66%) | leads, supporting text, labels |
| Ink dim | `--ink-dim` (58%) | inactive nav; the AA floor over dimmed content. Inactive tabs on the Inspector's sheet are brighter, white at 80%, because a capture lies behind them |
| Hairline | `--hair` (13%) / `--hair-strong` (28%) | row dividers, chip outlines / diagram node outlines |
| Glass tint | `--glass-tint` `#222A39` | the navy-grey tint the adaptive glass (Inspector card) and the reduced-transparency fallback use; lens glass itself is clear |
| Stage | `--stage` `#0B0C10` | behind captures and diagrams |
| Sheet | `--sheet` | the Project details dialog |
| Amber | `--amber` `#D9822B`, `--amber-soft`, `--amber-light` | accent word, diamonds, hover / Projects link / current link, tags on glass |
| Steel | `--steel-light` `#9DBBE6` | links on black, the cool stars, the rail's end |
| Rail | `--rail-a`, `--rail-b`, `--rail-glow` | the process rail's line and nodes |
| Galaxy | `--star*`, `--steel-light-rgb`, `--star-warm-rgb`, `--meteor*`, `--smear`, `--ember-rgb`, `--ember-hot-rgb`, `--rim-1`…`--rim-5`, `--rim-sweep` | read by `galaxy.js`, `hole.js` and `warp.js`; the `--rim-*` channel tokens are the black hole's rim layers (outer glow to core) and the crossing sweep (the ripple reuses the rim's own layers); `--meteor*` the shooting stars and warp streaks |
| Glass variants | `--smoke`, `--frost` | the smoked header and contact menu, the frosted About stack panel |
| Effects | `--glare`, `--spot`, `--spot-rim`, `--glow-hot`, `--sweep*` | the motion set's light |

### Named rules
- **One warm accent.** Amber marks at most one word of a heading and the interactive state; never a
  fill behind text (no amber buttons). Plain headings (Projects, 404, case studies) have none.
- **AA on glass, measured.** Every text on glass is at least 4.5:1 (3:1 when large) against the brightest
  realistic backdrop (95th-percentile luminance behind each line); `tests/pages.spec.js` measures it
  while scrolling every page, on every project, tab and dialog and in the contact menu, and while
  the glare passes a hovered button or menu row. White icons on a project picture keep 3:1. Where a capture is bright,
  the glass thickens (adaptive tint) rather than the text getting louder.

## 3. Typography

- **Geist** (variable, self-hosted, OFL) for display and body.
- **Geist Mono** for labels: kickers, tags and fact labels (uppercase, tracked .06 to .07em), and
  the stack chips (mixed case, tracked .04em). The chips on the Inspector's sheet are Geist 550 14px.
- **DM Serif Display italic** (400) for the accent word only, in amber, with no underline.
  `line-height: 0` on `.accent` keeps its taller ascent from opening a gap between lines.
  The About page's quote is the one full serif line (in ink, not amber).
- `src/styles/fonts.css` serves Geist and DM Serif italic from small files that hold basic
  Latin and the site's punctuation (a fixed list in `scripts/gen-fonts.mjs`, `npm run fonts`); any
  other character falls back to the full Fontsource file. `Base.astro` preloads Geist and Geist Mono on every page.
  It also preloads DM Serif italic when the h1 has an accent word (`accentHeading`).
- Until they arrive, `Geist Fallback` and `DM Serif Fallback` (Arial and Georgia scaled to the same
  widths) hold the layout still.

| Class | Size | Use |
|---|---|---|
| `.h1` | clamp(50px, 1.5rem + 5.6vw, 106px), 700, -.055em | Home hero; page heads scale it down (`.p-head .h1`, About, case studies) |
| `.h2` | clamp(40px, 1.5rem + 3.6vw, 82px), 700 | scope band, closer (larger) |
| `.sec-h` | clamp(28px, 1rem + 1.4vw, 40px), 700, -.04em | section headings on inner pages (same scale as the selected-work heading and case-study sections) |
| `.lead` | 21px, ink-soft | the paragraph under a page heading |
| `.mono` | 12.5px Geist Mono 500, uppercase | labels; `.mono.kicker` adds the amber diamond |

Copy is never changed by styling. Styling may only move an already marked word into `.accent`.

## 4. Elevation: glass tiers

Shadows are not the elevation system; glass is. Every dark glass surface (`data-kind="dark"`)
is **lens glass**: no tint and no sheen, only the refraction and a light edge (brighter on
hover and focus for buttons). The approved exceptions are chosen in markup with `data-glass`:

| `data-glass` | Where | Look |
|---|---|---|
| `smoke` | the island header bar and the contact menu | clear only over open sky, the hole and its rim; near-black smoked glass as soon as any text line, image or glass panel is behind it (geometric test in `site.js`) |
| `thin` | the arrows and pause/play of Home's rail | thin clear glass with a hairline |
| `shade` | the small controls that lie on a picture (the Inspector's arrows, pause/play and phone/desktop flip, a dialog's Close and the pause on an animated cover) | darker glass (60% of `--smoke`, 6px blur), so a white icon shows on any picture; light amber and no glare on hover |
| `frosted` | the About stack panel | frosted, blurred glass |
| (`[data-adapt]`) | the Inspector card | lens glass with a constant 16px blur and dimming, whose tint rises over a bright capture |

"Email me" (`.btn[href^="mailto:"]`) is ringed: an amber hairline and amber text. The
recommended Services tier adds an amber inset hairline. The tiers below set the range of the
adaptive tint (`site.js` gives the Inspector card its own, .3 to .9). The lens is sized by the
element's height instead: a narrow rim under 60px, a wide one above.

| Tier | Use |
|---|---|
| `clear` | small floating controls: buttons, the contact pill, photo frames |
| `regular` | bars and panels with text: the island, tiles, the scope bento, Services tiers, the stack panel, menus, the case-study menu and diagram |
| `thick` | the Inspector sheet and the recommended Services tier |

Panels use Glasswork's unitless `--radius` (usually 26 to 34, 18 on Hiring) with continuous corners
(`corner-shape: superellipse(1.5)`) where supported. The rim lens (refraction) mounts lazily,
one per idle slot, as glass comes on screen (`site.js`); `data-lens="none"` opts a surface out
(photo frames, sticky menus, diagrams) to save the pixel work.

## 5. Components

### Buttons (`.btn.glass`)
Lens-glass pills, 48px tall, Geist 650 16px, an 18px sprite icon. Compact contexts set their own
height: 44px in the Project details actions and on the Projects sheet. The sheet's text
actions and case-study breadcrumb links also have a minimum 44px hit height.
Email me has an amber ring and amber text. The standard pills brighten and shimmer on hover
or keyboard focus. Picture controls keep their shade without glare. Tabs and disclosure
toggles use their own styles. The focus ring is
2px amber, 3px offset. `CTA.astro` renders the standard row (Email me, Call, Résumé, GitHub).

### Island header and contact menu (`SiteHeader.astro`)
A floating glass capsule: compact ("Tristan Dolfo · replies within a day"), expanded on hover
or focus into the nav (Projects in amber text), mini while scrolling. "check me out" opens the
glass contact menu (Email me, Copy email with a "Copied" check and live announcement, Call,
Résumé, GitHub). Keyboard activation focuses Email me even when hover already opened the menu.
Escape cancels pending hover and returns focus when closing the menu. At 860px and below
the compact face hides the reply time. At 600px and below the open island drops Résumé and
the pill shrinks to its diamond so both fit a 360px screen. That shrink moves the centred island
sideways under a still pointer; a leave reported at the pointer's last position is treated as
that shift, so the hover holds until the pointer next moves (and ends then if it is off the island).
On touch, the first completed tap on a compact or mini island only expands it; the next tap
can follow a nav link. An outside touch collapses it. Mouse hover and keyboard focus still expand it.
The decision comes from the recorded touch press and release, never the click's pointer fields
(iOS reports the click after a touch as a mouse); a click with no press (`detail` 0: scripted
or assistive) never uses that record. The faces are measured at `max-content`
width and the logo's link never shrinks, so every engine opens the island at full width with a
32px logo.

The contact panel stays within 12px viewport gutters and scrolls on short screens. Navigation stays expanded while focused. Before handlers load, show the links and a direct Email action. Each surface enables its own controls independently. Projects hold their finished layout with one build, the one the address names or else the first, for up to 3 s while the script loads, so the page does not jump and a row picked early shows its build at once; without the script every build is stacked with static images. The Home strip stays scrollable and disclosures start open.

### Page head (`.p-head`)
Projects, Services and 404 centre the kicker and heading. Projects and 404 include a lead.
Top padding is clamp(120px, 16vh, 156px) to clear the island. The 404 page increases bottom
padding to 96px. About uses `.about-mast` and centres at 860px and below. Case studies
use a left-aligned `.case-head`.

### Panels and rows
- `.gpanel`: a glass panel's layout helper, padding clamp(22px, 2vw + 12px, 44px), radius 30
  (the About stack panel). Other panels set their own padding (Services tiers, case-study facts,
  diagram, menu).
- `.rows`: hairline list rows (`--hair` above the first and under each row, 18px padding),
  used for About's facts and stack groups and the case studies' constraints and
  decisions. About's six principles use the same hairlines on a `.dia` list (`.values`).
- `.dia`: bullet lists with a 7px amber diamond.
- `.pill` chips: Geist Mono 500 12.5px, mixed case, tracked .04em, ink-soft, hairline outline,
  pill radius.
- `.badge`: amber-light mono label with an amber outline ("Most owners start here").
- `.link-go`: steel-light text link with an optional arrow that shifts on hover; amber-light on hover.

### Home
Hero (blur-up words and one amber sweep; the H1 is painted in the first frame), the selected
work rail (one unnumbered glass tile per project, an endless row, 5s tour with pause/play, paddles,
the Hiring panel left of the heading or after it at 760px and below, "developer" in amber), the scope band (the process rail
alone: a steel-blue line and amber step names; its descriptors fold until hover, keyboard
focus or the "+" button on touch, and stay readable to screen readers while folded), the closer.
On mouse and pen devices folding panels reserve their open height (`site.js` `reserve()`), so
the closer and its horizon never move when one opens. On touch (`hover: none`) nothing is
reserved: a tap on "+" opens a panel and the page grows, and a second tap folds it.

The hero actions keep their full labels and DOM order: one row from 795px; two pairs at
600–794px; at 599px and below, Email and Call each occupy a row above the Résumé/GitHub pair.
The phone hero starts at 88px top padding so Email remains above the fold at 320×568,
360×780 and 390×844. Rail tiles narrow below 344px when needed to retain the
neighbours' slivers and edge gutters. When keyboard focus reaches a clipped tile, the row
centres it.

The selected work section sits under the hero's horizon arc: "selected work" clears the arc
at every width: its row starts 142px below the top of the arc on desktop, so the rim passes above
"Hiring a developer?", and 160px at 760px and below, where the heading sits at the arc's lower
left end. The Hiring panel may touch the arc.

The row is endless. home.js copies the tiles into a set before and a set after them
(copies are `aria-hidden` and their links take `tabindex="-1"`, so Tab and screen readers
meet each tile once while a visible copy still opens its build on click; they
are made in a windowless document so cloning starts no downloads, and a copy's capture loads
only after its original has loaded or when the copy itself comes into view). Tiles snap to the
centre: the full builds sit in the middle with equal slivers of their neighbours on both sides,
and the first build is the leftmost full tile at load. Once the row has arrived and no finger
is on it, a position outside the real set shifts by exactly one set (identical pixels).
Paddles never disable; presses during a move add up. The edge effect ("dim-led depth"): a wide
eased mask, never wider than the space left of the first whole tile (`--edge`, set by `home.js`), fades the row's own edges (nothing is painted over the galaxy), and a tile dims and
settles back while it crosses either edge (scroll-linked; off under reduced motion and Save-Data).
Without JavaScript the tiles stay a plain strip from the first one, with no paddles or tour button.

### Projects (signature): the Spotlight Inspector
A typographic index on the left, the capture as a large stage, the details on a glass sheet
over the capture (Stack and Outcome tabs, live link, case study, Project details), a 5s tour
with pause/play, prev/next, a desktop/phone capture flip and `#slug` deep links. Encoded fragments resolve to the same project as their plain IDs.
Choosing a row, using its arrow keys or paging through builds replaces the current fragment
without adding a history entry. Holding an arrow updates the address on first press and
release. Hover previews and the tour leave the address alone.
Desktop captures load lazily so a direct link skips the hidden previews.
Phone captures become eligible for lazy loading after page load or on request. With Save-Data
the phone view loads only on request. Without JavaScript every
build is stacked and complete. The index has no numbers: each build has a hollow amber
diamond where the moving diamond rests, and the moving one fills the hollow one for the build
on show; titles line up with the amber Client work and Personal Projects & Commissions labels.

The sheet overlays the desktop capture from 1080px. Phone mode always places it below the image with a 12px gap. At 1079px and below it follows the capture in
normal flow. The index stays beside the stage at 961–1079px; only this range reserves the
tallest sheet height across all builds and both tabs at the current stage width, using
`--ins-sheet-min-height`; measuring runs only while that range matches and again when it starts
matching. Measurement does not reveal inactive builds or load their captures.
At 960px and below the index stacks above the stage. Touch picks and fragment links land the panel below the header. Arrows keep the selected row visible. A pick cancels pending hover. Enter or Space focuses the preview. Hover cannot replace a keyboard-focused preview, and only a mouse that moves counts: a row that slides under a resting one selects nothing. A pen holds the tour and selects by a tap.

### Services
Three glass tier panels (Business is `thick` with an amber inset hairline and the badge); each
has a mono tag, title, "Best for", a diamond list and a glass quote button aligned to the
panel's foot. The diamond list folds like the process rail (hover, focus inside the tier, or
the "+" on touch); side by side the folded tiers share one height, and only the open tier grows.
The expanded list fits the full text. Changes to the visitor's font size refresh the
reserved height even when the window stays the same size. The quote link stays in view
after keyboard focus expands the tier. "Every tier includes" chips sit centred below.

### About
Portrait in a clear glass frame beside the heading, lede and contact buttons; the serif aside
with the facts as rows; the six principles as two columns of diamond rows; the stack as rows
of chips (amber text, shimmer on hover) in one frosted glass panel. The outgoing horizon sits
between the tech stack and the contact section.

### Case studies
Mono breadcrumb, left-aligned title and lede, a glass facts strip, glass action buttons, the
cover in a glass frame. Body: a sticky glass "On this page" menu (the current section gets the
amber diamond; it becomes a scrolling row at 860px and below), sections with `.sec-h`-scale headings,
constraints and decisions as rows, the architecture SVG in a glass panel (nodes on `--stage`
with `--hair-strong` outlines, steel-light lines), proof with amber checks.
The scrolling menu has end padding beyond its edge fade so its last label remains readable.
Keyboard focus removes the fade and brings the link and its outline fully into view.

### Closer and footer
Every page but 404 ends in the closer (`Closer.astro`): an optional amber kicker, a large `.h2`
(with an accent word where the page marks one), an optional lead, Email me and Call, an
optional note; the black hole's outgoing rim sits above it. The footer
is the heading plus Résumé, GitHub and Facebook pills only.

### Project details dialog (`ProjectModal.astro`)
Native `<dialog>` on `--sheet` with a blurred backdrop: capture, mono meta, title, blurb,
summary, outcome, chips, and glass actions. An animated capture has a still twin (`coverStill` in the
project's front matter), shown under reduced motion and Save-Data, and a pause button that switches to it.
Backdrop dismissal requires the same primary pointer gesture to start and finish outside
the dialog, judged from the recorded press and release (not the click's pointer fields, which
iOS reports as a mouse; a click with no press, `detail` 0, is ignored). A selection or drag that crosses its edge, or a cancelled gesture, keeps it open.
Escape and Close dismiss it and return focus to its visible trigger.
The dialog is at most 85vh tall. The text scrolls independently of the actions and has
at least two lines of space. At heights up to 32rem the picture can shrink to 68px and
the playback button moves to the left. When the contents still cannot fit, the entire
dialog scrolls so the actions remain reachable.

## 6. Motion

The set is fixed (owner's saved settings, extended by the black-hole FX round, 2026-11-16):
the glare (shimmer) on eligible glass buttons and panels except shaded picture controls, the tech pills and the contact
menu's items; soft amber hover; the play/pause morph; the Copied check; press feel; the cursor
spotlight on glass panels; blur-up headline words on Home and Projects (further along on a page that was slow to its first frame) with one amber sweep; depth tilt; the cursor
lens; stars twinkling (amplitude 1.25, rate ×2.2) with cross glints on 12% of near stars, at about a quarter strength across the sky and up to 70% around the cursor and scroll; occasional shooting stars (curving
into the hole and flaring at the rim when it fills the screen, straight and tilted away when the
screen is mostly sky); stars just outside a rim smeared toward it; the black hole's soft rim
with embers, a 26 s swirl, and the crossing sweep and ripple once per pass; the interior's calm
points falling to the centre and a dust spiral; the page transition; folding panels.

- **Page transition** (`warp.js`, cover script in `Base.astro`): the first page of a visit
  plays the full fall-in (0.7 s, so the headline shows in under a second); links to Projects, Services, About and a case study dim
  the page (340 ms) and the next page emerges from the centre (620 ms). Other links are a
  plain cut. It plays over a page that is already live: it takes no pointer events, and any
  click, key, wheel or touch finishes it. An arrival is over 0.95 s after the page began to load at
  the latest, so on a slow phone it is shorter, and where the script has not come by 0.79 s the
  page shows without one. If the next page never comes, this one returns after 3 s.
- Every ease in the sky and the hole is per unit of time, the same at 60 and 120Hz. Springs are `--spring` and `--spring-soft`
(`material.css`).

- **Reduced motion:** every effect stops; the galaxy and the hole's interior are one still
  frame (no shooting stars, embers, sweep or ripple), and there is no transition cover; the process rail is
  fully drawn; the tours start paused; an animated capture shows its still twin. The sky, the tours,
  the rail, the captures and a transition in progress follow a change made mid-visit (`still()` and
  `onStill()` in `space.js`). Scroll reveal and the headline sweep start only if motion is allowed at load.
  The sweep also checks for a change before and during playback. Lens mounting does not read it: the refraction is static.
- **Save-Data:** the same, also mid-visit; its styles hang on `.save-data`.
- The hero is never hidden while fonts load (no intro wait). The transition's cover is the one
  allowed cover: it never blocks input and is gone within 0.95 s.
- **Tours:** pointer and focus holds, an offscreen surface and a hidden browser tab temporarily
  hold autoplay. An open Project details dialog also holds the Inspector tour; both dialog
  state changes and the timer callback check that hold. Manual browsing pauses until Play:
  Home rail touch/swipe, a mostly sideways wheel (or Shift with a vertical wheel), scrolling
  keys and paddles; Inspector picks, paging, tabs, capture flips, action links and deep
  links. A vertical wheel with a stray sideways pixel is not browsing. Hovering an Inspector
  index name shows that build without pausing: the pointer hold keeps the tour still and it
  resumes after the pointer leaves. Programmatic rail scrolling is not manual intent. Play starts a fresh 5s interval once temporary holds clear. Touch Play exempts its own focus. Keyboard and mouse holds still apply.
  The Home tour only ever advances one build to the right; it never scrolls back to the start
  (the row is endless), while visitors can still go left by swipe, wheel, keys or paddle.

## 7. Do's and Don'ts

### Do
- Use glass for controls and panels, never for its own sake.
- Put every colour in `tokens.css` first. What cannot read a token holds its own
  colours: the browser theme colour, the console greeting, the favicon, the share card and the résumé.
- Measure text-on-glass contrast over the brightest backdrop it can sit on.
- Keep one obvious contact action per page (the island's "check me out" and the closer).
- Reuse `.p-head`, `.gpanel`, `.rows`, `.dia`, `.pill`, `.link-go` before writing new rules.
- Keep content that folds or reveals on hover (`.rv` panels and any future disclosure) in the
  accessibility tree while hidden: clip it (grid `0fr` or `max-height: 0` with `overflow: hidden`,
  `opacity: 0`), never `display: none` or `visibility: hidden`. The control that opens it is a
  real `<button>` whose `aria-expanded` always equals what is shown. Why: screen-reader visitors
  must get the same text sighted visitors can reveal (owner, 2026-11-16).

### Don't
- No amber-filled buttons, no underlined accent words, no second warm colour.
- No glass text below 4.5:1 (3:1 when large), no text on a bare canvas region without enough contrast.
- No light theme, no `data-theme`, no `prefers-color-scheme` branches.
- No new effects outside the motion set; nothing that hides the hero for a reveal (the page
  transition in section 6 is the one cover, and it never blocks input).
- No gradient blobs or glow pools, no nebula wash, no identical icon-cards or hero-metric
  templates (PRODUCT.md anti-references).

## 8. Speed

On an emulated slow 4G phone (1.6 Mbps, 150 ms round trips, slowed processor) every page paints its
main content, uncovers its headline and finishes loading in under one second. `tests/speed.spec.js`
times cold visits against a local server. Host latency affects live results. At 390×844 the test
measures largest contentful paint and load three times at 3× pixel density and the visible
headline twice at 1×. CPU slowdown is 4× locally and 2× on CI. Each sample must pass within
a run. A failed run gets one retry.
What keeps it there, enforced by `npm run check:site`:

- Styles are inlined in each page (`astro.config.mjs`), so only the HTML stands before first paint.
- One script file per page, imported in `Base.astro`; the sky and the lens are fetched after it.
- The compressed estimate for HTML, fonts, the entry script and eager images stays within
  125 KB with and without AVIF. Projects also budgets for the largest selectable desktop preview.
- Pictures only a script can show (phone captures, dialog covers) sit in templates, so a visitor without
  JavaScript does not download them. The About portrait (AVIF with WebP fallback) and case-study
  covers load eagerly. The Home rail and Projects previews use native lazy loading.
