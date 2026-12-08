import { profileSaveError, BIO_MAX } from './profileErrors';

// A stand-in for react-i18next's t(): returns "key" or "key|{options}" so the test can see what was asked for.
const t = (key, opts) => (opts ? `${key}|${JSON.stringify(opts)}` : key);

describe('profileSaveError', () => {
  test('name codes map to the same messages the sign-up form uses', () => {
    expect(profileSaveError({ error: 'nameNeedsTwoWords' }, t)).toBe('auth.err_name_two_words');
    expect(profileSaveError({ error: 'nameInvalid' }, t)).toBe('auth.err_name_invalid');
    expect(profileSaveError({ error: 'nameTooLong' }, t)).toBe('auth.err_name_long');
    expect(profileSaveError({ error: 'nameRequired' }, t)).toBe('Full name is required');
  });

  test('date-of-birth codes map to the age messages', () => {
    expect(profileSaveError({ error: 'dobTooYoung' }, t)).toBe('auth.err_dob_young');
    expect(profileSaveError({ error: 'dobTooOld' }, t)).toBe('auth.err_dob_old');
    expect(profileSaveError({ error: 'dobInvalid' }, t)).toBe('auth.err_dob_invalid');
    expect(profileSaveError({ error: 'dobFuture' }, t)).toBe('auth.err_dob_future');
  });

  test('a too-long bio says the limit', () => {
    expect(BIO_MAX).toBe(300);
    expect(profileSaveError({ error: 'bioTooLong', field: 'bio' }, t)).toBe('profile.err_bio_long|{"max":300}');
  });

  test('a refused link and an over-long field say so', () => {
    expect(profileSaveError({ error: 'invalidUrl', field: 'portfolio_url' }, t)).toBe('profile.err_link');
    expect(profileSaveError({ error: 'tooLong', field: 'title' }, t)).toBe('profile.err_too_long');
  });

  test('the HTTP status tells "too many requests", "session expired" and "no such account" apart from a plain failure', () => {
    expect(profileSaveError({ error: 'Too many requests attempts.', code: 'too_many_requests', status: 429 }, t)).toBe('profile.err_rate');
    expect(profileSaveError({ error: 'HTTP 429', status: 429 }, t)).toBe('profile.err_rate');
    expect(profileSaveError({ error: 'HTTP 401', status: 401 }, t)).toBe('profile.err_session');
    expect(profileSaveError({ error: 'not_found', code: 'not_found', status: 404 }, t)).toBe('profile.err_not_found');
    expect(profileSaveError({ error: 'notFound' }, t)).toBe('profile.err_not_found');
    expect(profileSaveError({ error: 'networkError' }, t)).toBe('profile.err_network');
  });

  test('anything else — an HTTP status, nothing at all — is the generic message', () => {
    expect(profileSaveError({ error: 'HTTP 500', status: 500 }, t)).toBe('profile.save_failed');
    expect(profileSaveError({}, t)).toBe('profile.save_failed');
    expect(profileSaveError(undefined, t)).toBe('profile.save_failed');
  });

  test('a code that happens to be an inherited object property is not mistaken for a known one', () => {
    expect(profileSaveError({ error: 'constructor' }, t)).toBe('profile.save_failed');
    expect(profileSaveError({ error: 'toString' }, t)).toBe('profile.save_failed');
  });
});
