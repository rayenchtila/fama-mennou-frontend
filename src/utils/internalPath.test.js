import { internalPath } from './internalPath';

describe('internalPath', () => {
  test.each([
    '/', '/projects', '/projects?project=3', '/messages?with=f1%40example.com', '/dashboard?tab=profile', '/project/12#top',
  ])('keeps the in-app path %s', p => {
    expect(internalPath(p)).toBe(p);
  });

  test.each([
    ['an absolute address', 'https://evil.example/phish'],
    ['a protocol-relative address', '//evil.example'],
    ['a backslash host', '/\\evil.example'],
    ['a newline hiding a second slash', '/\n/evil.example'],
    ['a tab hiding a second slash', '/\t/evil.example'],
    ['a carriage return', '/\r/evil.example'],
    ['a space', '/projects /x'],
    ['a javascript: URL', 'javascript:alert(1)'],
    ['a relative path', 'projects/3'],
    ['an empty string', ''],
    ['null', null],
    ['undefined', undefined],
    ['a number', 7],
    ['an object', { to: '/projects' }],
  ])('refuses %s', (_name, value) => {
    expect(internalPath(value)).toBeNull();
  });
});
