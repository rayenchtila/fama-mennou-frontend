import { useEffect, useState, useCallback } from 'react';

const API = process.env.REACT_APP_API_URL || 'https://famamennou-server.onrender.com/api';

// Per-project requests (proposals, payments) are made only for projects that are still running, newest
// first, and capped — the same per-project pattern the My Projects page uses. A client with more active
// projects than this sees the first ones here and the rest on /projects ("capped" tells the screen).
export const ACTIVE_CAP = 12;

const enc = encodeURIComponent;
const asArray = v => (Array.isArray(v) ? v : []);
const getJSON = url => fetch(url).then(r => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))));
const wait = ms => new Promise(res => setTimeout(res, ms));

// Everything the client overview needs, from endpoints that already exist:
//   GET /projects/:email                 the client's projects (plain array when no ?page)
//   GET /proposals/project/:id           proposals for one project
//   GET /project-payments/project/:id    payment proofs for one project, newest first
//   GET /messages/conversations/:email   conversations with an unread count
// The projects request decides success; conversations / proposals / payments degrade to "none" on their own.
export default function useClientOverview(email) {
  const [data, setData] = useState({
    status: 'loading', projects: [], proposals: {}, payments: {}, conversations: [], capped: false,
  });
  const [tick, setTick] = useState(0);
  const reload = useCallback(() => setTick(n => n + 1), []);

  useEffect(() => {
    if (!email) return undefined;
    let cancelled = false;

    (async () => {
      const key = enc(email);
      const convPromise = getJSON(`${API}/messages/conversations/${key}`).then(asArray).catch(() => []);

      let projects = null;
      try { projects = asArray(await getJSON(`${API}/projects/${key}`)); }
      catch {
        // a cold server often fails the first request — one retry, like the My Projects page
        await wait(1500);
        try { projects = asArray(await getJSON(`${API}/projects/${key}`)); } catch { projects = null; }
      }
      if (cancelled) return;
      if (projects === null) {
        setData(d => ({ ...d, status: d.projects.length ? 'ready' : 'error' }));
        return;
      }

      const active = projects.filter(p => p.status !== 'completed');
      const tracked = active.slice(0, ACTIVE_CAP);
      const proposals = {};
      const payments = {};
      await Promise.all(tracked.map(async p => {
        const [props, pays] = await Promise.all([
          getJSON(`${API}/proposals/project/${p.id}`).then(asArray).catch(() => []),
          p.freelancer_email ? getJSON(`${API}/project-payments/project/${p.id}`).then(asArray).catch(() => []) : [],
        ]);
        // one row per proposal id, whatever the response held
        const seen = new Set();
        proposals[p.id] = props.filter(pr => (seen.has(pr.id) ? false : (seen.add(pr.id), true)));
        payments[p.id] = pays;
      }));
      const conversations = await convPromise;
      if (cancelled) return;
      setData({ status: 'ready', projects, proposals, payments, conversations, capped: active.length > tracked.length });
    })();

    return () => { cancelled = true; };
  }, [email, tick]);

  return { ...data, reload };
}
