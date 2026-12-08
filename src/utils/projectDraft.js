// The project a visitor writes on the home page before they have an account.
//
// The draft lives on their own device (localStorage) so a reload, or the Google pop-up, never costs them what they typed;
// it goes to the server only once a CLIENT is signed in, and only after they pressed "Publish". Pressing Publish while signed
// out leaves a short-lived "intent" (sessionStorage — it dies with the tab): the log-in / sign-up that follows then publishes
// the draft, and closing the dialog without signing in withdraws the intent, so a later, unrelated log-in never publishes
// anything by surprise.

const DRAFT_KEY = 'fm_project_draft';
const INTENT_KEY = 'fm_project_publish_intent';
const INTENT_MAX_AGE_MS = 15 * 60 * 1000;

export const EMPTY_DRAFT = { title: '', description: '', budget: '', experience: '', period: '' };
// What the server accepts (see PROJECT_FIELD_LIMITS in the API): a longer value would be refused as invalid.
export const DRAFT_LIMITS = { title: 200, description: 5000 };

const readJson = (store, key) => { try { return JSON.parse(store.getItem(key)); } catch { return null; } };

export function loadDraft() {
  const raw = readJson(localStorage, DRAFT_KEY);
  const draft = { ...EMPTY_DRAFT };
  if (raw && typeof raw === 'object') for (const k of Object.keys(EMPTY_DRAFT)) if (typeof raw[k] === 'string') draft[k] = raw[k];
  return draft;
}

export function saveDraft(draft) {
  try {
    const empty = Object.keys(EMPTY_DRAFT).every(k => !String(draft[k] || '').trim());
    if (empty) localStorage.removeItem(DRAFT_KEY);
    else localStorage.setItem(DRAFT_KEY, JSON.stringify(Object.fromEntries(Object.keys(EMPTY_DRAFT).map(k => [k, String(draft[k] || '')]))));
  } catch { /* storage blocked or full: the form still works, it just is not kept */ }
}

export function clearDraft() { try { localStorage.removeItem(DRAFT_KEY); } catch { /* nothing to clear */ } }

// Title, description, a budget above zero, the experience level and the period are all required — the same as the
// project dialog (ProjectFormModal) a signed-in client already uses.
export function validateDraft(draft) {
  const errors = {};
  if (!String(draft.title || '').trim()) errors.title = 'required';
  if (!String(draft.description || '').trim()) errors.description = 'required';
  const budget = Number(draft.budget);
  if (String(draft.budget ?? '').trim() === '' || !Number.isFinite(budget) || budget <= 0) errors.budget = 'required';
  if (!String(draft.experience || '').trim()) errors.experience = 'required';
  if (!String(draft.period || '').trim()) errors.period = 'required';
  return errors;
}

// The same body the project dialog sends (the server takes the client from the signed-in session, not from the body).
export function projectPayload(draft) {
  return {
    title: String(draft.title).trim().slice(0, DRAFT_LIMITS.title),
    description: String(draft.description).trim().slice(0, DRAFT_LIMITS.description),
    budget: String(Math.round(Number(draft.budget))),
    experience: draft.experience || '',
    period: draft.period || '',
    keywords: '',
  };
}

export function requestPublish() { try { sessionStorage.setItem(INTENT_KEY, String(Date.now())); } catch { /* private mode */ } }
export function cancelPublish() { try { sessionStorage.removeItem(INTENT_KEY); } catch { /* nothing to cancel */ } }
export function publishRequested(now = Date.now()) {
  try {
    const at = Number(sessionStorage.getItem(INTENT_KEY));
    return Number.isFinite(at) && at > 0 && now - at < INTENT_MAX_AGE_MS;
  } catch { return false; }
}

// Sends the saved draft as the signed-in client. { ok: true, project } or { ok: false, reason, status? }.
// The draft is only erased once the server has said yes — every failure keeps it for another try.
export async function publishDraft(api) {
  const draft = loadDraft();
  if (Object.keys(validateDraft(draft)).length) { cancelPublish(); return { ok: false, reason: 'incomplete' }; }
  try {
    const res = await fetch(`${api}/projects`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(projectPayload(draft)) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data || data.error || data.id == null) {
      cancelPublish();
      const reason = res.status === 403 || res.status === 401 ? 'notAllowed' : res.status === 429 ? 'rate' : 'server';
      return { ok: false, reason, status: res.status };
    }
    cancelPublish();
    clearDraft();
    return { ok: true, project: data };
  } catch {
    cancelPublish();
    return { ok: false, reason: 'network' };
  }
}
