// Guards the Home page's motion identity: the old animation code must not come back, and the new one must stay cheap.
const fs = require('fs');
const path = require('path');

const src = file => fs.readFileSync(path.join(__dirname, '..', '..', file), 'utf8');
const motion = fs.readFileSync(path.join(__dirname, 'homeMotion.css'), 'utf8');
const background = fs.readFileSync(path.join(__dirname, 'homeBackground.css'), 'utf8');

const HOME_FILES = ['page/Home.js', 'components/HomeAddProject.js', 'components/HomeAdVideo.js', 'components/DemoVideoSection.js', 'components/home/Approach.js', 'components/home/Tally.js', 'components/home/HomeBackground.js'];
const loops = css => [...css.matchAll(/([^{}]+)\{[^{}]*animation:[^{}]*infinite[^{}]*\}/g)].map(m => m[1].trim()).sort();
const animatedProperties = css => {
  const found = new Set();
  for (const m of css.matchAll(/@keyframes\s+([\w-]+)\s*\{((?:[^{}]*\{[^{}]*\})*)\s*\}/g)) for (const d of m[2].matchAll(/([a-z-]+)\s*:/g)) found.add(d[1]);
  return found;
};

describe('Home motion audit', () => {
  test.each(HOME_FILES)('%s uses none of the old animation code', file => {
    const code = src(file);
    expect(code).not.toMatch(/from ['"]framer-motion['"]/);
    expect(code).not.toMatch(/ds\/FadeIn|ds\/CountUp|useTypewriter|HomeBackdrop|HomeStory/);
    expect(code).not.toMatch(/<motion\./);
  });

  test.each(['components/home/Approach.js', 'components/home/Tally.js', 'components/home/HomeBackground.js'])('%s runs no timers', file => {
    expect(src(file)).not.toMatch(/setInterval|setTimeout/);
  });

  test('the only frame loop is the background easing toward the scroll position, and it stops by itself', () => {
    const code = src('components/home/HomeBackground.js');
    expect(code.match(/requestAnimationFrame\(/g)).toHaveLength(2);       // (re)arming and re-arming from inside the step
    expect(code).toContain('cancelAnimationFrame');
    expect(code).toMatch(/if \(cur !== to\) \{[^}]*raf = requestAnimationFrame\(step\)/);   // it re-arms only while it has not arrived
    expect(code).toContain("{ passive: true }");                              // the scroll listener never blocks scrolling
  });

  test('only cheap properties are animated: transform, opacity, stroke-dashoffset, fill-opacity', () => {
    const allowed = new Set(['transform', 'opacity', 'stroke-dashoffset', 'fill-opacity']);
    for (const css of [motion, background]) {
      const found = animatedProperties(css);
      expect(found.size).toBeGreaterThan(0);
      expect([...found].filter(p => !allowed.has(p))).toEqual([]);
    }
  });

  test('what loops forever is small and named: the dots on the step in progress, and the details of the scene', () => {
    expect(loops(motion)).toEqual(['.fm-ellipsis i']);
    expect(loops(background)).toEqual(['.fm-ball-move', '.fm-ball-squash', '.fm-cube', '.fm-steam path', '.fm-voice path']);
  });

  test('visitors who ask for reduced motion get the finished picture: animations off, hidden states shown', () => {
    const block = motion.slice(motion.indexOf('@media (prefers-reduced-motion: reduce)'));
    expect(block).toContain('animation: none !important');
    expect(block).toMatch(/\.fm-approach:not\(\[data-in\]\)[^}]*opacity: 1/);
    const scene = background.slice(background.indexOf('@media (prefers-reduced-motion: reduce)'));
    for (const looping of ['.fm-ball-move', '.fm-ball-squash', '.fm-steam path', '.fm-voice path', '.fm-cube']) expect(scene).toContain(looping);
    expect(scene).toContain('animation: none !important');
  });

  test('one language of easing: the two curves defined as tokens (settle and dock), plus the ball\'s own bounce', () => {
    const curves = css => new Set([...css.matchAll(/cubic-bezier\(([^)]*)\)/g)].map(m => m[1].replace(/\s/g, '')));
    expect([...curves(motion)].sort()).toEqual(['.2,.8,.2,1', '.3,1.28,.5,1'].sort());
    expect([...curves(background)]).toEqual(['.4,0,.6,1']);
  });
});
