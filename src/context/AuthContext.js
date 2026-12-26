// src/context/AuthContext.jsx
import { createContext, useContext, useState, useEffect, useCallback, useRef } from "react";
import { tokenStore } from "../lib/tokenStore";
import { normalizeUser, safeParseJson } from "../utils/normalizeUser";

const AuthContext = createContext(null);
const API = process.env.REACT_APP_API_URL || "https://api.famamennou.tn/api";

export function AuthProvider({ children }) {
  // ── Clean up old localStorage keys from pre-backend version ──
  localStorage.removeItem("fm_accounts");
  localStorage.removeItem("fm_notifications");
  localStorage.removeItem("fm_reviews");
  localStorage.removeItem("admin_courses_cache");

  // Access token in memory ref + module-level tokenStore (for the fetch interceptor)
  const accessTokenRef = useRef(null);

  function storeToken(t) {
    accessTokenRef.current = t;
    tokenStore.set(t);
  }
  function clearToken() {
    accessTokenRef.current = null;
    tokenStore.clear();
  }

  const [user, setUser] = useState(() => {
    try {
      const raw = localStorage.getItem("fm_user");
      return raw ? JSON.parse(raw) : null;
    } catch { return null; }
  });
  // Kept in memory only: for an admin this is every member's data, and it used to stay on the computer after logout.
  const [accounts, setAccounts] = useState({});
  // True once fetchAccounts has resolved at least once this session, or if a
  // cached list already exists — lets admin UI distinguish "still loading"
  // from "genuinely zero users" instead of flashing 0/0/0 on first mount.
  const [accountsLoaded, setAccountsLoaded] = useState(false);
  const [notifications, setNotifications] = useState([]);

  // ── Persist logged-in user in localStorage (session only) ──
  useEffect(() => {
    // identity data has no business in the browser's storage, where any script or anyone at this computer reads it
    if (user) { const { password, cin, cinFront, cinBack, dob, ...safe } = user; localStorage.setItem("fm_user", JSON.stringify(safe)); }
    else localStorage.removeItem("fm_user");
  }, [user]);

  // ── Auth fetch helper — adds Authorization header when token is present ──
  const authFetch = useCallback((url, options = {}) => {
    const token = accessTokenRef.current;
    const headers = { ...(options.headers || {}) };
    if (token) headers['Authorization'] = `Bearer ${token}`;
    return fetch(url, { ...options, headers, credentials: 'include' });
  }, []);

  // ── Refresh access token using the httpOnly refresh cookie ──
  // Also adopts the fresh user object the endpoint now returns alongside the
  // token — this is what lets the verify-email auto-login flow (which lands
  // on the frontend with only the refresh cookie set, no user data yet)
  // turn that cookie into a full session with a single call.
  // Timestamp of the last successful refresh, used to decide whether a token
  // is actually stale before spending a network+database round trip on it.
  const lastRefreshAtRef = useRef(0);

  const refreshAccessToken = useCallback(async () => {
    // Stamped on every ATTEMPT, not just success: a failed refresh (expired or
    // missing cookie) must back off to the normal cadence rather than have the
    // staleness check re-fire it every minute.
    lastRefreshAtRef.current = Date.now();
    try {
      const res  = await fetch(`${API}/auth/refresh`, { method: 'POST', credentials: 'include' });
      const data = await res.json();
      if (data.accessToken) {
        storeToken(data.accessToken);
        if (data.user) setUser(normalizeUser(data.user));
        return data.accessToken;
      }
    } catch {}
    return null;
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // On mount: restore token from httpOnly cookie if user is in localStorage
  // This handles page refresh — token is in-memory and lost on refresh,
  // but the 7-day httpOnly cookie survives and can re-issue a new access token.
  //
  // refreshAccessToken() swallows its own failures and resolves anyway (see
  // its catch block), so a single transient failure here — a mobile network
  // blip, a cold Neon wake-up, anything — used to fall straight through into
  // fetchAccounts() with no access token ever having been set. That silently
  // seeds this whole session's users/accounts state from GET /users/public
  // instead of the real GET /users, for the rest of the page load — for an
  // admin specifically, that's a real, visible bug: the public payload never
  // includes cin_status, so normalizeUser's fallback guesses a status from
  // cin_verified alone, and a REJECTED user has cin_verified=false exactly
  // like a genuinely-pending one — so every rejected freelancer or client
  // silently displays as "pending" on the admin dashboard until a fresh
  // token eventually gets fetched some other way. One retry after a short
  // delay closes that window without masking a real, persistent auth
  // failure (a second consecutive failure still falls through as before).
  useEffect(() => {
    if (user) {
      (async () => {
        let token = await refreshAccessToken();
        if (!token) {
          await new Promise(r => setTimeout(r, 1500));
          token = await refreshAccessToken();
        }
        fetchAccounts();
        // The page's first fetchNotifications() went out before this token was back, and the API answers a
        // request with no token with an empty list and a 200 — so nothing retried it, and a signed-in admin
        // (or user) saw no notification at all until the 5-minute poll. Ask again now that the token is here.
        fetchNotifications();
      })();
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Keep the 15-minute access token alive, without waking the database on a
  // blind timer.
  //
  // This used to be an unconditional `setInterval(refreshAccessToken, 13min)`,
  // which fired for every open tab forever — visible or not, idle or not. It
  // was the single largest source of database writes: POST /refresh accounted
  // for 1,131 of 1,800 audit-log rows in 24h (63%), each call costing two
  // SELECTs plus an INSERT, and re-waking a suspended Neon compute every 13
  // minutes per tab.
  //
  // Now the timer only *checks a local timestamp* — no network, no database —
  // and issues a real refresh only when the token is genuinely near expiry
  // AND the tab is visible. A hidden/backgrounded tab performs zero work; it
  // re-syncs the moment the user returns to it.
  //
  // Reliability is unchanged for anyone actually using the app:
  //   • a visible tab still refreshes at 13 min, before the 15-min expiry;
  //   • returning to a stale tab refreshes immediately on focus;
  //   • and src/lib/fetchInterceptor.js still transparently refreshes+retries
  //     on any 401, which is the ultimate backstop.
  useEffect(() => {
    if (!user) return;

    const REFRESH_AFTER_MS = 13 * 60 * 1000; // access token lives 15 min
    const CHECK_EVERY_MS   = 60 * 1000;      // local timestamp check only

    const refreshIfStaleAndVisible = () => {
      if (document.visibilityState !== 'visible') return;
      if (Date.now() - lastRefreshAtRef.current < REFRESH_AFTER_MS) return;
      refreshAccessToken();
    };

    const id = setInterval(refreshIfStaleAndVisible, CHECK_EVERY_MS);
    document.addEventListener('visibilitychange', refreshIfStaleAndVisible);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', refreshIfStaleAndVisible);
    };
  }, [user?.email, refreshAccessToken]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Load users ──
  // If a valid admin token exists → /users (full data incl. cin_status, registered_at…)
  // Otherwise → /users/public (safe public fields only)
  //
  // A transient failure (429 rate-limit, or a slow/failed request right as
  // Neon wakes from an idle suspend) returns a non-array error body, e.g.
  // {error:"..."}. Previously that silently produced an EMPTY accounts map
  // with no retry — every freelancer/client listing site-wide would then
  // show "no results" instead of real data for the rest of the session,
  // since nothing ever re-triggers this fetch. Retry once before giving up,
  // and never overwrite already-loaded real data with an empty result.
  const fetchAccountsAttempt = useCallback(async () => {
    let rows = null;
    let trustCin = false;
    if (accessTokenRef.current) {
      const r = await authFetch(`${API}/users`);
      if (r.ok) { rows = await r.json(); trustCin = true; }
    }
    if (!rows) {
      const r = await fetch(`${API}/users/public`);
      rows = await r.json();
    }
    return { rows, trustCin };
  }, [authFetch]);

  const fetchAccounts = useCallback(async () => {
    try {
      let { rows, trustCin } = await fetchAccountsAttempt();
      if (!Array.isArray(rows)) {
        await new Promise(res => setTimeout(res, 2000));
        ({ rows, trustCin } = await fetchAccountsAttempt());
      }
      if (!Array.isArray(rows)) {
        // Still no real data after the retry — leave whatever was already
        // loaded (possibly nothing, on a first-ever load) rather than
        // wiping known-good data to empty.
        return;
      }
      const map = {};
      rows.forEach(r => { if (r?.email) map[r.email.toLowerCase()] = normalizeUser(r, trustCin); });
      setAccounts(map);
    } catch (e) { console.error("fetchAccounts error:", e); }
    finally { setAccountsLoaded(true); }
  }, [fetchAccountsAttempt]);

  // The latest request wins: an older answer (the empty list a tokenless first call gets) must never land
  // on top of the real one. Resolves with the list it stored, or null when it stored nothing.
  const notifRequestRef = useRef(0);
  const fetchNotifications = useCallback(async () => {
    const mine = ++notifRequestRef.current;
    try {
      const res = await fetch(`${API}/notifications`);
      const rows = await res.json();
      if (mine !== notifRequestRef.current) return null;
      const list = rows.map(n => ({
        id: n.id,
        type: n.type,
        kind: n.kind,
        title: n.title,
        message: n.message,
        email: n.email,
        name: n.name,
        read: n.read,
        createdAt: n.created_at,
        // Where the notification leads (the API stores it; the panel opens it). Null when it has none.
        link: n.link || null,
      }));
      setNotifications(list);
      return list;
    } catch { return null; }
  }, []);

  useEffect(() => {
    // Non-logged-in users get the public list immediately (no token needed).
    // Logged-in users get their data via refreshAccessToken().then(fetchAccounts)
    // which always runs with the correct token — calling fetchAccounts here too
    // would race and potentially overwrite correct admin data with /users/public data.
    if (!user) fetchAccounts();
    fetchNotifications();
  }, [fetchAccounts, fetchNotifications]); // eslint-disable-line react-hooks/exhaustive-deps

  // Poll notifications every 5 min as a background fallback (Socket.io is the primary path)
  useEffect(() => {
    const id = setInterval(fetchNotifications, 5 * 60 * 1000);
    return () => clearInterval(id);
  }, [fetchNotifications]);

  // ── Ping last_seen so other users see online status ──
  // Was every 60s unconditionally — that alone was enough to keep Neon's
  // compute permanently awake for as long as any tab stayed open, since 60s
  // is far shorter than any realistic idle-suspend window. Now every 5min,
  // and only while the tab is actually visible (a backgrounded/minimized
  // tab has no reason to keep reporting "online").
  useEffect(() => {
    if (!user || user.isAdmin) return;
    const ping = () => {
      if (document.visibilityState !== 'visible') return;
      fetch(`${API}/users/${encodeURIComponent(user.email)}/ping`, { method: 'PATCH' }).catch(() => {});
    };
    ping();
    const id = setInterval(ping, 5 * 60000);
    document.addEventListener('visibilitychange', ping);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', ping);
    };
  }, [user?.email]); // eslint-disable-line react-hooks/exhaustive-deps

  // What this person saved from their own profile screens in the last couple of minutes, field by field. The directory
  // list can be OLDER than a save (a request that left before the save and answered after it); without this, such a
  // late answer put the previous photo / bio / link back on screen as if the save had been undone.
  const ownSavesRef = useRef({});
  const OWN_SAVE_TRUST_MS = 2 * 60 * 1000;

  // ── Keep logged-in user in sync when admin updates their account ──
  useEffect(() => {
    if (!user || user.isAdmin) return;
    const account = accounts[user.email?.toLowerCase()];
    if (!account) return;
    // account.cinStatus is a guess derived from cin_verified when it came from the
    // public (unauthenticated) users list, which doesn't carry real verification data —
    // never let that clobber the trustworthy cinStatus we already have (from login or
    // an admin-sourced fetch).
    const patch = {};
    if (account._cinTrusted) {
      if (account.cinStatus !== user.cinStatus) patch.cinStatus = account.cinStatus;
      if (account.cinRejectionReason !== user.cinRejectionReason) patch.cinRejectionReason = account.cinRejectionReason;
      if (account.cinApprovalReason !== user.cinApprovalReason) patch.cinApprovalReason = account.cinApprovalReason;
    }
    const recentlySaved = field => {
      const s = ownSavesRef.current[field];
      return !!s && Date.now() - s.at < OWN_SAVE_TRUST_MS;
    };
    for (const field of ['photo', 'skills', 'bio', 'portfolio', 'statusSeen', 'title', 'portfolio_url', 'hourly_rate', 'availability']) {
      if (account[field] !== user[field] && !recentlySaved(field)) patch[field] = account[field];
    }
    if (Object.keys(patch).length > 0) setUser({ ...user, ...patch });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accounts]);

  async function register(userData) {
    try {
      const regRes = await fetch(`${API}/auth/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email:    userData.email.toLowerCase(),
          password: userData.password,
          name:     userData.name,
          role:     userData.role,
          dob:      userData.dob,
          region:   userData.region,
          gender:   userData.gender ?? null,
          skills:   userData.skills || null,
          // Proof that this address was verified with the e-mailed code (see Authmodal.js).
          emailProof: userData.emailProof || undefined,
          // A freelancer's identity document: one of four kinds, one or two photos. There is no bio
          // at sign-up any more — it is written later, from the profile page.
          idDocType: userData.idDocType || undefined,
          idFront:   userData.idFront   || undefined,
          idBack:    userData.idBack    || undefined,
        }),
      });
      const regData = await regRes.json().catch(() => ({}));

      // Registration actually failed (e.g. emailTaken, validation, serverError) —
      // surface this to the caller instead of silently treating it as success.
      // `details` carries which field the server objected to (name, date of birth…).
      if (!regRes.ok || regData.error) {
        return { error: regData.error || "serverError", details: regData.details };
      }

      // Signing up never signs the person in — in any environment. They are taken to the log-in
      // page (Authmodal.js), where they log in with the e-mail and password they just chose.

      // The admin is told about a new freelancer by the server itself (POST /auth/register writes the
      // admin notification). The browser used to post one too, anonymously — an open door that let anyone
      // write into the admin feed or into another user's live notifications — so it no longer does.

      fetchAccounts();
      return { success: true };
    } catch (e) {
      console.error("register error", e);
      return { error: "networkError" };
    }
  }

  function getOrCreateDeviceId() {
    let id = localStorage.getItem('fm_device_id');
    if (!id) {
      id = crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2) + Date.now().toString(36);
      localStorage.setItem('fm_device_id', id);
    }
    return id;
  }

  async function login(email, password, totpCode, captchaToken, role, selectionToken) {
    const deviceId = getOrCreateDeviceId();

    try {
      const res = await fetch(`${API}/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ email: email.toLowerCase(), password, deviceId, totpCode, captchaToken, role: role || undefined, selectionToken: selectionToken || undefined }),
      });
      const data = await res.json();
      if (data.error) return { error: data.error, minutesLeft: data.minutesLeft };

      // Multiple accounts — user must pick a role
      if (data.requiresRoleSelect) {
        return { requiresRoleSelect: true, roles: data.roles, selectionToken: data.selectionToken };
      }

      // 2FA required — return pendingToken for TOTP step
      if (data.requiresTOTP) {
        return { requiresTOTP: true, pendingToken: data.pendingToken };
      }

      // New device — approval required
      if (data.status === 'pending_approval') {
        return {
          pending: true,
          attemptId: data.attemptId,
          device: data.device,
          message: data.message,
          riskScore: data.riskScore,
        };
      }

      if (data.accessToken) storeToken(data.accessToken);
      const loggedUser = normalizeUser(data.user);
      setUser(loggedUser);
      fetchAccounts();
      return { success: true, user: loggedUser };
    } catch {
      return { error: "serverError" };
    }
  }

  // Complete 2FA login with pendingToken + TOTP code
  async function verifyTOTP(pendingToken, totpCode) {
    try {
      const res = await fetch(`${API}/auth/verify-totp`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ pendingToken, totpCode }),
      });
      const data = await res.json();
      if (data.error) return { error: data.error };
      if (data.accessToken) storeToken(data.accessToken);
      const loggedUser = normalizeUser(data.user);
      setUser(loggedUser);
      fetchAccounts();
      return { success: true, user: loggedUser };
    } catch {
      return { error: "serverError" };
    }
  }

  function loginWithUserData(rawUser, accessToken) {
    if (accessToken) storeToken(accessToken);
    const loggedUser = normalizeUser(rawUser);
    setUser(loggedUser);
    fetchAccounts();
    return loggedUser;
  }

  function logout() {
    const email = user?.email || null;
    fetch(`${API}/auth/logout`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ email }),
    }).catch(() => {});
    clearToken();
    setUser(null);
    setAccounts({});
    setNotifications([]);
    fetchAccounts(); // the token is gone: this loads what a visitor may see
    try { sessionStorage.removeItem('admin_courses_cache'); } catch {}
  }

  const users = Object.values(accounts);

  // Saves changes to an account. Answers { success: true } or { error, code, field, status }.
  //
  // The save no longer depends on the directory list: it used to answer "notFound" (and send nothing) whenever the
  // account was not in `accounts` — before that list had loaded, after a request for it had been refused, or for an
  // account the public list does not carry — so a person editing their OWN profile could be told it did not exist.
  // The server is the one that knows; it answers 404 when there really is no such account.
  async function updateUser(email, patch) {
    const key = String(email || '').toLowerCase();
    if (!key) return { error: "notFound", status: 404 };
    const account = accounts[key] || null;
    const isSelf = !!user && String(user.email || '').toLowerCase() === key;

    const extra = (patch.cinStatus === "approved" || patch.cinStatus === "rejected")
      ? { statusSeen: false }
      : {};

    const dbPatch = {};
    if (patch.cinStatus          !== undefined) dbPatch.cin_status           = patch.cinStatus;
    if (patch.cinRejectionReason !== undefined) dbPatch.cin_rejection_reason = patch.cinRejectionReason;
    if (patch.cinApprovalReason  !== undefined) dbPatch.cin_approval_reason  = patch.cinApprovalReason;
    if (patch.cinVerified        !== undefined) dbPatch.cin_verified         = patch.cinVerified;
    if (patch.statusSeen         !== undefined) dbPatch.status_seen          = patch.statusSeen;
    if (patch.photo              !== undefined) dbPatch.photo                = patch.photo;
    if (patch.skills             !== undefined) dbPatch.skills               = patch.skills;
    if (patch.bio                !== undefined) dbPatch.bio                  = patch.bio;
    if (patch.portfolio_url      !== undefined) dbPatch.portfolio_url        = patch.portfolio_url;
    if (patch.hourly_rate        !== undefined) dbPatch.hourly_rate          = patch.hourly_rate;
    if (patch.title              !== undefined) dbPatch.title                = patch.title;
    if (patch.portfolio          !== undefined) dbPatch.portfolio            = patch.portfolio;
    if (patch.name               !== undefined) dbPatch.name                 = patch.name;
    if (patch.region             !== undefined) dbPatch.region               = patch.region;
    if (patch.gender             !== undefined) dbPatch.gender               = patch.gender;
    if (patch.dob                !== undefined) dbPatch.dob                  = patch.dob;
    if (patch.availability       !== undefined) dbPatch.availability         = patch.availability;
    if (patch.company            !== undefined) dbPatch.company              = patch.company;
    if (extra.statusSeen         !== undefined) dbPatch.status_seen          = extra.statusSeen;

    try {
      const res = await authFetch(`${API}/users/${encodeURIComponent(key)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(dbPatch),
      });

      if (!res.ok) {
        let message = `HTTP ${res.status}`;
        let field;
        let code;
        try {
          const errBody = await res.json();
          // A validation failure names the field and a stable code ("dobTooYoung", "nameNeedsTwoWords"…)
          // so the form can say what is wrong instead of a generic "validation_error".
          const first = errBody.details?.[0];
          field = first?.field;
          code = errBody.error;
          message = first?.message || errBody.message || errBody.error || message;
        } catch {}
        console.error("updateUser failed:", message);
        // `status` and `code` let the screen tell "too many requests", "session expired" and "no such account" apart
        return { error: message, code, field, status: res.status };
      }

      // What the server says it stored (a trimmed bio, a tidied name…) wins over what was sent.
      let stored = null;
      try { stored = (await res.json())?.user || null; } catch {}
      const confirmed = { ...patch, ...extra };
      if (stored) {
        for (const col of ['name', 'photo', 'bio', 'portfolio_url', 'hourly_rate', 'title', 'region', 'gender', 'dob', 'availability', 'company']) {
          if (col in dbPatch && stored[col] !== undefined) confirmed[col] = stored[col];
        }
        if ('skills' in dbPatch && stored.skills !== undefined) confirmed.skills = safeParseJson(stored.skills, null);
        if ('portfolio' in dbPatch && stored.portfolio !== undefined) confirmed.portfolio = safeParseJson(stored.portfolio, []);
      }

      // Only reflect the change locally once the server has confirmed the save —
      // an optimistic update here would let a silently-failed save (expired token,
      // 500, etc.) look like it succeeded with no indication to the caller.
      if (account) setAccounts(prev => ({ ...prev, [key]: { ...(prev[key] || account), ...confirmed } }));
      if (isSelf) {
        // the signed-in person's own copy is updated here, directly — not only through the directory list
        const at = Date.now();
        for (const field of Object.keys(confirmed)) ownSavesRef.current[field] = { at };
        setUser(prev => (prev && String(prev.email || '').toLowerCase() === key ? { ...prev, ...confirmed } : prev));
      }

      if (patch.cinStatus === "approved") {
        addNotification({
          type:    "user",
          kind:    "approved",
          title:   "Compte approuvé ✅",
          message: patch.cinApprovalReason || "Votre vérification a été acceptée.",
          email:   key,
          name:    account?.name,
        });
      } else if (patch.cinStatus === "rejected") {
        addNotification({
          type:    "user",
          kind:    "rejected",
          title:   "Compte refusé ❌",
          message: patch.cinRejectionReason || "Votre vérification n'a pas été acceptée.",
          email:   key,
          name:    account?.name,
        });
      }
      return { success: true };
    } catch (e) {
      console.error("updateUser error", e);
      return { error: e.message || "networkError", code: "networkError" };
    }
  }

  async function deleteUser(email) {
    const key = email.toLowerCase();
    try {
      await fetch(`${API}/users/${encodeURIComponent(key)}`, { method: "DELETE" });
      await fetchAccounts();
    } catch (e) {
      console.error("deleteUser error", e);
    }
  }

  // ── Notification helpers ──────────────────────────────────────────────────

  async function addNotification(notif) {
    try {
      await fetch(`${API}/notifications`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(notif),
      });
      await fetchNotifications();
    } catch {}
  }

  function getAdminNotifications() {
    return notifications.filter(n => n.type === "admin");
  }

  function getUserNotifications(email) {
    return notifications.filter(n => n.type === "user" && n.email === email?.toLowerCase());
  }

  async function markNotificationRead(id) {
    try {
      await fetch(`${API}/notifications/${id}/read`, { method: "PATCH" });
      setNotifications(prev => prev.map(n => n.id === id ? { ...n, read: true } : n));
    } catch {}
  }

  async function markAllNotificationsRead(targetType, email) {
    try {
      if (targetType === "admin") {
        // One request for the whole admin feed: a long backlog is hundreds of rows, and one PATCH each
        // would run into the API's write limit half-way. Nothing is shown as read if the server refused.
        const res = await fetch(`${API}/notifications/admin/read-all`, { method: "PATCH" });
        if (!res.ok) return;
      } else {
        const targets = notifications.filter(n => n.type === "user" && n.email === email?.toLowerCase() && !n.read);
        await Promise.all(targets.map(n => fetch(`${API}/notifications/${n.id}/read`, { method: "PATCH" })));
      }
      setNotifications(prev => prev.map(n => {
        if (targetType === "admin" && n.type === "admin") return { ...n, read: true };
        if (targetType === "user" && n.type === "user" && n.email === email?.toLowerCase()) return { ...n, read: true };
        return n;
      }));
    } catch {}
  }

  async function clearNotifications(targetType, email) {
    try {
      const url = targetType === "admin"
        ? `${API}/notifications?type=admin`
        : `${API}/notifications?type=user&email=${encodeURIComponent(email)}`;
      await fetch(url, { method: "DELETE" });
      await fetchNotifications();
    } catch {}
  }

  // Resolve any email to the user's full name — falls back to email if not found or name is empty.
  // Use this everywhere instead of displaying raw emails.
  const resolveEmail = (email) => {
    if (!email) return '—';
    const acc = accounts[email.toLowerCase()];
    return (acc?.name && acc.name.trim()) ? acc.name.trim() : '—';
  };

  return (
    <AuthContext.Provider value={{
      user, accounts, accountsLoaded, users, register, login, loginWithUserData, logout, updateUser, deleteUser,
      verifyTOTP,
      authFetch,
      refreshAccessToken,
      fetchAccounts,
      notifications,
      getAdminNotifications,
      getUserNotifications,
      markNotificationRead,
      markAllNotificationsRead,
      clearNotifications,
      addNotification,
      fetchAccounts,
      fetchNotifications,
      resolveEmail,
    }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() { return useContext(AuthContext); }
