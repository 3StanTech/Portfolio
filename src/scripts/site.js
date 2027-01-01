// Site-wide behaviour for the glass design (glass overhaul): the galaxy, the island
// header and its contact menu, adaptive tint and the rim lens on glass, copy-to-
// clipboard feedback, scroll reveal and the Project details dialogs. Ported from the
// approved mock's engine (glass-overhaul-mocks/shared/site.js boot()) with the review
// switches removed. Everything here degrades to plain, working HTML without it.
import { $, $$, byId, targetOf, inside } from './dom.js';
import { context, still, onStill } from './space.js';
import { startWarp } from './warp.js';

const body = document.body;
// Pictures that only a script can bring on screen (the phone captures, the details dialogs) sit in
// templates, so a visitor without one does not download them.
for (const kept of /** @type {HTMLTemplateElement[]} */ ($$('template[data-scripted]'))) kept.replaceWith(kept.content);
const EMAIL = body.dataset.email || '';

// ---------- Rim lens ----------
// Each lens builds its refraction map in a pixel loop, so building them all at once is a
// long task. Glass is queued as it comes on screen and one lens is mounted per idle slot; the
// lens code itself is fetched with the first one, so it never competes with the page's load.
const lenses = new Map(), lensQueue = [], watched = new WeakSet();
const idle = window.requestIdleCallback ?? ((cb) => setTimeout(cb, 60));
let lensBusy = false, lensGone = false;
const lensStep = async () => {
  const lens = await import('../vendor/glasswork/lens.js').catch(() => null);
  if (!lens) { lensGone = true; lensSeen?.disconnect(); lensQueue.length = 0; return; } // the glass keeps its plain look
  const el = lensQueue.shift();
  if (el && !lenses.has(el) && el.offsetWidth) {
    const small = el.offsetHeight < 60;
    lenses.set(el, lens.liquidGlass(el, small ? { rim: 16, edge: 1.1, power: 2.6, dispersion: .22, force: true } : { rim: 40, edge: 1.1, power: 2.6, dispersion: .15, force: true }));
  }
  if (lensQueue.length) idle(lensStep, { timeout: 800 });
  else lensBusy = false;
};
// Browsers without IntersectionObserver keep the CSS glass (no lens).
const lensSeen = 'IntersectionObserver' in window ? new IntersectionObserver((entries) => {
  if (lensGone) return;
  for (const e of entries) if (e.isIntersecting) { lensSeen?.unobserve(e.target); lensQueue.push(e.target); }
  if (lensQueue.length && !lensBusy) { lensBusy = true; idle(lensStep, { timeout: 800 }); }
}) : null;
// Mounted in every browser (owner, 2026-11-16): where url() in backdrop-filter is not drawn the
// glass renders exactly like the clear recipe, and a browser that adds it gets the refraction.
/** @param {ParentNode} [scope] */
export function mountLenses(scope = document) {
  if (!lensSeen || lensGone) return;
  for (const el of $$('.glass', scope)) {
    if (watched.has(el) || el.dataset.lens === 'none') continue;
    watched.add(el); lensSeen.observe(el);
  }
}

// ---------- Adaptive tint (after Glasswork's own) ----------
// 15 points behind a surface: over the night sky it stays clear; over a capture or
// text it thickens so its own text keeps >= 4.5:1. Captures are read from their
// pixels; text counts as busy.
// card's dense end is .9 (the mock's .64 left the sheet's amber and secondary text near 2.5:1
// over the bright captures; measured in the Phase 1 contrast sweep).
const ADAPT = { card: [.3, .9] }; // the smoked header bar and menu use adaptSmoke instead
const imgCache = new Map();
function imgPixels(img) {
  const key = img.currentSrc || img.src;
  let c = imgCache.get(key);
  if (!c) {
    const w = 48, h = Math.max(1, Math.round(48 * img.naturalHeight / img.naturalWidth));
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    const x = context(cv, { willReadFrequently: true });
    try { x.drawImage(img, 0, 0, w, h); c = { w, h, d: x.getImageData(0, 0, w, h).data }; } catch { c = { w: 1, h: 1, d: [128, 128, 128, 255] }; }
    imgCache.set(key, c);
  }
  return c;
}
const edgeAlpha = (y) => (y < 58 ? .72 - .12 * (y / 58) : Math.max(0, .6 * (1 - (y - 58) / 70)));
function lumAt(px, py, self) {
  for (const el of document.elementsFromPoint(px, py)) {
    if (el.closest('.hdr, dialog') || (self && self.contains(el))) continue;
    if (el instanceof HTMLImageElement && el.complete && el.naturalWidth) {
      if (+getComputedStyle(el).opacity < .3) continue;
      const r = el.getBoundingClientRect(), c = imgPixels(el);
      const u = Math.min(c.w - 1, Math.max(0, Math.floor((px - r.left) / r.width * c.w)));
      const v = Math.min(c.h - 1, Math.max(0, Math.floor((py - r.top) / r.height * c.h)));
      const i = (v * c.w + u) * 4;
      return (.2126 * c.d[i] + .7152 * c.d[i + 1] + .0722 * c.d[i + 2]) / 255;
    }
    if (el.matches('h1, h2, h3, h4, p, li, strong, a, button, span') && el.textContent.trim()) return .3;
    if (el.classList.contains('glass')) return .12;
  }
  return .02;
}
// Smoked glass (the header bar and the contact menu, data-glass="smoke") is clear only over open
// sky, the black hole and its rims, and smoked as soon as any content sits behind it: text, a
// capture, another glass surface (owner, 2026-11-16). The test is geometric, so even the edge
// of a small label counts: each content box is checked against the surface's box (cheap while
// scrolling, the layout is already clean), and for text only the lines it actually draws count.
const CONTENT = 'main :is(h1, h2, h3, h4, h5, p, li, a, button, img, blockquote, figcaption, dt, dd, th, td, small, label, summary, .glass), .foot :is(strong, a)';
let contentEls = null;
const overlaps = (a, r) => a.width > 1 && a.height > 1 && a.right > r.left + 2 && a.left < r.right - 2 && a.bottom > r.top + 2 && a.top < r.bottom - 2;
const shown = (el) => { const cs = getComputedStyle(el); return cs.visibility !== 'hidden' && +cs.opacity >= .3; };
function contentBehind(r) {
  contentEls ||= $$(CONTENT);
  for (const el of contentEls) {
    if (!overlaps(el.getBoundingClientRect(), r) || !shown(el)) continue;
    if (el.tagName === 'IMG' || el.classList.contains('glass')) return true;
    const range = document.createRange(); range.selectNodeContents(el);
    for (const line of range.getClientRects()) if (overlaps(line, r)) return true;
  }
  return false;
}
function adaptSmoke(el, r) { el.style.setProperty('--density', contentBehind(r) ? '1' : '0'); }
function adapt(el) {
  const r = el.getBoundingClientRect(); if (!r.width) return;
  if (el.dataset.glass === 'smoke') return adaptSmoke(el, r);
  let sum = 0, max = 0;
  for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) {
    const x = r.left + r.width * (i + .5) / 5, y = r.top + r.height * (j + .5) / 3;
    let L = lumAt(x, y, el);
    if (body.dataset.scrolled === 'true' && y < 128) L *= 1 - edgeAlpha(y);
    sum += L; max = Math.max(max, L);
  }
  const L = sum / 15 * .5 + max * .5, [thin, dense] = ADAPT[el.dataset.adapt];
  el.style.setProperty('--d-thin', thin); el.style.setProperty('--d-dense', dense);
  el.style.setProperty('--density', Math.min(1, Math.max(0, (L - .03) / .45)).toFixed(3));
}
let adaptQueued = false;
export function adaptAll() {
  if (adaptQueued) return; adaptQueued = true;
  requestAnimationFrame(() => { adaptQueued = false; $$('[data-adapt]').forEach(adapt); });
}
export { adapt };

// ---------- Galaxy, black hole and page transition ----------
// The black hole (hole.js) is locked to the page at its [data-horizon] markers; the sky
// (galaxy.js) asks it where the rims and open sky are; the transition (warp.js) arrives over
// the live page. Reduced motion and Save-Data are handled inside each module. The sky is
// decoration, so its code is fetched on its own and the controls below never wait for it; if it
// does not arrive (a lost connection, or the visitor has already left) the page is plain black.
startWarp().arrive();
import('./sky.js').then(({ startSky }) => startSky($('.sky')), () => {});

// ---------- Island ----------
const isl = $('.isl');
if (isl) {
  let islHover = false, touchOpen = false;
  const faceSize = {};
  const measureFaces = () => {
    for (const f of $$('.face', isl)) {
      const mode = f.className.replace(/.*face-(\w+).*/, '$1');
      const clone = /** @type {HTMLElement} */ (f.cloneNode(true)); Object.assign(clone.style, { position: 'absolute', visibility: 'hidden', width: 'max-content', inset: 'auto' });
      isl.append(clone); faceSize[mode] = Math.ceil(clone.scrollWidth) + (mode === 'mini' ? 12 : 16); clone.remove();
    }
  };
  const islandMode = (force = false) => {
    const mode = islHover || touchOpen || isl.matches(':focus-within') ? 'expanded' : body.dataset.scrolled === 'true' ? 'mini' : 'compact';
    if (!force && isl.dataset.mode === mode && isl.style.getPropertyValue('--iw')) return;
    isl.dataset.mode = mode;
    isl.style.setProperty('--iw', (faceSize[mode] || 360) + 'px');
    isl.style.setProperty('--ih', mode === 'expanded' ? '52px' : '44px');
    setTimeout(adaptAll, 650);
  };
  // Opening can move the island sideways under a still pointer (at 600px and below the
  // contact pill shrinks to its diamond, and the centred row shifts). Chromium then reports a
  // leave although the pointer never moved, and the island would flip between faces every
  // frame. A leave at the pointer's last position is that layout shift, not the visitor
  // leaving: the hover holds until the pointer next moves, and ends then if it is off the island.
  let lastX = null, lastY = null, shifted = false;
  document.addEventListener('pointermove', (e) => {
    lastX = e.clientX; lastY = e.clientY;
    if (shifted) { shifted = false; if (!inside(isl, e.target)) { islHover = false; islandMode(); } }
  }, { capture: true, passive: true });
  isl.addEventListener('pointerenter', (e) => { if (e.pointerType === 'touch') return; shifted = false; islHover = true; islandMode(); });
  isl.addEventListener('pointerleave', (e) => {
    if (e.pointerType === 'touch') return;
    if (islHover && e.clientX === lastX && e.clientY === lastY) { shifted = true; return; }
    islHover = false; islandMode();
  });
  isl.addEventListener('focusin', () => islandMode());
  isl.addEventListener('focusout', (e) => { if (!inside(isl, e.relatedTarget)) { touchOpen = false; queueMicrotask(() => islandMode()); } });
  // Capture the closed state before touch focus can expand the island. Only a completed
  // first tap is consumed; later taps and keyboard clicks navigate. The decision comes from
  // the recorded press and release, never the click's own pointer fields: iOS reports the
  // click after a touch as a mouse with another id. The record lasts until the next press,
  // a cancel, a key or the click it belongs to (iOS can deliver that click a task later).
  // A click with no press (detail 0: scripted or assistive) neither uses nor clears it.
  let touchActivation = null;
  document.addEventListener('pointerdown', (e) => {
    touchActivation = null;
    if (e.pointerType !== 'touch') return;
    if (inside(isl, e.target)) {
      if (e.isPrimary) touchActivation = { id: e.pointerId, closed: isl.dataset.mode !== 'expanded', complete: false };
    } else if (touchOpen || islHover) { touchOpen = islHover = false; islandMode(); }
  }, true);
  document.addEventListener('pointerup', (e) => {
    if (touchActivation && e.pointerId === touchActivation.id) touchActivation.complete = true;
  }, true);
  document.addEventListener('pointercancel', () => { touchActivation = null; }, true);
  document.addEventListener('keydown', () => { touchActivation = null; }, true);
  isl.addEventListener('click', (e) => {
    if (e.detail === 0) return;
    const activation = touchActivation;
    touchActivation = null;
    if (!activation?.complete || !activation.closed) return;
    e.preventDefault(); touchOpen = true; islandMode();
  });
  document.addEventListener('click', (e) => { if (e.detail) touchActivation = null; });

  let ticking = false;
  const syncScroll = () => {
    ticking = false;
    const scrolled = String(scrollY > 40);
    if (body.dataset.scrolled !== scrolled) { body.dataset.scrolled = scrolled; islandMode(); }
    adaptAll();
  };
  addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(syncScroll); } }, { passive: true });
  // Breakpoints change the faces (status text, nav padding, Résumé link): re-measure on resize.
  let resizeT;
  addEventListener('resize', () => { adaptAll(); clearTimeout(resizeT); resizeT = setTimeout(() => { measureFaces(); islandMode(true); }, 150); });
  isl.classList.add('is-ready');
  body.dataset.scrolled = String(scrollY > 40);
  measureFaces(); islandMode(true);
  // The first sizing (and the one when the fonts are in) snaps; only later changes animate,
  // so loading the page causes no layout shift.
  document.fonts?.ready.then(() => { measureFaces(); islandMode(true); requestAnimationFrame(() => isl.classList.add('is-sized')); });
  document.fonts?.addEventListener('loadingdone', () => { measureFaces(); islandMode(true); });
}

// ---------- Contact menu ("check me out") ----------
const contactEl = $('.contact'), more = $('.cta-more'), pop = $('.pop');
if (contactEl && more && pop) {
  let lastPointer = 'mouse';
  document.addEventListener('pointerdown', (e) => { lastPointer = e.pointerType; }, true);
  document.addEventListener('keydown', () => { lastPointer = 'keyboard'; }, true);
  const items = () => $$(':scope > a, :scope > button', pop);
  const isOpen = () => more.getAttribute('aria-expanded') === 'true';
  // The closed menu is inert at once, so its items cannot take focus while it animates shut.
  let ht;
  const setPop = (open, { focusFirst = false } = {}) => {
    clearTimeout(ht); // An explicit action supersedes any delayed hover decision.
    pop.style.setProperty('--bw', more.offsetWidth + 'px');
    pop.inert = !open;
    more.setAttribute('aria-expanded', String(open));
    pop.classList.toggle('open', open);
    if (open) adapt(pop);
    if (open && focusFirst) items()[0]?.focus();
  };
  pop.inert = true;
  const fine = (e) => e.pointerType === 'mouse' || e.pointerType === 'pen';
  contactEl.addEventListener('pointerenter', (e) => { if (!fine(e)) return; clearTimeout(ht); ht = setTimeout(() => setPop(true), 90); });
  contactEl.addEventListener('pointerleave', (e) => { if (!fine(e)) return; clearTimeout(ht); ht = setTimeout(() => { if (!contactEl.contains(document.activeElement) || lastPointer === 'mouse') setPop(false); }, 280); });
  more.addEventListener('click', (e) => {
    // A keyboard or assistive activation enters the menu even if hover already opened it.
    setPop(!e.detail || lastPointer === 'mouse' || !isOpen(), { focusFirst: !e.detail });
  });
  const fallbackFocused = document.activeElement?.matches('.fallback-email');
  contactEl.classList.add('is-ready');
  if (fallbackFocused) more.focus({ preventScroll: true });
  // Tab past the last item (or anywhere outside) closes it.
  contactEl.addEventListener('focusout', (e) => { if (isOpen() && !inside(contactEl, e.relatedTarget)) setPop(false); });
  document.addEventListener('click', (e) => { if (isOpen() && !inside(contactEl, e.target)) setPop(false); });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      clearTimeout(ht);
      if (isOpen()) { setPop(false); more.focus(); }
    }
    if (isOpen() && (e.key === 'ArrowDown' || e.key === 'ArrowUp') && pop.contains(document.activeElement)) {
      e.preventDefault();
      const list = items(), k = list.findIndex((item) => item === document.activeElement);
      list[(k + (e.key === 'ArrowDown' ? 1 : -1) + list.length) % list.length].focus();
    }
  });
}

// ---------- Copy feedback ----------
// Every mailto link also copies the address (a desktop with no mail handler otherwise does
// nothing); never preventDefault, so phones and mail apps still open a draft. The icon
// morphs to a check and the label says Copied for 1.6s; the live region announces it.
const status = $('[data-copy-status]');
const say = (m) => { if (!status) return; status.textContent = ''; setTimeout(() => { status.textContent = m; }, 30); };
// One feedback state per control: any new result first restores the original label (kept
// once, the first time), so a success after a failure (or the reverse) never sticks.
const feedback = new WeakMap();
function labelNode(el, kind) {
  const small = $('.two small', el);
  if (kind === 'copy') return $(':scope > span:not(.fx-ico)', el)?.firstChild;
  return small ? small.firstChild : [...el.childNodes].find((n) => n.nodeType === 3 && n.data.trim());
}
function resetFeedback(el) {
  const f = feedback.get(el); if (!f) return;
  clearTimeout(f.timer);
  el.classList.remove('fx-done');
  if (f.node) f.node.data = f.text;
  el.style.minWidth = '';
  feedback.delete(el);
}
function showFeedback(el, kind, text, ms, done) {
  resetFeedback(el);
  const node = labelNode(el, kind);
  const f = { node, text: node?.data ?? '', timer: 0 };
  if (node) {
    if (kind === 'mail' && !$('.two small', el)) el.style.minWidth = el.offsetWidth + 'px';
    node.data = (kind === 'mail' && /^\s/.test(f.text) ? ' ' : '') + text;
  }
  if (done) el.classList.add('fx-done');
  f.timer = window.setTimeout(() => { resetFeedback(el); if (status) status.textContent = ''; }, ms);
  feedback.set(el, f);
}
function copiedMorph(el, kind) {
  let ico = $(':scope > .fx-ico', el);
  const svg = ico ? null : $(':scope > svg.icon', el);
  if (svg) {
    ico = document.createElement('span'); ico.className = 'fx-ico'; svg.replaceWith(ico); ico.append(svg);
    ico.insertAdjacentHTML('beforeend', '<svg class="icon fx-check" aria-hidden="true"><use href="#i-check"/></svg>');
  }
  showFeedback(el, kind, 'Copied', 1600, true);
}
// Without a clipboard API the "Copy email address" row goes (the address is shown beside
// Email me); a blocked write says so and announces the address to copy by hand.
const canCopy = !!navigator.clipboard?.writeText;
if (!canCopy) $$('[data-copy]').forEach((el) => el.remove());
function copyFailed(el) {
  showFeedback(el, 'copy', `Copy blocked: ${EMAIL}`, 4000, false);
  say(`Copy was blocked. The address is ${EMAIL}`);
}
document.addEventListener('click', (e) => {
  const target = targetOf(e);
  const copy = target?.closest('[data-copy]');
  const mail = target?.closest('a[href^="mailto:"]');
  const el = copy || mail;
  if (!el || !EMAIL || !canCopy) return;
  navigator.clipboard.writeText(EMAIL).then(() => {
    copiedMorph(el, copy ? 'copy' : 'mail');
    say(`Email address copied: ${EMAIL}`);
  }).catch(() => { if (copy) copyFailed(copy); });
});

// ---------- Scroll reveal (only under html.js; no-JS readers see everything) ----------
if (!still() && 'IntersectionObserver' in window) {
  const io = new IntersectionObserver((entries) => {
    for (const entry of entries) if (entry.isIntersecting) { entry.target.classList.add('is-visible'); io.unobserve(entry.target); }
  }, { threshold: .12 });
  $$('[data-reveal]').forEach((el) => io.observe(el));
} else {
  $$('[data-reveal]').forEach((el) => el.classList.add('is-visible'));
}

// ---------- Project details dialogs ----------
// An animated picture has a still twin. Reduced motion picks it by its media query, which has no
// counterpart for Save-Data, so there it is picked for every screen.
const pickStills = () => {
  for (const twin of /** @type {HTMLSourceElement[]} */ ($$('source[data-still]'))) {
    const button = $('.pm-play', twin.closest('.pm-media') ?? document);
    twin.media = still() || button?.getAttribute('aria-pressed') === 'false' ? 'all' : twin.dataset.still ?? '';
  }
};
pickStills(); onStill(pickStills);
for (const button of $$('.pm-play')) button.addEventListener('click', () => {
  const on = button.getAttribute('aria-pressed') !== 'true';
  button.setAttribute('aria-pressed', String(on));
  button.setAttribute('aria-label', on ? 'Pause the animation' : 'Play the animation');
  pickStills();
});
let lastTrigger = null;
document.addEventListener('click', (e) => {
  const trigger = /** @type {HTMLElement | null | undefined} */ (targetOf(e)?.closest('[data-project-modal]'));
  if (!trigger) return;
  const dialog = /** @type {HTMLDialogElement} */ (byId(`pm-${trigger.dataset.projectModal}`));
  lastTrigger = trigger;
  dialog.showModal();
  requestAnimationFrame(() => mountLenses(dialog));
});
for (const dialog of /** @type {HTMLDialogElement[]} */ ($$('dialog.pm'))) {
  let backdropGesture = null;
  const outside = (e) => {
    const r = dialog.getBoundingClientRect();
    return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
  };
  $('[data-modal-close]', dialog)?.addEventListener('click', () => dialog.close());
  dialog.addEventListener('pointerdown', (e) => {
    backdropGesture = e.isPrimary && e.button === 0 ? { id: e.pointerId, outside: outside(e), complete: false } : null;
  });
  // The close decision uses the recorded press and release (a drag that starts inside and
  // ends outside keeps it open), not the click's pointer fields, which iOS reports as a mouse.
  // A click with no press (detail 0: scripted or assistive) leaves the record alone.
  dialog.addEventListener('pointerup', (e) => {
    if (backdropGesture && e.pointerId === backdropGesture.id) backdropGesture.complete = e.isPrimary && e.button === 0 && outside(e);
  });
  dialog.addEventListener('pointercancel', () => { backdropGesture = null; });
  dialog.addEventListener('keydown', () => { backdropGesture = null; });
  dialog.addEventListener('click', (e) => {
    if (e.detail === 0) return;
    const gesture = backdropGesture;
    backdropGesture = null;
    if (gesture?.complete && gesture.outside) dialog.close();
  });
  dialog.addEventListener('close', () => { backdropGesture = null; lastTrigger?.focus(); lastTrigger = null; });
}

// Native Tab scrolling can stop with only a sliver of a link visible. After the browser
// has placed focus, move just the scrolling row and leave whole links where they are.
for (const row of $$('.rail, .case-toc')) {
  row.addEventListener('focusin', (e) => {
    const link = targetOf(e);
    if (!link?.matches('a:focus-visible')) return;
    requestAnimationFrame(() => {
      if (link !== document.activeElement) return;
      const box = link.getBoundingClientRect(), bounds = row.getBoundingClientRect();
      if (box.left < bounds.left + 5 || box.right > bounds.right - 5) {
        row.scrollBy({ left: box.left - bounds.left + (box.width - bounds.width) / 2, behavior: 'instant' });
      }
    });
  });
}

// ---------- Folding panels (Home process rail, Services tiers) ----------
// One owner for each panel's state, so what is shown and what the "+" announces never differ:
// a panel is open while it is pinned (the "+"), hovered by a mouse or pen, or holds keyboard
// focus; .is-open (all the CSS reacts to) and aria-expanded are written together from that.
// Pressing the "+" on an open panel closes it whatever opened it (it stays closed until the
// pointer or focus leaves and comes back); on a closed one it pins it open. On a hover device
// a tap (a touchscreen laptop) toggles the pin, since the "+" is hidden there.
const hoverDevice = matchMedia('(hover: hover)');
for (const panel of $$('.rv')) {
  const tog = $('.rv-tog', panel);
  const st = { pinned: false, hovered: false, focused: false };
  let lastPointer = 'mouse';
  const render = () => {
    const open = st.pinned || st.hovered || st.focused;
    panel.classList.toggle('is-open', open);
    tog?.setAttribute('aria-expanded', String(open));
  };
  const toggle = () => {
    if (st.pinned || st.hovered || st.focused) st.pinned = st.hovered = st.focused = false;
    else st.pinned = true;
    render();
  };
  const focusPanel = (target) => {
    if (!target?.matches(':focus-visible')) return;
    st.focused = true; render();
    // The quote moves down after the browser has scrolled to its folded position.
    const details = $('.svc-details', panel);
    if (details && target.matches('a')) requestAnimationFrame(async () => {
      await Promise.allSettled(details.getAnimations().map((a) => a.finished));
      if (target === document.activeElement && target.matches(':focus-visible')) {
        target.scrollIntoView({ block: 'nearest', behavior: 'instant' });
      }
    });
  };
  // Focus may have come before this script.
  if (panel.contains(document.activeElement)) focusPanel(document.activeElement);
  panel.addEventListener('pointerdown', (e) => { lastPointer = e.pointerType; }, { passive: true });
  panel.addEventListener('pointerenter', (e) => { if (e.pointerType === 'touch' || !hoverDevice.matches) return; st.hovered = true; render(); });
  panel.addEventListener('pointerleave', (e) => { if (e.pointerType === 'touch' || !st.hovered) return; st.hovered = false; render(); });
  panel.addEventListener('focusin', (e) => focusPanel(targetOf(e)));
  panel.addEventListener('focusout', (e) => { if (st.focused && !inside(panel, e.relatedTarget)) { st.focused = false; render(); } });
  tog?.addEventListener('click', toggle);
  panel.addEventListener('click', (e) => {
    if (hoverDevice.matches && lastPointer === 'touch' && !targetOf(e)?.closest('a, button')) toggle();
  });
}
// Reserve each folding panel's open height on hover devices so nothing below it moves (on
// touch nothing is reserved). Start only once the controls work, then measure
// again once fonts and images have settled, when the width changes and when hover support
// changes (a tablet docked to a mouse, say).
const reserve = () => window.rvReserve?.();
reserve();
document.fonts?.ready.then(reserve);
addEventListener('load', reserve);
matchMedia('(hover: none)').addEventListener('change', reserve);
let rvW = innerWidth;
addEventListener('resize', () => { if (innerWidth !== rvW) { rvW = innerWidth; reserve(); } });
// Changing text size need not resize the viewport. The "Best for" paragraph uses
// the list's body type and its height is independent of the fold animation.
const fit = $('.svc-fit');
if (fit && 'ResizeObserver' in window) {
  let size = getComputedStyle(fit).fontSize;
  new ResizeObserver(() => {
    const next = getComputedStyle(fit).fontSize;
    if (next === size) return;
    size = next;
    requestAnimationFrame(reserve);
  }).observe(fit);
}

// ---------- Lenses and tint once the layout settles ----------
setTimeout(() => { mountLenses(); adaptAll(); }, 700);
addEventListener('load', adaptAll);
