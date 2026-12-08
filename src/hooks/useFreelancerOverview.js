import { useEffect, useState, useCallback } from 'react';

const API = process.env.REACT_APP_API_URL || 'https://famamennou-server.onrender.com/api';

// Per-mission payment lookups are made only for missions still running, newest first, and capped — the same pattern
// the client dashboard uses. A freelancer with more running missions sees the first ones' payment state here.
export const RUNNING_CAP = 12;

const enc = encodeURIComponent;
const asArray = v => (Array.isArray(v) ? v : []);
const getJSON = url => fetch(url).then(r => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))));
const wait = ms => new Promise(res => setTimeout(res, ms));

// Everything the freelancer overview, missions and (partly) earnings screens need — existing endpoints only:
//   GET /projects/assigned/:email           missions (projects this freelancer was accepted on)
//   GET /proposals/mine?email=              the applications this freelancer sent (with the project's own budget)
//   GET /messages/conversations/:email      conversations with an unread count
//   GET /wallets/me?email=                  balance
//   GET /wallets/transactions?email=        credited money, one row per project/course (PROJ-<id> …), already net of commission
//   GET /project-payments/project/:id       payment state of one running mission (freelancers are a party to it)
// The missions request decides success; everything else degrades to "none"/null on its own.
export default function useFreelancerOverview(email) {
  const [data, setData] = useState({
    status: 'loading', missions: [], proposals: [], conversations: [], wallet: null, transactions: [], payments: {}, capped: false,
  });
  const [tick, setTick] = useState(0);
  const reload = useCallback(() => setTick(n => n + 1), []);

  useEffect(() => {
    if (!email) return undefined;
    let cancelled = false;

    (async () => {
      const key = enc(email);
      const side = Promise.all([
        getJSON(`${API}/proposals/mine?email=${key}`).then(asArray).catch(() => []),
        getJSON(`${API}/messages/conversations/${key}`).then(asArray).catch(() => []),
        getJSON(`${API}/wallets/me?email=${key}`).catch(() => null),
        getJSON(`${API}/wallets/transactions?email=${key}`).then(asArray).catch(() => []),
      ]);

      let missions = null;
      try { missions = asArray(await getJSON(`${API}/projects/assigned/${key}`)); }
      catch {
        await wait(1500);                                         // a cold server often fails the first request
        try { missions = asArray(await getJSON(`${API}/projects/assigned/${key}`)); } catch { missions = null; }
      }
      if (cancelled) return;
      if (missions === null) { setData(d => ({ ...d, status: d.missions.length ? 'ready' : 'error' })); return; }

      const running = missions.filter(m => m.status === 'in_progress');
      const tracked = running.slice(0, RUNNING_CAP);
      const payments = {};
      await Promise.all(tracked.map(async m => {
        payments[m.id] = await getJSON(`${API}/project-payments/project/${m.id}`).then(asArray).catch(() => []);
      }));
      const [proposals, conversations, wallet, transactions] = await side;
      if (cancelled) return;
      setData({ status: 'ready', missions, proposals, conversations, wallet, transactions, payments, capped: running.length > tracked.length });
    })();

    return () => { cancelled = true; };
  }, [email, tick]);

  return { ...data, reload };
}
