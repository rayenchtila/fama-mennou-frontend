// Dates in the language of the interface. Several screens had the French locale written in ("fr-TN"), so an English or
// Arabic visitor read "01 déc." and, on one screen, "11:10 PM" next to it.
export const localeFor = lang => (lang === 'ar' ? 'ar-TN' : lang === 'en' ? 'en-GB' : 'fr-TN');

// formatDate('2026-12-01T10:00:00Z', 'en')            → "1 Dec 2026"
// formatDate(date, 'fr', { day: 'numeric', month: 'short' })
// Returns '' for a missing or invalid date, never "Invalid Date".
export function formatDate(date, lang = 'fr', options = { day: 'numeric', month: 'short', year: 'numeric' }) {
  if (!date) return '';
  const d = new Date(date);
  if (Number.isNaN(d.getTime())) return '';
  try { return new Intl.DateTimeFormat(localeFor(lang), options).format(d); }
  catch { return new Intl.DateTimeFormat('fr-TN', options).format(d); }
}
