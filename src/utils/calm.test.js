import { isCalm, readCalm, setCalm } from './calm';

const fs = require('fs');
const path = require('path');

afterEach(() => setCalm(false));

test('animations are on unless the visitor turned them off here, and the choice is remembered', () => {
  readCalm();
  expect(isCalm()).toBe(false);
  setCalm(true);
  document.documentElement.removeAttribute('data-calm');
  readCalm();
  expect(isCalm()).toBe(true);
  setCalm(false);
  readCalm();
  expect(isCalm()).toBe(false);
});

// For everything written later: a phone in battery saver must see the same site as every other phone.
test('no file switches animations off because of the system setting', () => {
  const files = dir => fs.readdirSync(dir, { withFileTypes: true }).flatMap(f => (f.isDirectory() ? files(path.join(dir, f.name)) : [path.join(dir, f.name)]));
  const guilty = files(path.join(__dirname, '..')).filter(f => /\.(js|css)$/.test(f) && !/\.test\.js$/.test(f))
    .filter(f => /prefers-reduced-motion|useReducedMotion|motion-reduce:|motion-safe:/.test(fs.readFileSync(f, 'utf8')));
  expect(guilty).toEqual([]);
});
