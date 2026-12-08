// A freelancer's public profile, rendered inside the whole app. The accounts list (where a profile is looked up) loads
// about 1.5 s after the app starts, hence the longer waits. French is the default language.
import { render, screen, within } from '@testing-library/react';
import App from './../App';
import { mockApi, visit, signIn, CLIENT } from '../testUtils/mockApi';

const NOUR = {
  email: 'nour.f@example.com', name: 'Nour Khelifi', role: 'freelancer', region: 'Sfax', photo: null, title: 'UI designer',
  bio: 'I design calm interfaces.', skills: 'Figma, UI, Motion', portfolio_url: 'nour.example.com', availability: 'busy',
  cin_status: 'approved', cin_verified: true, registered_at: '2026-03-01T10:00:00Z',
};
const BARE = { email: 'bare@example.com', name: 'Sami Ben Ali', role: 'freelancer', region: 'Tunis', cin_status: 'approved', cin_verified: true, registered_at: '2026-04-01T10:00:00Z' };
const reviews = [
  { rating: 5, comment: 'Delivered early.', clientName: 'Amel Trabelsi', created_at: '2026-10-01T10:00:00Z' },
  { rating: 4, comment: 'Very good.', client_name: 'Karim Jlassi' },
];
const nourKey = encodeURIComponent(NOUR.email);
const api = (extra = []) => mockApi([
  ...extra,
  { match: new RegExp(`^/api/reviews/${nourKey}$`), reply: reviews },
  { match: /^\/api\/users(\/public)?$/, reply: [NOUR, BARE] },
]);
const longWait = { timeout: 4000 };

afterEach(() => { localStorage.clear(); window.history.pushState({}, '', '/'); });

test('shows what the platform really knows: first name, title, region, availability, skills, portfolio, bio', async () => {
  signIn(CLIENT); api(); visit(`/profile/${nourKey}`); render(<App />);

  const name = await screen.findByRole('heading', { level: 1, name: 'Nour' }, longWait);
  expect(screen.queryByText(/Khelifi/)).not.toBeInTheDocument();                        // first word of the name only
  const card = name.closest('article');
  expect(within(card).getByText('UI designer')).toBeInTheDocument();
  expect(within(card).getByText('Sfax')).toBeInTheDocument();
  expect(within(card).getByText('Occupé')).toBeInTheDocument();                         // availability, from the account
  expect(within(card).getByText('I design calm interfaces.')).toBeInTheDocument();
  expect(within(card).queryByText('nour.f@example.com')).not.toBeInTheDocument();       // an e-mail address is shown only to its owner

  const skills = within(screen.getByRole('heading', { name: 'Compétences & Expertise' }).closest('section'));
  expect(skills.getAllByRole('listitem').map(li => li.textContent)).toEqual(['Figma', 'UI', 'Motion']);

  const portfolio = within(screen.getByRole('heading', { name: 'Portfolio' }).closest('section')).getByRole('link');
  expect(portfolio).toHaveAttribute('href', 'https://nour.example.com');                // a bare domain is made a real link
  expect(portfolio).toHaveAttribute('rel', expect.stringContaining('noopener'));
  expect(portfolio).toHaveAttribute('target', '_blank');
});

test('the rating is computed from the reviews, reviewers are first names, and nothing is invented', async () => {
  signIn(CLIENT); api(); visit(`/profile/${nourKey}`); render(<App />);

  await screen.findByRole('heading', { level: 1, name: 'Nour' }, longWait);
  const section = within(screen.getByRole('heading', { name: 'Avis & Évaluations' }).closest('section'));
  expect(await section.findByText('4.5')).toBeInTheDocument();                          // (5 + 4) / 2
  expect(section.getByText('2 avis')).toBeInTheDocument();
  expect(section.getAllByRole('img', { name: '4.5 sur 5' }).length).toBeGreaterThan(0);
  expect(section.getByText('Amel')).toBeInTheDocument();
  expect(section.getByText('Karim')).toBeInTheDocument();
  expect(screen.queryByText(/Trabelsi|Jlassi/)).not.toBeInTheDocument();
  // no number the platform does not record
  expect(document.body.textContent).not.toMatch(/projets? terminés?|completed projects|TND\/h|par heure/i);
});

test('a visitor can message the person; the button goes to a chat with them', async () => {
  signIn(CLIENT); api(); visit(`/profile/${nourKey}`); render(<App />);

  await screen.findByRole('heading', { level: 1, name: 'Nour' }, longWait);
  expect(screen.getByRole('link', { name: 'Envoyer un message' })).toHaveAttribute('href', `/messages?with=${encodeURIComponent(NOUR.email)}`);
});

test('on your own profile you see your e-mail and a way to edit, not a message button', async () => {
  signIn({ ...CLIENT, email: NOUR.email, name: NOUR.name, role: 'freelancer' });
  api(); visit(`/profile/${nourKey}`); render(<App />);

  const name = await screen.findByRole('heading', { level: 1, name: 'Nour' }, longWait);
  expect(within(name.closest('article')).getByText(NOUR.email)).toBeInTheDocument();
  expect(screen.getByRole('link', { name: /Modifier le profil/ })).toHaveAttribute('href', '/dashboard?tab=profile');
  expect(screen.queryByRole('link', { name: 'Envoyer un message' })).not.toBeInTheDocument();
});

test('empty fields say so plainly instead of leaving gaps', async () => {
  signIn(CLIENT); api(); visit(`/profile/${encodeURIComponent(BARE.email)}`); render(<App />);

  await screen.findByRole('heading', { level: 1, name: 'Sami' }, longWait);
  expect(screen.getByText('Aucune biographie ajoutée pour le moment.')).toBeInTheDocument();
  expect(screen.getByText('Aucune compétence ajoutée pour le moment.')).toBeInTheDocument();
  expect(screen.getByText('Aucun lien de portfolio ajouté pour le moment.')).toBeInTheDocument();
  expect(await screen.findByText('Aucun avis pour le moment.')).toBeInTheDocument();
});

test('an unknown profile says so, with a way back', async () => {
  signIn(CLIENT); api(); visit('/profile/nobody%40example.com'); render(<App />);

  expect(await screen.findByText('Profil introuvable', {}, longWait)).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Retour' })).toBeInTheDocument();
});

test('the page has a sensible structure for assistive technology: one h1, labelled sections, a main landmark', async () => {
  signIn(CLIENT); api(); visit(`/profile/${nourKey}`); render(<App />);

  await screen.findByRole('heading', { level: 1, name: 'Nour' }, longWait);
  expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
  const main = screen.getByRole('main');
  const sections = within(main).getAllByRole('region');                                 // <section aria-labelledby> → named regions
  expect(sections.map(s => s.getAttribute('aria-labelledby'))).toEqual(['pp-skills', 'pp-portfolio', 'pp-reviews']);
  expect(within(main).getByRole('article')).toHaveAccessibleName('Nour');
});
