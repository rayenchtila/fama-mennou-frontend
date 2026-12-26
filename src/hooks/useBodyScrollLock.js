import { useEffect } from "react";

// Freezes the page behind any open modal, sheet or menu WITHOUT moving it. Every overlay of the site uses this hook.
//
// It used to pin <body> with position:fixed and scroll back on close. That sent the scroll to 0 for as long as the
// overlay was open, and the way back was animated by `scroll-behavior: smooth`: the page visibly started again from the
// top. Here the scroll position is never touched: <html> just stops scrolling. Safari before 16 lets a finger drag the
// page anyway, so a drag that no scrollable part of the overlay can use is cancelled.
//
// Usage: `useBodyScrollLock(isOpen)`. Several overlays may be open at once: the last one to close frees the page.
let locks = 0;
let before = "";

function canScroll(node, axis) {
  for (let el = node; el && el !== document.body && el !== document.documentElement; el = el.parentElement) {
    const style = window.getComputedStyle(el);
    if (axis === "y" ? /auto|scroll/.test(style.overflowY) && el.scrollHeight > el.clientHeight
      : /auto|scroll/.test(style.overflowX) && el.scrollWidth > el.clientWidth) return true;
    if (el.tagName === "TEXTAREA" || (el.tagName === "INPUT" && el.type === "range")) return true;
  }
  return false;
}

let from = null;
const onStart = e => { from = e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null; };
const onMove = e => {
  if (!from || e.touches.length !== 1 || !e.cancelable) return; // two fingers: zoom stays possible
  const dx = Math.abs(e.touches[0].clientX - from.x), dy = Math.abs(e.touches[0].clientY - from.y);
  if (!canScroll(e.target, dx > dy ? "x" : "y")) e.preventDefault();
};

export default function useBodyScrollLock(locked) {
  useEffect(() => {
    if (!locked) return undefined;
    const root = document.documentElement;
    if (locks === 0) {
      before = root.style.overflow;
      root.style.overflow = "hidden";
      document.addEventListener("touchstart", onStart, { passive: true });
      document.addEventListener("touchmove", onMove, { passive: false });
    }
    locks += 1;
    return () => {
      locks -= 1;
      if (locks > 0) return;
      root.style.overflow = before;
      document.removeEventListener("touchstart", onStart);
      document.removeEventListener("touchmove", onMove);
    };
  }, [locked]);
}
