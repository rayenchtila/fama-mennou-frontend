// Members' addresses are hidden by the server; the screens must work with the hidden identifier and never print it.
import { render, screen, waitFor } from '@testing-library/react';
import App from './../App';
import { mockApi, visit, signIn, CLIENT } from '../testUtils/mockApi';
import { emailName, shownEmail, isHiddenEmail } from '../utils/memberId';

const HID = 'm_k3v7abcdefghijklmnopqrstuvwxyz234567@membre.invalid';
const ME_HID = 'm_zzzzabcdefghijklmnopqrstuvwxyz234567@membre.invalid';
const NOUR = { email: HID, name: 'Nour Khelifi', role: 'freelancer', region: 'Sfax', registered_at: '2026-03-01T10:00:00Z' };
const SAMI = { email: CLIENT.email, name: CLIENT.name, role: 'client', region: 'Tunis', registered_at: '2026-03-01T10:00:00Z' };
const resolve = { match: /^\/api\/users\/resolve\//, reply: ({ path }) => {
  const asked = decodeURIComponent(path.split('/').pop());
  return asked === HID || asked === 'nour@example.com' ? { email: HID, public_id: HID } : { email: CLIENT.email, public_id: ME_HID };
} };
const api = () => mockApi([resolve, { match: /^\/api\/users(\/public)?$/, reply: [NOUR, SAMI] }]);
const longWait = { timeout: 4000 };
afterEach(() => { localStorage.clear(); window.history.pushState({}, '', '/'); });

test('helpers never return a hidden identifier as text', () => {
  expect(isHiddenEmail(HID)).toBe(true);
  expect(emailName(HID)).toBe('Membre'); expect(shownEmail(HID, '')).toBe('');
  expect(emailName('sami@x.tn')).toBe('sami'); expect(emailName(null)).toBe('Membre');
});

test('an old link with the address opens the profile and the address leaves the address bar', async () => {
  signIn(CLIENT); api(); visit('/profile/nour%40example.com'); render(<App />);
  await screen.findByRole('heading', { level: 1, name: 'Nour' }, longWait);
  await waitFor(() => expect(decodeURIComponent(window.location.pathname)).toBe(`/profile/${HID}`));
  expect(document.documentElement.innerHTML).not.toMatch(/nour(@|%40)example/);              // not even for search engines
  const screenText = document.body.cloneNode(true);
  screenText.querySelectorAll('script, style').forEach(n => n.remove());
  expect(screenText.textContent).not.toContain('membre.invalid');
});

test('my own profile opened through its hidden link is still mine', async () => {
  signIn(CLIENT); api(); visit(`/profile/${encodeURIComponent(ME_HID)}`); render(<App />);
  await screen.findByRole('heading', { level: 1, name: 'Sami' }, longWait);
  expect(screen.getAllByText(CLIENT.email).length).toBeGreaterThan(0);
});

test('identity data and the member list are not left in the browser', async () => {
  signIn({ ...CLIENT, cin: '01234567', cinFront: 'x', dob: '1990-01-01' }); api(); visit('/'); render(<App />);
  await waitFor(() => expect(localStorage.getItem('fm_user')).not.toMatch(/01234567|cinFront|1990-01-01/));
  await new Promise(r => setTimeout(r, 2200));
  expect(localStorage.getItem('fm_accounts')).toBeNull();
});
