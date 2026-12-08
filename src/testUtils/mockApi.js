// Helpers for tests that render the real app against a pretend API. Test-only: nothing in src/ imports this file, so it
// is never part of the production bundle.

const parse = body => { try { return typeof body === 'string' ? JSON.parse(body) : body; } catch { return body; } };

// Replace fetch for the current test. `routes` are tried in order; the first whose `method` (optional) and `match`
// (RegExp or exact path) fit answers. `reply` is the JSON to send, or a function ({ path, method, body }) => JSON.
// An unmatched request gets 200 and [] — the same as the default in setupTests.js. Returns the recorded calls.
export function mockApi(routes = []) {
  const calls = [];
  global.fetch = (input, init = {}) => {
    const url = typeof input === 'string' ? input : input.url;
    const method = String(init.method || 'GET').toUpperCase();
    const path = url.replace(/^https?:\/\/[^/]+/, '');
    const body = parse(init.body);
    calls.push({ method, path, body });
    const hit = routes.find(r => (!r.method || r.method === method) && (r.match instanceof RegExp ? r.match.test(path) : r.match === path));
    const status = hit && hit.status != null ? hit.status : 200;
    const payload = hit ? (typeof hit.reply === 'function' ? hit.reply({ path, method, body }) : hit.reply) : [];
    const json = payload === undefined ? {} : payload;
    return Promise.resolve({
      ok: status < 400, status, headers: { get: () => 'application/json' },
      json: async () => json, text: async () => JSON.stringify(json),
    });
  };
  return { calls, callsTo: (re, method) => calls.filter(c => re.test(c.path) && (!method || c.method === method)) };
}

// Open the app at `path` (it uses BrowserRouter, which reads the address bar).
export const visit = path => window.history.pushState({}, '', path);

// A signed-in session, the way the app keeps it (AuthContext reads `fm_user` on start).
export const signIn = user => localStorage.setItem('fm_user', JSON.stringify(user));

export const CLIENT = {
  email: 'sami.client@example.com', name: 'Sami Ben Ali', role: 'client', region: 'Tunis', bio: 'We run a small shop.',
  photo: null, cinStatus: 'approved', cinVerified: true, isAdmin: false, skills: null, portfolio: [],
  availability: 'available', registeredAt: '2026-09-01T10:00:00Z',
};
