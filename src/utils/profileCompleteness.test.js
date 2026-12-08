import { profileCompleteness } from './profileCompleteness';

const full = { photo: 'https://x/p.jpg', title: 'Designer', bio: 'I design.', portfolio_url: 'https://me.example', skills: 'Figma, UI' };

describe('profileCompleteness', () => {
  test('a full profile is 100 % and has nothing missing', () => {
    const r = profileCompleteness(full);
    expect(r).toMatchObject({ pct: 100, complete: true });
    expect(r.missing).toEqual([]);
  });
  test('an empty or missing user is 0 % with all five items missing', () => {
    expect(profileCompleteness({}).pct).toBe(0);
    expect(profileCompleteness(null).missing).toHaveLength(5);
  });
  test('each missing item is named so the screen can say what to add', () => {
    const r = profileCompleteness({ ...full, bio: '', skills: null });
    expect(r.pct).toBe(60);
    expect(r.missing.map(m => m.key)).toEqual(['bio', 'skills']);
  });
  test('whitespace does not count as text', () => {
    expect(profileCompleteness({ ...full, title: '   ' }).missing.map(m => m.key)).toEqual(['title']);
  });
  test('skills may be a string or an array (the API sends either)', () => {
    expect(profileCompleteness({ ...full, skills: ['Figma'] }).complete).toBe(true);
    expect(profileCompleteness({ ...full, skills: [] }).missing.map(m => m.key)).toEqual(['skills']);
  });
  test('typed-but-unsaved values can override what was saved', () => {
    expect(profileCompleteness({ ...full, bio: '' }, { bio: 'Now written' }).complete).toBe(true);
  });
});
