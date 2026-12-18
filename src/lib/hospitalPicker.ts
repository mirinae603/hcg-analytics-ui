// Where the hospital picker sits (DESIGN.md "Filter strip and chips": on the Other analytics pages
// it is a chip in the page's own filter strip). A page frame that places it claims it, and so does a
// page the hospital does not change (Admin); while any claim is held the app header leaves its own
// copy out, so the picker is never on screen twice, nor where moving it moves no figure. Pages not
// yet on a shell claim nothing and keep the header's picker.
//
// Pure (no React): AppHeader reads it with useSyncExternalStore, and tests/dashboard/hospitalPicker
// checks it.

let claims = 0;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());

/** Takes the picker off the header until the returned release is called (once; later calls do
 *  nothing, so a release in a cleanup that runs twice cannot free another page's claim). */
export function claimHospitalPicker(): () => void {
  claims += 1;
  notify();
  let held = true;
  return () => {
    if (!held) return;
    held = false;
    claims -= 1;
    notify();
  };
}

/** Whether a page holds the picker, so the header must not draw it. */
export const hospitalPickerClaimed = (): boolean => claims > 0;

/** Calls `listener` whenever that changes; returns the unsubscribe. */
export function subscribeHospitalPicker(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
