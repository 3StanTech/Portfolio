// Projects Inspector (glass overhaul, Spotlight layout). Every build is server-rendered in
// ProjectInspector.astro; this script shows one at a time beside the index, with prev/next,
// Stack and Outcome tabs (arrow keys), the desktop/phone capture flip, #slug deep links and
// a 5s tour. The tour holds while the pointer or focus is inside, while a Project details
// dialog is open (so its trigger stays visible to take focus back), while the Inspector is
// off screen and while the tab is hidden (WCAG 2.2.2); reduced motion and Save-Data (each
// step fetches a capture) start it paused.
import { $, $$, byId, need, targetOf, inside } from './dom.js';
import { adapt, adaptAll, mountLenses } from './site.js';
import { still, onStill } from './space.js';

const stacked = matchMedia('(max-width: 960px)');
const scrollBehavior = () => still() ? 'instant' : 'smooth';

for (const ins of $$('[data-ins]')) {
  const links = $$('.ins-pick', ins), builds = $$('.ins-build', ins), list = need('.ins-list', ins);
  if (!links.length || links.length !== builds.length) continue;
  // Native fragment links keep the index usable and stable before enhancement.
  const picks = links.map(link => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'ins-pick';
    button.setAttribute('aria-controls', 'ins-panel');
    const focused = link === document.activeElement;
    button.append(...link.childNodes);
    link.replaceWith(button);
    if (focused) button.focus({ preventScroll: true });
    return button;
  });
  for (const panel of $$('[data-tab-panel]', ins)) panel.setAttribute('role', 'tabpanel');
  const panel = need('.ins-panel', ins);
  let cur = -1;

  const placeLens = () => {
    const b = picks[cur]; if (!b) return;
    list.style.setProperty('--ly', (b.parentElement?.offsetTop ?? 0) + 'px');
    list.style.setProperty('--lh', b.offsetHeight + 'px');
  };
  const placeTab = (build) => {
    const tl = $('.ins-tabs', build), sel = tl && $('[aria-selected="true"]', tl);
    if (!sel) return;
    tl.style.setProperty('--tx', sel.offsetLeft + 'px'); tl.style.setProperty('--tw', sel.offsetWidth + 'px');
  };
  const selectTab = (tab, focus = false) => {
    const build = tab.closest('.ins-build');
    for (const t of $$('[role="tab"]', build)) {
      const on = t === tab;
      t.setAttribute('aria-selected', String(on)); t.tabIndex = on ? 0 : -1;
      byId(t.getAttribute('aria-controls')).hidden = !on;
    }
    if (focus) tab.focus();
    placeTab(build);
  };

  // Tabs, the capture flip and the hidden panels are set up once per build.
  for (const build of builds) {
    const tabs = $$('[role="tab"]', build);
    tabs.forEach((tab, k) => {
      tab.addEventListener('click', () => { setTour(false); selectTab(tab); });
      tab.addEventListener('keydown', (e) => {
        const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!d) return;
        e.preventDefault(); setTour(false); selectTab(tabs[(k + d + tabs.length) % tabs.length], true);
      });
    });
    if (tabs[0]) selectTab(tabs[0]);
    const image = need('.ins-cover', build), title = need('.ins-title', build).textContent.trim();
    const cover = document.createElement('button');
    cover.type = 'button';
    cover.className = 'ins-cover';
    cover.setAttribute('aria-pressed', 'false');
    cover.setAttribute('aria-label', `${title}: show the phone view`);
    cover.append(...image.childNodes);
    image.replaceWith(cover);
    cover.addEventListener('click', () => {
      setTour(false);
      const on = cover.getAttribute('aria-pressed') !== 'true';
      cover.setAttribute('aria-pressed', String(on));
      requestAnimationFrame(() => { placeTab(build); adaptAll(); });
      cover.setAttribute('aria-label', `${title}: show the ${on ? 'desktop' : 'phone'} view`);
    });
    need('.desk', cover).addEventListener('load', () => { if (builds[cur] === build) setTimeout(() => adapt(need('.ins-body', build)), 60); });
  }

  // The phone captures take part only once the page has loaded (or one is asked for): fetched
  // earlier, the first one holds back the load event of a slow phone by a quarter of a second.
  const loaded = () => ins.classList.add('is-loaded');
  if (document.readyState === 'complete') loaded(); else addEventListener('load', loaded, { once: true });

  const select = (i, { focus = false, swap = true } = {}) => {
    i = (i + picks.length) % picks.length;
    if (i === cur) { if (focus) picks[i].focus({ preventScroll: true }); return; }
    cur = i;
    picks.forEach((b, k) => b.setAttribute('aria-current', String(k === i)));
    builds.forEach((b, k) => b.classList.toggle('is-current', k === i));
    const build = builds[i];
    if (swap) for (const el of $$('.ins-body, .ins-cover-wrap', build)) { el.classList.remove('ins-swap'); void el.offsetWidth; el.classList.add('ins-swap'); }
    placeLens();
    requestAnimationFrame(() => { placeTab(build); mountLenses(build); adapt(need('.ins-body', build)); });
    if (focus) picks[i].focus({ preventScroll: true });
    restart();
  };

  const land = () => requestAnimationFrame(() => (stacked.matches ? panel : ins).scrollIntoView({ block: 'start', behavior: scrollBehavior() }));
  const pick = (i, { focus = false, scroll = false } = {}) => {
    setTour(false);
    select(i, { focus });
    if (scroll && stacked.matches) land();
  };

  picks.forEach((b, i) => {
    b.addEventListener('click', (e) => {
      pick(i, { scroll: true });
      if (!e.detail) {
        need('.ins-cover', builds[i]).focus({ preventScroll: true });
        if (!stacked.matches) land();
      }
    });
    // Hover shows the project without stopping the tour: the Inspector's pointer hold keeps
    // it still while the pointer is inside, and it resumes after the pointer leaves. Only a
    // pointer that moves counts: when the page lands on a build, rows slide under a resting one.
    let hoverT = 0;
    b.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse' || hoverT) return;
      hoverT = window.setTimeout(() => {
        hoverT = 0;
        if (!panel.contains(document.activeElement) && !dialogOpen()) select(i);
      }, 160);
    });
    b.addEventListener('pointerleave', () => { clearTimeout(hoverT); hoverT = 0; });
    b.addEventListener('keydown', (e) => {
      const d = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
      if (d) { e.preventDefault(); pick(i + d, { focus: true }); picks[cur].scrollIntoView({ block: 'nearest', behavior: 'instant' }); }
    });
  });
  need('.ins-prev', ins).addEventListener('click', () => pick(cur - 1));
  need('.ins-next', ins).addEventListener('click', () => pick(cur + 1));
  for (const action of $$('.ins-actions a, .ins-actions .details', ins)) action.addEventListener('click', () => setTour(false));

  // ---------- Tour ----------
  const tourBtn = need('.ins-tour', ins);
  let touring = !still(), holdPointer = false, holdFocus = ins.contains(document.activeElement), onScreen = true, timer = 0;
  const dialogOpen = () => document.querySelector('dialog.pm[open]') !== null;
  const running = () => touring && !holdPointer && !holdFocus && !dialogOpen() && onScreen && document.visibilityState === 'visible';
  function restart() {
    clearTimeout(timer);
    if (running()) timer = window.setTimeout(() => { if (running()) select(cur + 1); }, 5000);
  }
  const setTour = (on) => {
    touring = on;
    tourBtn.setAttribute('aria-pressed', String(on));
    tourBtn.setAttribute('aria-label', on ? 'Pause the project tour' : 'Play the project tour');
    restart();
  };
  // Touch Play must not hold itself paused through the focus it just acquired.
  let touchPlay = false;
  tourBtn.addEventListener('pointerdown', (e) => { touchPlay = e.pointerType === 'touch'; });
  tourBtn.addEventListener('pointercancel', () => { touchPlay = false; });
  tourBtn.addEventListener('click', (e) => {
    if (touchPlay && e.detail && document.activeElement === tourBtn && !touring) holdFocus = false;
    touchPlay = false;
    setTour(!touring);
  });
  ins.addEventListener('keydown', () => { holdFocus = true; restart(); });
  ins.addEventListener('pointerenter', (e) => { if (e.pointerType === 'touch') return; holdPointer = true; restart(); });
  ins.addEventListener('pointerleave', (e) => { if (e.pointerType === 'touch') return; holdPointer = false; restart(); });
  ins.addEventListener('focusin', () => { holdFocus = true; restart(); });
  ins.addEventListener('focusout', (e) => { if (!inside(ins, e.relatedTarget)) { holdFocus = false; restart(); } });
  if ('IntersectionObserver' in window) new IntersectionObserver(([entry]) => { onScreen = entry.isIntersecting; restart(); }).observe(ins);
  document.addEventListener('visibilitychange', restart);
  const dialogObserver = new MutationObserver(restart);
  for (const dialog of $$('dialog.pm')) dialogObserver.observe(dialog, { attributes: true, attributeFilter: ['open'] });
  onStill(() => { if (still()) setTour(false); });

  // ---------- Deep links: /projects/#<slug> selects that build and stops the tour ----------
  const fromHash = () => builds.findIndex((b) => '#' + b.dataset.slug === location.hash);
  const openHash = () => {
    const k = fromHash(); if (k < 0) return;
    setTour(false); select(k, { swap: false });
    land();
  };
  addEventListener('hashchange', openHash);
  // Re-activating the current hash does not dispatch hashchange.
  document.addEventListener('click', (e) => {
    const a = /** @type {HTMLAnchorElement | null | undefined} */ (targetOf(e)?.closest('a[href]'));
    if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || a.target || a.hasAttribute('download')) return;
    const url = new URL(a.href);
    if (url.origin === location.origin && url.pathname === location.pathname && url.search === location.search && url.hash === location.hash && fromHash() >= 0) {
      e.preventDefault(); openHash();
    }
  });
  addEventListener('resize', () => { placeLens(); placeTab(builds[cur]); });

  // Measure only sheet content: inactive captures remain hidden and lazy. CSS consumes
  // this reservation only in its mid-width below-capture mode (g4.css, 961 to 1079px), so
  // measuring runs only there; the clone has no minimum height, so the previous
  // reservation can never feed back into the next measurement.
  const midWidth = matchMedia('(min-width: 961px) and (max-width: 1079px)');
  let fontsReady = !document.fonts, measureQueued = false, measuredWidth = -1;
  const measureSheets = () => {
    measureQueued = false;
    if (!fontsReady || !midWidth.matches) return;
    const width = panel.getBoundingClientRect().width;
    if (!width) return;
    let tallest = 0;
    for (const build of builds) {
      const sheet = /** @type {HTMLElement} */ (need('.ins-body', build).cloneNode(true));
      sheet.classList.remove('ins-swap');
      sheet.inert = true;
      sheet.setAttribute('aria-hidden', 'true');
      for (const el of [sheet, ...$$('*', sheet)]) {
        el.removeAttribute('id');
        el.removeAttribute('aria-controls');
        el.removeAttribute('aria-labelledby');
        if (el.classList.contains('glass')) el.dataset.lens = 'none';
      }
      for (const media of $$('img, picture, iframe, video, audio, canvas', sheet)) media.remove();
      Object.assign(sheet.style, { position: 'absolute', inset: '0 auto auto 0', width: width + 'px', height: 'auto', margin: '0', visibility: 'hidden', pointerEvents: 'none', animation: 'none', transition: 'none', transform: 'none', translate: 'none' });
      sheet.style.setProperty('min-height', '0', 'important');
      sheet.style.setProperty('max-height', 'none', 'important');
      panel.append(sheet);
      const panels = $$('[role="tabpanel"]', sheet), tabs = $$('[role="tab"]', sheet);
      for (let i = 0; i < panels.length; i++) {
        panels.forEach((p, k) => { p.hidden = k !== i; });
        tabs.forEach((t, k) => t.setAttribute('aria-selected', String(k === i)));
        tallest = Math.max(tallest, sheet.getBoundingClientRect().height);
      }
      sheet.remove();
    }
    measuredWidth = width;
    panel.style.setProperty('--ins-sheet-min-height', Math.ceil(tallest) + 'px');
  };
  const queueMeasure = () => {
    if (midWidth.matches && !measureQueued) { measureQueued = true; requestAnimationFrame(measureSheets); }
  };
  if ('ResizeObserver' in window) new ResizeObserver(() => {
    if (panel.getBoundingClientRect().width !== measuredWidth) queueMeasure();
  }).observe(panel);
  midWidth.addEventListener('change', queueMeasure);

  const focused = builds.findIndex(build => build.contains(document.activeElement));
  ins.classList.add('is-ready');
  const k = fromHash();
  if (k >= 0) touring = false;
  select(focused >= 0 ? focused : Math.max(k, 0), { swap: false });
  if (focused >= 0) {
    const target = document.activeElement;
    requestAnimationFrame(() => {
      if (target === document.activeElement) target?.scrollIntoView({ block: 'center', behavior: 'instant' });
    });
  } else if (k >= 0 && (!holdFocus || picks[k] === document.activeElement)) land(); // also a row pressed before this script came
  setTour(touring);
  if (document.fonts) document.fonts.ready.then(() => { fontsReady = true; placeLens(); placeTab(builds[cur]); adaptAll(); queueMeasure(); });
  else queueMeasure();
}
