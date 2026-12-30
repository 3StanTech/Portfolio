interface Window {
  /** Reserves the folding panels' open height (inline script in Base.astro). */
  rvReserve?: () => void;
}
/** Chromium only: Save-Data and its change event. */
interface Navigator {
  readonly connection?: EventTarget & { readonly saveData?: boolean };
}
