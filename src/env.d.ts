interface Window {
  /** Reserves the folding panels' open height (inline script in Base.astro). */
  rvReserve?: () => void;
  /** Keeps the browser from going to the address's fragment once the visitor has read on (inline script in Base.astro). */
  keepAddress?: () => void;
  /** Reserves the tallest project sheet's height (inline script in ProjectInspector.astro). */
  insReserve?: () => void;
  /** Resolves a project fragment before and after enhancement. */
  insTarget?: () => HTMLElement | null;
  /** Last mouse position on Projects, including before the controls load. */
  insMouse?: { x: number; y: number };
}
/** Chromium only: Save-Data and its change event. */
interface Navigator {
  readonly connection?: EventTarget & { readonly saveData?: boolean };
}
