/* eslint-disable testing-library/no-node-access, testing-library/no-container -- the background is pure decoration: it is checked as structure and as numbers */
import { render } from '@testing-library/react';
import fs from 'fs';
import path from 'path';
import i18n from '../../i18n';
import HomeBackground, { HomeCallBand, storyTarget } from './HomeBackground';

const setMedia = ({ wide = false, reduced = false } = {}) => {
  document.documentElement.toggleAttribute('data-calm', reduced);
  window.matchMedia = query => ({
    matches: /min-width: 1440px/.test(query) ? wide : false,
    media: query, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {},
  });
};
const original = window.matchMedia;
afterEach(() => { window.matchMedia = original; document.documentElement.removeAttribute('data-calm'); });

describe('Home background — "Allô ?"', () => {
  test('wide screens: one fixed stage behind the page, with the whole scene, and no band', () => {
    setMedia({ wide: true });
    const { container } = render(<><HomeBackground /><HomeCallBand /></>);
    expect(container.querySelectorAll('.fm-stage')).toHaveLength(1);
    const stage = container.querySelector('.fm-stage-fixed');
    expect(stage).not.toBeNull();
    expect(stage.querySelectorAll('.fm-sky')).toHaveLength(3);          // night, dawn, morning
    expect(stage.querySelectorAll('.fm-city')).toHaveLength(2);         // dusk and daylight
    expect(stage.querySelector('.fm-caller svg')).not.toBeNull();
    expect(stage.querySelector('.fm-desk svg')).not.toBeNull();
    expect(stage.querySelector('.fm-cube')).not.toBeNull();
  });

  test('narrower screens: the paper and the sky change behind the page, and the scene is a band after the hero', () => {
    setMedia({ wide: false });
    const { container } = render(<><HomeBackground /><HomeCallBand /></>);
    const wash = container.querySelector('.fm-stage-wash');
    const band = container.querySelector('.fm-stage-band');
    expect(wash).not.toBeNull();
    expect(wash.querySelector('.fm-caller')).toBeNull();               // the wash carries no figures
    expect(band.querySelector('.fm-caller')).not.toBeNull();
    expect(band.querySelector('.fm-desk')).not.toBeNull();
  });

  test('it is decoration: hidden from assistive technology, nothing to focus, no ids twice', () => {
    setMedia({ wide: true });
    const { container } = render(<HomeBackground />);
    const stage = container.querySelector('.fm-stage');
    expect(stage).toHaveAttribute('aria-hidden', 'true');
    expect(stage.querySelectorAll('a, button, input, [tabindex]')).toHaveLength(0);
    const ids = [...stage.querySelectorAll('[id]')].map(e => e.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  test('the only words in the picture are the lines of the call, and they exist in French, English and Arabic', () => {
    for (const lng of ['fr', 'en', 'ar']) {
      const t = i18n.getFixedT(lng);
      for (const key of ['home.call.q', 'home.call.a', 'home.call.a_note', 'home.call.thanks']) {
        expect(t(key)).not.toBe(key);
        expect(t(key).trim().length).toBeGreaterThan(2);
      }
    }
    expect(i18n.getFixedT('fr')('home.call.q')).toMatch(/3D/);
    expect(i18n.getFixedT('en')('home.call.q')).toMatch(/3D/);
    expect(i18n.getFixedT('fr')('home.call.a')).toMatch(/Famma mennou/);          // the brand's own answer
    setMedia({ wide: true });
    const { container } = render(<HomeBackground />);
    const spoken = [...container.querySelectorAll('.fm-say')].map(e => e.className.replace(/.*fm-say-(\w+).*/, '$1')).sort();
    expect(spoken).toEqual(['a', 'dots', 'q', 'thanks']);
  });

  test('it starts exactly where the page is, and a visitor who turned animations off gets a still, already answered picture', () => {
    setMedia({ wide: true, reduced: true });
    const { container } = render(<HomeBackground />);
    expect(container.querySelector('.fm-stage').style.getPropertyValue('--p')).toBe('.62');
    setMedia({ wide: true });
    const second = render(<HomeBackground />);
    expect(second.container.querySelector('.fm-stage').style.getPropertyValue('--p')).toBe('0.0000');   // jsdom: nothing scrolled, no page height
  });
});

describe('storyTarget — how far along the story is', () => {
  const page = (scrollY, scrollHeight, innerHeight) => {
    Object.defineProperty(window, 'scrollY', { value: scrollY, configurable: true });
    Object.defineProperty(window, 'innerHeight', { value: innerHeight, configurable: true });
    Object.defineProperty(document.documentElement, 'scrollHeight', { value: scrollHeight, configurable: true });
  };
  test('0 at the top, 1 at the bottom, in proportion in between, never outside', () => {
    page(0, 6000, 900); expect(storyTarget('page')).toBe(0);
    page(2550, 6000, 900); expect(storyTarget('page')).toBeCloseTo(0.5, 5);
    page(5100, 6000, 900); expect(storyTarget('page')).toBe(1);
    page(9999, 6000, 900); expect(storyTarget('page')).toBe(1);
    page(-40, 6000, 900); expect(storyTarget('page')).toBe(0);
  });
  test('a page that fits the screen has nothing to scroll: the story stays at its beginning', () => {
    page(0, 800, 900); expect(storyTarget('page')).toBe(0);
  });
  test('the band: 0 as it enters at the bottom of the screen, 1 as it leaves at the top', () => {
    page(0, 6000, 800);
    const el = top => ({ getBoundingClientRect: () => ({ top, height: 400 }) });
    expect(storyTarget('band', el(800))).toBe(0);
    expect(storyTarget('band', el(-400))).toBe(1);
    expect(storyTarget('band', el(200))).toBeCloseTo(0.5, 5);
  });

  test('held full screen: the story starts as the scene arrives and is told before it lets go', () => {
    page(0, 6000, 800);
    const el = top => ({ closest: () => ({ getBoundingClientRect: () => ({ top, height: 2400 }) }) });
    expect(storyTarget('band', el(800))).toBe(0);
    expect(storyTarget('band', el(0))).toBeLessThan(0.2);
    expect(storyTarget('band', el(-800))).toBeGreaterThan(0.5);
    expect(storyTarget('band', el(-1500))).toBe(1);
  });
});

// ── legibility: the sky is behind headings and small grey text that sit straight on it ─────────────────────────────
const css = fs.readFileSync(path.join(__dirname, 'homeBackground.css'), 'utf8');
const tokens = fs.readFileSync(path.join(__dirname, '..', '..', 'styles', 'design.css'), 'utf8');
const lum = ([r, g, b]) => { const c = [r, g, b].map(v => v / 255).map(v => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const triplet = (block, name) => block.match(new RegExp(`--${name}:\\s*(\\d+)\\s+(\\d+)\\s+(\\d+)`)).slice(1).map(Number);
const block = (src, startsWith) => { const a = src.indexOf(startsWith); return src.slice(a, src.indexOf('}', a)); };

describe('the sky never costs the text on it its contrast (4.5:1)', () => {
  const themes = {
    light: { sky: block(css, '.fm-stage {'), text: block(tokens, ':root[data-theme="light"] {') },
    dark: { sky: block(css, ':root[data-theme="dark"] .fm-stage {'), text: block(tokens, ':root,\n:root[data-theme="dark"] {') },
  };
  test.each(Object.keys(themes))('%s: headings (ink) and secondary text (mute) on every band of the night, the dawn and the morning', theme => {
    const { sky, text } = themes[theme];
    const ink = triplet(text, 'ds-ink'), mute = triplet(text, 'ds-mute');
    const bands = [...sky.matchAll(/--s([012])([abcd]):\s*(#[0-9a-f]{6})/g)];
    expect(bands.length).toBeGreaterThanOrEqual(12);
    for (const [, state, band, colour] of bands) {
      expect({ theme, state, band, what: 'ink', ok: contrast(ink, hex(colour)) >= 4.5 }).toEqual({ theme, state, band, what: 'ink', ok: true });
      expect({ theme, state, band, what: 'mute', ok: contrast(mute, hex(colour)) >= 4.5 }).toEqual({ theme, state, band, what: 'mute', ok: true });
    }
  });
});
