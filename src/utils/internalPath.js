// A notification (or any server-supplied link) may only take the visitor somewhere INSIDE this site.
// Returns the path when it is one, otherwise null.
//
//   "/projects?project=3"  → itself        "https://evil.example/x" → null      "//evil.example" → null
//   "/\evil.example"       → null          "/\n/evil.example"       → null      "javascript:…"   → null
//
// A path may not contain whitespace or control characters: browsers silently drop tabs and newlines when they
// resolve an address, so "/\n/evil.example" would otherwise open as the protocol-relative "//evil.example" in a new tab.
export function internalPath(link) {
  if (typeof link !== 'string') return null;
  // eslint-disable-next-line no-control-regex -- refusing control characters is exactly what this pattern is for
  return /^\/(?![/\\])[^\s\u0000-\u001f\u007f]*$/.test(link) ? link : null;
}
