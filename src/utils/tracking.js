// Audience measurement: Meta Pixel (which ads bring sign-ups) and Microsoft Clarity (how pages are used).
// Neither may load, or set a cookie, before the visitor presses "accept" in the cookie banner.

export const CONSENT_KEY = 'fm_cookie_consent';
const PIXEL_ID = '1844616453194652';
const CLARITY_ID = 'z4uesa3x7a';

let started = false;

const hasConsent = () => { try { return localStorage.getItem(CONSENT_KEY) === 'accepted'; } catch { return false; } };

// Meta's own loader, unchanged in effect: calls made before the script arrives are queued on window.fbq.
function startPixel() {
  if (window.fbq) return;
  const fbq = function (...args) { if (fbq.callMethod) fbq.callMethod(...args); else fbq.queue.push(args); };
  fbq.push = fbq; fbq.loaded = true; fbq.version = '2.0'; fbq.queue = [];
  window.fbq = fbq; window._fbq = window._fbq || fbq;
  const script = document.createElement('script');
  script.async = true;
  script.src = 'https://connect.facebook.net/en_US/fbevents.js';
  document.head.appendChild(script);
  window.fbq('init', PIXEL_ID);
  window.fbq('track', 'PageView');
}

// Safe to call at every start and again when the visitor accepts: it does nothing without consent, outside
// production, or a second time. What must never be recorded is masked where it is drawn (data-clarity-mask).
export function startTracking() {
  if (started || process.env.NODE_ENV !== 'production' || !hasConsent()) return false;
  started = true;
  startPixel();
  // fetched on demand, so a visitor who declines never downloads it
  import('@microsoft/clarity').then(m => m.default.init(CLARITY_ID)).catch(() => {});
  return true;
}
