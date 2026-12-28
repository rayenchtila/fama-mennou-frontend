// The privacy promise of the cookie banner: nothing is loaded and nothing is sent before "accept".
const NODE_ENV = process.env.NODE_ENV;
const load = () => {
  jest.resetModules();
  const init = jest.fn();
  jest.doMock('@microsoft/clarity', () => ({ __esModule: true, default: { init } }));
  return { ...require('./tracking'), init };
};
const scripts = () => [...document.querySelectorAll('script[src*="facebook"]')];

beforeEach(() => { process.env.NODE_ENV = 'production'; });
afterEach(() => { process.env.NODE_ENV = NODE_ENV; localStorage.clear(); delete window.fbq; delete window._fbq; scripts().forEach(s => s.remove()); });

test.each([['no choice yet', null], ['declined', 'declined']])('%s: nothing starts', (_label, choice) => {
  if (choice) localStorage.setItem('fm_cookie_consent', choice);
  const { startTracking, init } = load();
  expect(startTracking()).toBe(false);
  expect(init).not.toHaveBeenCalled();
  expect(window.fbq).toBeUndefined();
  expect(scripts()).toHaveLength(0);
});

test('accepted: the pixel and Clarity start once, and the first page view is queued', async () => {
  localStorage.setItem('fm_cookie_consent', 'accepted');
  const { startTracking, init } = load();
  expect(startTracking()).toBe(true);
  expect(startTracking()).toBe(false);
  await new Promise(r => setTimeout(r, 0));
  expect(init).toHaveBeenCalledTimes(1);
  expect(scripts()).toHaveLength(1);
  expect(window.fbq.queue).toEqual([['init', '1844616453194652'], ['track', 'PageView']]);
});

test('development never reports, even with consent', () => {
  process.env.NODE_ENV = 'development';
  localStorage.setItem('fm_cookie_consent', 'accepted');
  expect(load().startTracking()).toBe(false);
});
