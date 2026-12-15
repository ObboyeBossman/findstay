/** Smoothly scrolls the active browser viewport back to the top of the page. */
export function scrollPageToTop(): void {
  const originY = 0;
  window.scrollTo({ top: originY, behavior: 'smooth' });
}
