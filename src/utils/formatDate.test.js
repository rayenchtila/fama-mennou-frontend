import { formatDate, localeFor } from './formatDate';

describe('formatDate', () => {
  const d = '2026-12-01T10:00:00Z';
  test('uses the interface language, not a fixed one', () => {
    expect(formatDate(d, 'en')).toMatch(/1 Dec 2026/);
    expect(formatDate(d, 'fr')).toMatch(/1 déc\.? 2026/i);
    expect(formatDate(d, 'ar')).not.toMatch(/[A-Za-z]/);          // Arabic month name, no Latin letters
  });
  test('an unknown language falls back to French (the app default)', () => {
    expect(localeFor('xx')).toBe('fr-TN');
  });
  test('honours the requested fields', () => {
    expect(formatDate(d, 'en', { day: 'numeric', month: 'short' })).toBe('1 Dec');
  });
  test('missing or invalid dates give an empty string, never "Invalid Date"', () => {
    expect(formatDate(null, 'en')).toBe('');
    expect(formatDate(undefined, 'en')).toBe('');
    expect(formatDate('not a date', 'en')).toBe('');
  });
});
