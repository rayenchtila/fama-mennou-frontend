import { render } from '@testing-library/react';
import { HomeStoryFrame, HomeStoryStrip } from './HomeStory';

const setWide = wide => {
  window.matchMedia = jest.fn().mockImplementation(query => ({
    matches: wide, media: query, addEventListener: jest.fn(), removeEventListener: jest.fn(), addListener: jest.fn(), removeListener: jest.fn(),
  }));
};
afterEach(() => { delete window.matchMedia; });

const secs = el => parseFloat(el.style.getPropertyValue('--at'));

describe('HomeStory — "Famma mennou ?" told once, in four scenes', () => {
  test('narrow screens get the grid of four scenes and no frame', () => {
    setWide(false);
    const { container } = render(<><HomeStoryFrame /><HomeStoryStrip /></>);
    expect(container.querySelector('.fm-frame')).toBeNull();
    const strip = container.querySelector('.fm-strip');
    expect(strip).not.toBeNull();
    expect(strip.querySelectorAll('.fm-scene')).toHaveLength(4);
    expect(strip.querySelectorAll('.fm-threads')).toHaveLength(0);
  });

  test('wide screens get the frame, with the threads between the stations, and no grid', () => {
    setWide(true);
    const { container } = render(<><HomeStoryFrame /><HomeStoryStrip /></>);
    expect(container.querySelector('.fm-strip')).toBeNull();
    expect(container.querySelector('.fm-frame')).not.toBeNull();
    expect(container.querySelectorAll('.fm-scene')).toHaveLength(4);
    expect(container.querySelectorAll('.fm-thread')).toHaveLength(3);
    expect(container.querySelectorAll('.fm-bead')).toHaveLength(3);
    container.querySelectorAll('.fm-threads path').forEach(p => expect(p.getAttribute('d')).not.toMatch(/NaN|Infinity|undefined/));
  });

  test('it is decoration: hidden from assistive technology, never focusable, no text, no ids twice', () => {
    setWide(true);
    const { container } = render(<HomeStoryFrame />);
    const root = container.querySelector('.fm-story');
    expect(root).toHaveAttribute('aria-hidden', 'true');
    expect(root.querySelectorAll('a, button, input, [tabindex]')).toHaveLength(0);
    expect(root.textContent.trim()).toBe('');                       // bars stand for text: nothing invented is written
    const ids = [...root.querySelectorAll('[id]')].map(e => e.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  test('the story is told in order: brief → answer → freelancer → learner', () => {
    setWide(false);
    const { container } = render(<HomeStoryStrip />);
    const times = [...container.querySelectorAll('.fm-scene')].map(secs);
    expect(times.every(Number.isFinite)).toBe(true);
    expect([...times].sort((a, b) => a - b)).toEqual(times);        // already in story order
    expect(times[0]).toBeLessThan(1);                               // starts right away
    expect(times[3]).toBeLessThan(8);                               // and is finished within ~8 s of story time
  });

  test('the answer bubble types, then ticks: dots first, tick after they are gone', () => {
    setWide(false);
    const { container } = render(<HomeStoryStrip />);
    const typing = container.querySelector('.fm-typing');
    const tick = container.querySelector('.fm-tick-white');
    const typingEnd = secs(typing) + parseFloat(typing.style.getPropertyValue('--len'));
    expect(secs(tick)).toBeGreaterThanOrEqual(typingEnd - 0.01);
    expect(typing.querySelectorAll('.fm-dot')).toHaveLength(3);
  });

  test('every drawn stroke is normalised (pathLength=1) so one rule draws them all', () => {
    setWide(false);
    const { container } = render(<HomeStoryStrip />);
    container.querySelectorAll('.fm-draw, .fm-pen').forEach(p => expect(p.getAttribute('pathLength')).toBe('1'));
  });
});
