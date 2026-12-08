// Guards the Home page's motion identity: the old animation code must not come back, and the new one must stay cheap.
const fs = require('fs');
const path = require('path');

const src = file => fs.readFileSync(path.join(__dirname, '..', '..', file), 'utf8');
const css = fs.readFileSync(path.join(__dirname, 'homeMotion.css'), 'utf8');

const HOME_FILES = ['page/Home.js', 'components/HomeAddProject.js', 'components/HomeAdVideo.js', 'components/home/Approach.js', 'components/home/Tally.js', 'components/home/HomeStory.js'];

describe('Home motion audit', () => {
  test.each(HOME_FILES)('%s uses none of the old animation code', file => {
    const code = src(file);
    expect(code).not.toMatch(/from ['"]framer-motion['"]/);
    expect(code).not.toMatch(/ds\/FadeIn|ds\/CountUp|useTypewriter|HomeBackdrop/);
    expect(code).not.toMatch(/<motion\./);
  });

  test.each(['components/home/Approach.js', 'components/home/Tally.js', 'components/home/HomeStory.js'])('%s runs no timers and no frame loops', file => {
    expect(src(file)).not.toMatch(/setInterval|setTimeout|requestAnimationFrame/);
  });

  test('only cheap properties are animated: transform, opacity, stroke-dashoffset, fill-opacity', () => {
    const allowed = new Set(['transform', 'opacity', 'stroke-dashoffset', 'fill-opacity']);
    const found = new Set();
    for (const m of css.matchAll(/@keyframes\s+([\w-]+)\s*\{((?:[^{}]*\{[^{}]*\})*)\s*\}/g)) {
      for (const d of m[2].matchAll(/([a-z-]+)\s*:/g)) found.add(d[1]);
    }
    expect(found.size).toBeGreaterThan(0);
    expect([...found].filter(p => !allowed.has(p))).toEqual([]);
  });

  test('nothing loops forever except the three beads on the threads and the dots on the step "in progress"', () => {
    const loops = [...css.matchAll(/([^{}]+)\{[^{}]*animation:[^{}]*infinite[^{}]*\}/g)].map(m => m[1].trim());
    expect(loops.sort()).toEqual(['.fm-bead', '.fm-ellipsis i']);
  });

  test('visitors who ask for reduced motion get the finished picture: animations off, hidden states shown', () => {
    const block = css.slice(css.indexOf('@media (prefers-reduced-motion: reduce)'));
    expect(block).toContain('animation: none !important');
    expect(block).toMatch(/\.fm-approach:not\(\[data-in\]\)[^}]*opacity: 1/);
    expect(block).toContain('.fm-story *');
  });

  test('the story is paused until it is on screen and whenever it is out of view', () => {
    expect(css).toMatch(/\.fm-story\[data-live="0"\][^{]*\{\s*animation-play-state: paused !important/);
  });

  test('one language of easing: only the two curves defined as tokens (settle and dock) exist in the file', () => {
    const curves = new Set([...css.matchAll(/cubic-bezier\(([^)]*)\)/g)].map(m => m[1].replace(/\s/g, '')));
    expect([...curves].sort()).toEqual(['.2,.8,.2,1', '.3,1.28,.5,1'].sort());
  });
});
