import { useEffect, useRef, useState } from 'react';

/* One way for a section to follow the scroll. It writes --p (0 → 1) on the element for the CSS,
   and returns the current beat: how many of the `at` thresholds have been passed.

     held    the section is taller than the screen and its stage is sticky: 0 when it takes the screen, 1 when it lets go
     enter   an ordinary section: 0 when its top appears at the bottom of the screen, 1 once it is well in view

   The browser keeps doing the scrolling. Visitors who ask for reduced motion, and screens too low for
   a held stage (a phone on its side; never a small phone held upright), get `data-still`: the finished picture, in normal flow. */
const NONE = [];
const tooLow = (w, h) => h < (w > h ? 540 : 380);

export default function useScrollScene({ mode = 'held', at = NONE, watch } = {}) {
  const ref = useRef(null);
  const [beat, setBeat] = useState(0);
  const marks = at.join();

  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const list = marks ? marks.split(',').map(Number) : [];
    const calm = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    let raf = 0;
    const put = p => { el.style.setProperty('--p', p.toFixed(3)); setBeat(list.filter(m => p >= m).length); };
    const read = () => {
      raf = 0;
      const vh = window.innerHeight;
      const still = calm || (mode === 'held' && tooLow(window.innerWidth, vh));
      el.toggleAttribute('data-still', still);
      if (still) { put(1); return; }
      const box = el.getBoundingClientRect();
      const p = mode === 'held' ? -box.top / Math.max(1, box.height - vh) : (vh * 0.95 - box.top) / (vh * 0.7);
      put(Math.min(1, Math.max(0, p)));
    };
    const onScroll = () => { if (!raf) raf = window.requestAnimationFrame(read); };
    read();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, [mode, marks, watch]);

  return [ref, beat];
}
