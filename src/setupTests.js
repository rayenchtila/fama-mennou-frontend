// jest-dom adds custom jest matchers for asserting on DOM nodes.
// allows you to do things like:
// expect(element).toHaveTextContent(/react/i)
// learn more: https://github.com/testing-library/jest-dom
import '@testing-library/jest-dom';
import { TextEncoder, TextDecoder } from 'util';

// ── What Jest 27 (react-scripts 5) + jsdom do not provide ───────────────────────────────────────
// This file runs before every test file. Everything below is a stand-in for something a real browser has and the
// app uses; none of it changes what a test asserts. (The module mapping for react-router-dom lives in package.json,
// under "jest": react-router 7 ships an `exports` map and a `main` that points at a file that does not exist, and
// Jest 27 cannot read `exports`.)
//
// Plain functions, not jest.fn(): create-react-app sets `resetMocks: true`, which wipes the implementation of every
// jest.fn() before each test and would leave these returning undefined.

// react-router 7 reads TextEncoder when it loads.
Object.assign(global, { TextEncoder, TextDecoder });

// The app scrolls to the top on every route change and scrolls cards into view.
window.scrollTo = () => {};
Element.prototype.scrollIntoView = () => {};

// Media queries (useMediaQuery, motion's reduced-motion check): nothing matches, nothing ever changes.
window.matchMedia = window.matchMedia || (query => ({
  matches: false, media: query, onchange: null,
  addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {}, dispatchEvent() { return false; },
}));

// Reveal-on-scroll and live counters observe elements; in a test everything is simply "not intersecting".
class NoopObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
  takeRecords() { return []; }
}
window.IntersectionObserver = window.IntersectionObserver || NoopObserver;
window.ResizeObserver = window.ResizeObserver || NoopObserver;

// jsdom has no fetch. The default answers every request with 200 and an empty list, so a page that loads data on
// mount renders its empty state instead of throwing. A test that cares about the data replaces it with
// mockApi() from src/testUtils/mockApi.js.
global.fetch = () => Promise.resolve({
  ok: true, status: 200, headers: { get: () => 'application/json' },
  json: async () => [], text: async () => '[]',
});
