import { useEffect, useRef } from 'react';
import './homeMotion.css';

// One shared observer for every reveal on the page: the first time an element is seen it gets
// `data-in`, and the CSS (homeMotion.css) plays its one-shot arrival. No per-element JS, no
// scroll listeners, nothing keeps running afterwards.
let observer = null;
let observerImpl = null;
function getObserver() {
  if (!observer || observerImpl !== window.IntersectionObserver) { // (in a browser the implementation never changes)
    observerImpl = window.IntersectionObserver;
    observer = new observerImpl(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.setAttribute('data-in', '');
        observer.unobserve(entry.target);
      }
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.12 });
  }
  return observer;
}

/** Ref to put on any element that should play its arrival the first time it is seen.
 *  `watch` re-attaches the observer when the element only appears later (e.g. once a value is known). */
export function useReveal(watch) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    if (typeof IntersectionObserver === 'undefined') { el.setAttribute('data-in', ''); return undefined; } // tests / very old browsers: no waiting
    const io = getObserver();
    io.observe(el);
    return () => io.unobserve(el);
  }, [watch]);
  return ref;
}

/**
 * Arrival of a card, step or row. Items of one group (`index` of `count`) lean toward the middle:
 * the outer ones travel a few pixels further inward, so a row visibly comes together, and each
 * starts 70 ms after the one before. Alone (no `count`) it simply rises into place.
 *
 *   <Approach as="article" index={i} count={3} className="ds-card">…</Approach>
 */
export default function Approach({ as: Tag = 'div', index = 0, count = 1, y = 14, delay, className = '', style, children, ...rest }) {
  const ref = useReveal();
  const offset = count > 1 ? index - (count - 1) / 2 : 0;
  return (
    <Tag
      ref={ref}
      className={`fm-approach ${className}`.trim()}
      style={{ '--fm-o': offset, '--fm-y': `${y}px`, '--fm-delay': `${delay ?? index * 70}ms`, ...style }}
      {...rest}
    >
      {children}
    </Tag>
  );
}
