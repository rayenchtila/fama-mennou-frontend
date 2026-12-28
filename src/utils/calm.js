// Animations run on every device. The system setting "reduce motion" is NOT followed on purpose: many Android phones
// switch it on by themselves (battery saver, developer options), and their owners saw a site where nothing moved.
// Whoever really wants stillness has the button in the footer: it is remembered on this device as <html data-calm>.
const KEY = 'fm_calm';

export const isCalm = () => typeof document !== 'undefined' && document.documentElement.hasAttribute('data-calm');

/** Before the first paint (index.js). */
export function readCalm() {
  let on = false;
  try { on = window.localStorage.getItem(KEY) === '1'; } catch { /* storage blocked: animations stay on */ }
  document.documentElement.toggleAttribute('data-calm', on);
}

export function setCalm(on) {
  try { if (on) window.localStorage.setItem(KEY, '1'); else window.localStorage.removeItem(KEY); } catch { /* this visit only */ }
  document.documentElement.toggleAttribute('data-calm', on);
}
