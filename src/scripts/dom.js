// The element lookups every page script shares.

/** The first match, or null. @param {string} s @param {ParentNode} [el] */
export const $ = (s, el = document) => /** @type {HTMLElement | null} */ (el.querySelector(s));

/** Every match. @param {string} s @param {ParentNode} [el] */
export const $$ = (s, el = document) => /** @type {HTMLElement[]} */ ([...el.querySelectorAll(s)]);

/** A part the feature cannot work without: a renamed class fails here, by name. @param {string} s @param {ParentNode} [el] */
export const need = (s, el = document) => {
  const found = $(s, el);
  if (!found) throw new Error(`Missing ${s}`);
  return found;
};

/** The same for a part known by its id, which may hold characters a selector cannot ("2027-demo"). @param {string | null} id */
export const byId = (id) => {
  const found = document.getElementById(id ?? '');
  if (!found) throw new Error(`Missing #${id}`);
  return found;
};

/** The element an event started on, or null when it was not an element. @param {Event} e */
export const targetOf = (e) => (e.target instanceof Element ? e.target : null);

/** Whether `target` (an event's target or relatedTarget) is inside `el`. @param {Element} el @param {EventTarget | null} target */
export const inside = (el, target) => target instanceof Node && el.contains(target);
