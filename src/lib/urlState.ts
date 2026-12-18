// The dashboards keep their tab and filters in the address bar with history.replaceState, not
// pushState (switching a tab or a filter is not navigation, and a null state lets Next's router
// adopt the new URL as its own). replaceState fires no event, so whatever follows the location
// (the menu's highlighted entry) would not see the change: replaceUrl announces it.

/** The event replaceUrl fires on window after changing the address (useLocationSearch hears it). */
export const LOCATION_EVENT = "hcg:location";

/** Puts `url` in the address bar in place of the current entry (when it is not the address
 *  already), and says so either way: a same-page link the router has just followed changed the
 *  address without an event, and this is the moment the page has caught up with it. */
export function replaceUrl(url: URL): void {
  const path = `${url.pathname}${url.search}${url.hash}`;
  if (path !== `${window.location.pathname}${window.location.search}${window.location.hash}`) window.history.replaceState(null, "", path);
  window.dispatchEvent(new Event(LOCATION_EVENT));
}
