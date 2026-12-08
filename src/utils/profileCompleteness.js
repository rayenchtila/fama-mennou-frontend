// How complete a freelancer's public profile is — the five things the profile form requires. Pure, so the dashboard
// shell (which tab to open first), the overview (what to finish) and the profile form (the bar) all agree.
//
// `overrides` lets the form pass what is typed but not yet saved.
export const PROFILE_ITEMS = [
  { key: 'photo',     labelKey: 'cd.item.photo' },
  { key: 'title',     labelKey: 'fd.item.title' },
  { key: 'bio',       labelKey: 'cd.item.bio' },
  { key: 'portfolio', labelKey: 'fd.item.portfolio' },
  { key: 'skills',    labelKey: 'fd.skills' },
];

const hasText = v => (Array.isArray(v) ? v.filter(Boolean).length > 0 : typeof v === 'string' && v.trim().length > 0);

export function profileCompleteness(user, overrides = {}) {
  const u = { ...(user || {}), ...overrides };
  const done = {
    photo: hasText(u.photo),
    title: hasText(u.title),
    bio: hasText(u.bio),
    portfolio: hasText(u.portfolio_url),
    skills: hasText(u.skills),
  };
  const items = PROFILE_ITEMS.map(i => ({ ...i, done: done[i.key] }));
  const missing = items.filter(i => !i.done);
  return { items, missing, pct: Math.round((items.length - missing.length) / items.length * 100), complete: missing.length === 0 };
}
