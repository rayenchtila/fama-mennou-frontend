import { act, fireEvent, render } from '@testing-library/react';
import useScrollScene from './useScrollScene';

const AT = [0.3, 0.6];
function Probe({ mode }) { const [ref, beat] = useScrollScene({ mode, at: AT }); return <section ref={ref} data-beat={beat} />; }
const place = (el, top, height) => act(async () => {
  el.getBoundingClientRect = () => ({ top, height });
  fireEvent.scroll(window);
  await new Promise(r => window.requestAnimationFrame(r));
});
const p = el => Number(el.style.getPropertyValue('--p'));

describe('useScrollScene', () => {
  afterEach(() => { window.innerHeight = 768; });

  test('held: runs from taking the screen to letting it go, forwards and backwards', async () => {
    const { container: { firstChild: el } } = render(<Probe mode="held" />);
    for (const [top, want, beat] of [[500, 0, '0'], [-400, 0.4, '1'], [-900, 0.9, '2'], [-5000, 1, '2'], [-100, 0.1, '0']]) {
      await place(el, top, 1000 + window.innerHeight);
      expect(p(el)).toBeCloseTo(want, 2);
      expect(el).toHaveAttribute('data-beat', beat);
    }
  });

  test('enter: starts at the bottom of the screen and is finished while the section is in view', async () => {
    const { container: { firstChild: el } } = render(<Probe mode="enter" />);
    await place(el, window.innerHeight, 600);
    expect(p(el)).toBe(0);
    await place(el, window.innerHeight * 0.2, 600);
    expect(p(el)).toBe(1);
  });

  test('a small phone held upright keeps the movement', async () => {
    const wide = window.innerWidth;
    window.innerWidth = 320; window.innerHeight = 440;
    const { container: { firstChild: el } } = render(<Probe mode="held" />);
    expect(el).not.toHaveAttribute('data-still');
    window.innerWidth = wide;
  });

  test('a very low screen gets the finished picture in normal flow', async () => {
    window.innerHeight = 375;
    const { container: { firstChild: el } } = render(<Probe mode="held" />);
    expect(el).toHaveAttribute('data-still');
    expect(p(el)).toBe(1);
  });

  test('stops listening when it leaves', () => {
    const off = jest.spyOn(window, 'removeEventListener');
    render(<Probe mode="held" />).unmount();
    expect(off.mock.calls.map(c => c[0])).toEqual(expect.arrayContaining(['scroll', 'resize']));
    off.mockRestore();
  });
});
