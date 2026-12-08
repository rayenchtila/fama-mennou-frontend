// A link typed into a profile — "www.me.com", "me.com/work", "https://me.com" — turned into something every page can open.
//
// The form used to accept only a full "https://…" address (via `new URL`), so a person who typed the link the way they say
// it ("monsite.com") was told it was invalid and could not save their profile. Now a missing scheme is added ("https://")
// and only a value that is not a web address at all is refused ("javascript:…", "mailto:…", plain words). An empty value
// is valid: it clears the link.
//
// Returns { ok: true, value } — `value` is '' or the full address — or { ok: false }.
export function normalizeProfileLink(raw) {
  const text = String(raw ?? '').trim();
  if (!text) return { ok: true, value: '' };
  if (text.length > 300 || /\s/.test(text)) return { ok: false };

  let candidate;
  if (/^https?:\/\//i.test(text)) candidate = text;
  else if (/^\/\//.test(text)) candidate = `https:${text}`;
  // "host:8080/path" starts like a scheme but is an address; any other "word:" start (javascript:, data:, mailto:…) is not
  else if (/^[a-z][a-z0-9+.-]*:/i.test(text) && !/^[a-z0-9.-]+:\d+(\/|$)/i.test(text)) return { ok: false };
  else candidate = `https://${text}`;

  let url;
  try { url = new URL(candidate); } catch { return { ok: false }; }
  if (!['http:', 'https:'].includes(url.protocol)) return { ok: false };
  // "hello" is not a web address: a real one has a dot (monsite.com, www.monsite.tn)
  if (!url.hostname.includes('.')) return { ok: false };
  return { ok: true, value: candidate };
}
