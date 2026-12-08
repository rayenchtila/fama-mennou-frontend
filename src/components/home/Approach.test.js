import { render, screen, act } from '@testing-library/react';
import Approach from './Approach';

// src/setupTests.js installs an observer that never reports anything; each test sets the one it needs and puts it back.
const original = global.IntersectionObserver;
afterEach(() => { global.IntersectionObserver = original; });

describe('Approach (the reveal every card, step and row uses)', () => {
  test('puts each item of a group on its own side of the middle, 70 ms apart', () => {
    render(<>
      <Approach count={3} index={0} data-testid="a" />
      <Approach count={3} index={1} data-testid="b" />
      <Approach count={3} index={2} data-testid="c" />
    </>);
    const v = id => screen.getByTestId(id).style;
    expect([v('a'), v('b'), v('c')].map(s => s.getPropertyValue('--fm-o'))).toEqual(['-1', '0', '1']);   // outer items lean inward
    expect([v('a'), v('b'), v('c')].map(s => s.getPropertyValue('--fm-delay'))).toEqual(['0ms', '70ms', '140ms']);
  });

  test('alone it just rises into place (no sideways lean) and the delay can be set', () => {
    render(<Approach y={24} delay={300} data-testid="x" />);
    const s = screen.getByTestId('x').style;
    expect(s.getPropertyValue('--fm-o')).toBe('0');
    expect(s.getPropertyValue('--fm-y')).toBe('24px');
    expect(s.getPropertyValue('--fm-delay')).toBe('300ms');
  });

  test('renders the element it is asked to and keeps every other prop', () => {
    render(<ul><Approach as="li" className="extra" data-testid="li">hello</Approach></ul>);
    const li = screen.getByTestId('li');
    expect(li.tagName).toBe('LI');
    expect(li).toHaveClass('fm-approach', 'extra');
    expect(li).toHaveTextContent('hello');
  });

  test('where there is no IntersectionObserver the content is simply there (never stuck hidden)', () => {
    delete global.IntersectionObserver;
    render(<Approach data-testid="x" />);
    expect(screen.getByTestId('x')).toHaveAttribute('data-in');
  });

  test('with an observer it waits to be seen, plays once, then stops watching', async () => {
    const observed = new Set(); let callback;
    global.IntersectionObserver = class {
      constructor(cb) { callback = cb; }
      observe(el) { observed.add(el); }
      unobserve(el) { observed.delete(el); }
    };
    render(<Approach data-testid="x" />);
    const el = screen.getByTestId('x');
    expect(el).not.toHaveAttribute('data-in');
    expect(observed.has(el)).toBe(true);
    act(() => callback([{ target: el, isIntersecting: false }]));
    expect(el).not.toHaveAttribute('data-in');                 // off screen: still waiting
    act(() => callback([{ target: el, isIntersecting: true }]));
    expect(el).toHaveAttribute('data-in');
    expect(observed.has(el)).toBe(false);                      // seen once → no more observing
  });
});
