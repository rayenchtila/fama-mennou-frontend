/* eslint-disable testing-library/no-node-access -- the digits are plain spans; reading them through the DOM is the point of these tests */
import { render, screen } from '@testing-library/react';
import Tally from './Tally';

const nf = new Intl.NumberFormat('fr-TN');

describe('Tally (the live figures)', () => {
  test('the DOM text is the real number — not a column of digits', () => {
    render(<Tally value={128} data-testid="t" />);
    expect(document.querySelector('.fm-tally').textContent).toBe('128');
  });

  test('groups thousands the way the rest of the app does', () => {
    render(<Tally value={12345} />);
    expect(document.querySelector('.fm-tally').textContent).toBe(nf.format(12345));
  });

  test('shows the fallback while the value is unknown, never a misleading 0', () => {
    const { rerender } = render(<Tally value={null} fallback="…" />);
    expect(screen.getByText('…')).toBeInTheDocument();
    rerender(<Tally value={undefined} fallback="—" />);
    expect(screen.getByText('—')).toBeInTheDocument();
  });

  test('"0" is a real value and is shown', () => {
    render(<Tally value={0} fallback="—" />);
    expect(document.querySelector('.fm-tally').textContent).toBe('0');
  });

  test('digits get their own index so they rise one after the other', () => {
    render(<Tally value={212} />);
    const idx = [...document.querySelectorAll('.fm-ch')].map(e => e.style.getPropertyValue('--i'));
    expect(idx).toEqual(['0', '1', '2']);
  });

  test('when the figure changes only the digits that changed are new elements (only they rise again)', () => {
    const { rerender } = render(<Tally value={128} />);
    const before = [...document.querySelectorAll('.fm-ch')];
    rerender(<Tally value={129} />);
    const after = [...document.querySelectorAll('.fm-ch')];
    expect(after.map(e => e.textContent).join('')).toBe('129');
    expect(after[0]).toBe(before[0]);       // "1" untouched
    expect(after[1]).toBe(before[1]);       // "2" untouched
    expect(after[2]).not.toBe(before[2]);   // "8" → "9" is a new element and plays its rise
  });

  test('a value that arrives later is still revealed: the observer picks the figure up when it appears', () => {
    const original = global.IntersectionObserver;
    const observed = [];
    global.IntersectionObserver = class { observe(el) { observed.push(el); } unobserve() {} };
    try {
      const { rerender } = render(<Tally value={null} />);
      expect(observed).toHaveLength(0);                      // nothing to reveal yet
      rerender(<Tally value={41} />);
      expect(observed).toContain(document.querySelector('.fm-tally'));
    } finally { global.IntersectionObserver = original; }
  });
});
