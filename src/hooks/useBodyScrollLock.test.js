import { render } from '@testing-library/react';
import useBodyScrollLock from './useBodyScrollLock';

const fs = require('fs');
const path = require('path');
const Lock = ({ on }) => { useBodyScrollLock(on); return null; };

test('opening and closing an overlay never moves the page', () => {
  window.scrollTo = jest.fn();
  const { rerender } = render(<Lock on />);
  expect(document.documentElement.style.overflow).toBe('hidden');
  expect(document.body.style.position).toBe('');
  rerender(<Lock on={false} />);
  expect(document.documentElement.style.overflow).toBe('');
  expect(window.scrollTo).not.toHaveBeenCalled();
});

test('two overlays: the page is freed when the last one closes', () => {
  const a = render(<Lock on />);
  const b = render(<Lock on />);
  a.unmount();
  expect(document.documentElement.style.overflow).toBe('hidden');
  b.unmount();
  expect(document.documentElement.style.overflow).toBe('');
});

// For everything written later: no file may pin <body> again, which is what made the page jump to the top.
test('no file of the site pins the page with position: fixed on <body>', () => {
  const files = dir => fs.readdirSync(dir, { withFileTypes: true }).flatMap(f => (f.isDirectory() ? files(path.join(dir, f.name)) : [path.join(dir, f.name)]));
  const guilty = files(path.join(__dirname, '..')).filter(f => f.endsWith('.js') && !f.endsWith('.test.js')).filter(f => /body\.style\.position\s*=/.test(fs.readFileSync(f, 'utf8')));
  expect(guilty).toEqual([]);
});
