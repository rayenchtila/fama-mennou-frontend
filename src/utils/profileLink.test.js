import { normalizeProfileLink } from './profileLink';

describe('normalizeProfileLink', () => {
  test('a full web address is kept as typed', () => {
    expect(normalizeProfileLink('https://nour.example.com/work')).toEqual({ ok: true, value: 'https://nour.example.com/work' });
    expect(normalizeProfileLink('http://nour.example.com')).toEqual({ ok: true, value: 'http://nour.example.com' });
  });

  test('a link typed the way people say it gets its https:// (this used to be refused as "not a valid URL")', () => {
    expect(normalizeProfileLink('monsite.com')).toEqual({ ok: true, value: 'https://monsite.com' });
    expect(normalizeProfileLink('www.monsite.tn/portfolio')).toEqual({ ok: true, value: 'https://www.monsite.tn/portfolio' });
    expect(normalizeProfileLink('  behance.net/nour  ')).toEqual({ ok: true, value: 'https://behance.net/nour' });
    expect(normalizeProfileLink('//monsite.com')).toEqual({ ok: true, value: 'https://monsite.com' });
    expect(normalizeProfileLink('monsite.com:8080/x')).toEqual({ ok: true, value: 'https://monsite.com:8080/x' });
  });

  test('an empty value is valid — it clears the link', () => {
    expect(normalizeProfileLink('')).toEqual({ ok: true, value: '' });
    expect(normalizeProfileLink('   ')).toEqual({ ok: true, value: '' });
    expect(normalizeProfileLink(null)).toEqual({ ok: true, value: '' });
    expect(normalizeProfileLink(undefined)).toEqual({ ok: true, value: '' });
  });

  test('anything that is not a web address is refused', () => {
    for (const bad of ['javascript:alert(1)', 'JaVaScRiPt:alert(1)', 'data:text/html,<b>x</b>', 'mailto:me@x.tn', 'ftp://monsite.com', 'file:///etc/passwd',
      'hello', 'not a link', 'https://', 'https://localhost', 'x'.repeat(301)]) {
      expect(normalizeProfileLink(bad)).toEqual({ ok: false });
    }
  });
});
