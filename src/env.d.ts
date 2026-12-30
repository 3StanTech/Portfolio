interface Window {
  /** Reserves the folding panels' open height (inline script in Base.astro). */
  rvReserve?: () => void;
  /** Reserves the tallest project sheet's height (inline script in ProjectInspector.astro). */
  insReserve?: () => void;
}
/** Chromium only: Save-Data and its change event. */
interface Navigator {
  readonly connection?: EventTarget & { readonly saveData?: boolean };
}
