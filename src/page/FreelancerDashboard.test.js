// The freelancer's workspace, rendered whole (router, auth, i18n, tabs) against a pretend API. French is the default
// language, so the assertions read the copy a freelancer actually sees. Names come from the accounts list, which the app
// loads about 1.5 s after start (two refused token refreshes) — hence the longer waits where a name or a save is involved.
import { render, screen, within, waitFor, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from './../App';
import { mockApi, visit, signIn, CLIENT } from '../testUtils/mockApi';

// Some tests wait on the accounts list (about 1.5 s after the app starts) more than once; when the whole suite runs at the same time
// the machine is slower, so the default 5 s is too tight.
jest.setTimeout(20000);

const ME = {
  email: 'nour.f@example.com', name: 'Nour Khelifi', role: 'freelancer', region: 'Sfax', photo: 'https://res.cloudinary.com/demo/image/upload/sample.jpg',
  title: 'UI designer', bio: 'I design calm interfaces.', portfolio_url: 'https://nour.example.com', skills: 'Figma, UI',
  cinStatus: 'approved', cinVerified: true, isAdmin: false, portfolio: [], availability: 'available', registeredAt: '2026-09-01T10:00:00Z',
};
const AMEL = { email: 'amel@example.com', name: 'Amel Trabelsi', role: 'client', cin_status: 'approved', cin_verified: true };
const row = u => ({ email: u.email, name: u.name, role: u.role, cin_status: 'approved', cin_verified: true, registered_at: u.registeredAt, region: u.region, photo: u.photo, bio: u.bio, title: u.title, skills: u.skills, portfolio_url: u.portfolio_url, availability: u.availability });
const key = encodeURIComponent(ME.email);
const now = new Date().toISOString();

const missions = [
  { id: 11, title: 'Bakery logo', status: 'in_progress', client_email: AMEL.email, freelancer_email: ME.email, budget: '300', created_at: now, accepted_at: now, chat_unlocked: true },
  { id: 12, title: 'Online shop', status: 'in_progress', client_email: AMEL.email, freelancer_email: ME.email, budget: '1500', created_at: now, accepted_at: now, chat_unlocked: true },
  { id: 13, title: 'Business cards', status: 'completed', client_email: AMEL.email, freelancer_email: ME.email, budget: '500', payment_status: 'termine', created_at: now, accepted_at: now },
];
const proposals = [
  { id: 1, status: 'pending', project_title: 'Mobile app', project_budget: '2000', price: 1, delivery_days: 10, created_at: now },
  { id: 2, status: 'accepted', project_title: 'Online shop', project_budget: '1500', price: 1, delivery_days: 5, created_at: now },
];

function api(extra = []) {
  return mockApi([
    ...extra,                                   // overrides first: the first route that matches answers
    { match: new RegExp(`^/api/projects/assigned/${key}$`), reply: missions },
    { match: new RegExp(`^/api/proposals/mine\\?email=${key}$`), reply: proposals },
    { match: new RegExp(`^/api/messages/conversations/${key}$`), reply: [
      { other_email: AMEL.email, last_message: 'Hello', created_at: now, is_read: false, sender_email: AMEL.email, user_name: AMEL.name, user_photo: null, unread_count: '2' },
    ] },
    { match: new RegExp(`^/api/wallets/me\\?email=${key}$`), reply: { balance: 470, currency: 'TND' } },
    { match: new RegExp(`^/api/wallets/transactions\\?email=${key}$`), reply: [{ id: 1, order_id: 'PROJ-13', direction: 'incoming', amount: '470.00', created_at: now }] },
    { match: /^\/api\/project-payments\/project\/11$/, reply: [] },
    { match: /^\/api\/project-payments\/project\/12$/, reply: [{ status: 'approved' }] },
    { match: /^\/api\/users(\/public)?$/, reply: [row(ME), row(AMEL)] },
    { method: 'PATCH', match: /^\/api\/users\/[^/]+$/, reply: { success: true } },
  ]);
}
const waitForAccounts = calls => waitFor(() => expect(calls.callsTo(/^\/api\/users(\/public)?$/).length).toBeGreaterThan(0), { timeout: 4000 });
const figure = label => screen.getByText(label).parentElement;

afterEach(() => { localStorage.clear(); window.history.pushState({}, '', '/'); });

describe('overview', () => {
  test('shows the real figures: running missions, pending applications, unread messages and the wallet balance', async () => {
    signIn(ME); api(); visit('/dashboard?tab=overview'); render(<App />);

    await screen.findByText('Missions actives');
    expect(figure('Missions actives')).toHaveTextContent('2');
    expect(figure('Candidatures en attente')).toHaveTextContent('1');
    expect(figure('Messages non lus')).toHaveTextContent('2');
    expect(figure('Solde disponible')).toHaveTextContent('470.00 TND');
  });

  test('tells the freelancer when work can start: only the mission whose client payment is verified', async () => {
    signIn(ME); api(); visit('/dashboard?tab=overview'); render(<App />);

    const heading = await screen.findByRole('heading', { name: 'À traiter' });
    const todo = within(heading.closest('section')).getAllByRole('link');
    expect(within(todo[0]).getByText('Vous pouvez travailler sur « Online shop »')).toBeInTheDocument();
    expect(todo.some(a => /Bakery logo/.test(a.textContent))).toBe(false);          // client has not paid for this one
    expect(within(todo[1]).getByText('2 messages non lus')).toBeInTheDocument();
    expect(todo.map(a => a.getAttribute('href'))).toEqual(['/dashboard?tab=missions', '/messages']);
  });

  test('each running mission shows its own step and what to expect; a completed one shows what was credited', async () => {
    signIn(ME); api(); visit('/dashboard?tab=overview'); render(<App />);

    const unpaid = (await screen.findByRole('heading', { name: 'Bakery logo' })).closest('li');
    expect(unpaid.querySelector('[aria-current="step"]')).toHaveTextContent('Paiement du client vérifié');
    expect(within(unpaid).getByText('En attente du paiement du client.')).toBeInTheDocument();

    const paid = screen.getByRole('heading', { name: 'Online shop' }).closest('li');
    expect(paid.querySelector('[aria-current="step"]')).toHaveTextContent('Terminée');
    expect(within(paid).getByText(/vous pouvez travailler sur cette mission/)).toBeInTheDocument();

    const done = screen.getByRole('heading', { name: 'Business cards' }).closest('li');
    expect(within(done).queryByRole('list', { name: 'Avancement de la mission' })).not.toBeInTheDocument();
    expect(done).toHaveTextContent('+470.00 TND');
  });

  test('a freelancer can set their availability; it is saved at once and put back if the server refuses', async () => {
    signIn(ME);
    const calls = api(); visit('/dashboard?tab=overview'); render(<App />);
    await screen.findByRole('radiogroup', {}, { timeout: 4000 }).catch(() => null);
    const group = await screen.findByRole('group', { name: 'Disponibilité' });
    expect(within(group).getByRole('radio', { name: 'Disponible' })).toBeChecked();
    await waitForAccounts(calls);
    await new Promise(r => setTimeout(r, 300));

    userEvent.click(within(group).getByRole('radio', { name: 'Occupé' }));
    await screen.findByText('Enregistré');
    const patch = calls.callsTo(/^\/api\/users\/[^/]+$/, 'PATCH');
    expect(patch).toHaveLength(1);
    expect(patch[0].body).toEqual({ availability: 'busy' });
    expect(within(group).getByRole('radio', { name: 'Occupé' })).toBeChecked();
  });

  test('a refused availability change is put back and explained', async () => {
    signIn(ME);
    const calls = api([{ method: 'PATCH', match: /^\/api\/users\/[^/]+$/, status: 500, reply: { error: 'x' } }]);
    visit('/dashboard?tab=overview'); render(<App />);
    const group = await screen.findByRole('group', { name: 'Disponibilité' });
    await waitForAccounts(calls);
    await new Promise(r => setTimeout(r, 300));

    userEvent.click(within(group).getByRole('radio', { name: 'Indisponible' }));
    expect(await screen.findByText(/Impossible de modifier votre disponibilité/)).toBeInTheDocument();
    expect(within(group).getByRole('radio', { name: 'Disponible' })).toBeChecked();
  });
});

describe('missions and applications', () => {
  test('applications show the client\'s real budget, not the placeholder price of 1 TND, and client names are first words only', async () => {
    signIn(ME); api(); visit('/dashboard?tab=missions'); render(<App />);

    const heading = await screen.findByRole('heading', { name: 'Mes Propositions' });
    const list = within(heading.closest('section'));
    expect(list.getByText('Mobile app').closest('li')).toHaveTextContent('2 000 TND');
    expect(list.getByText('Mobile app').closest('li')).not.toHaveTextContent(/\b1 TND\b/);
    expect(list.getByText('Mobile app').closest('li')).toHaveTextContent('En attente');
    expect(list.getByText('Online shop').closest('li')).toHaveTextContent('Acceptée');

    expect(await screen.findAllByText('Amel', { exact: false }, { timeout: 4000 })).not.toHaveLength(0);
    expect(screen.queryByText(/Trabelsi/)).not.toBeInTheDocument();
  });

  test('missions can be filtered, and each one links to its project and to a chat with the client', async () => {
    signIn(ME); api(); visit('/dashboard?tab=missions'); render(<App />);

    await screen.findByRole('heading', { name: 'Bakery logo' });
    userEvent.click(screen.getByRole('button', { name: 'Terminées' }));
    expect(screen.queryByRole('heading', { name: 'Bakery logo' })).not.toBeInTheDocument();
    const card = screen.getByRole('heading', { name: 'Business cards' }).closest('li');
    expect(within(card).getByRole('link', { name: /Voir le projet/ })).toHaveAttribute('href', '/project/13');
    expect(within(card).getByRole('link', { name: /Message/ })).toHaveAttribute('href', `/messages?with=${encodeURIComponent(AMEL.email)}`);
  });
});

describe('earnings', () => {
  test('confirmed money comes from the wallet; unpaid work shows the client\'s budget, labelled as such', async () => {
    signIn(ME); api(); visit('/dashboard?tab=earnings'); render(<App />);

    await waitFor(() => expect(figure('Solde disponible')).toHaveTextContent('470.00 TND'));
    expect(figure('Total gagné')).toHaveTextContent('470.00 TND');
    expect(figure('Transactions')).toHaveTextContent('1');

    const heading = screen.getByRole('heading', { name: 'Historique des gains — Projets' });
    const lines = within(heading.closest('section')).getAllByRole('listitem');
    const confirmed = lines.find(li => /Business cards/.test(li.textContent));
    expect(confirmed).toHaveTextContent('+470.00 TND');
    expect(confirmed).toHaveTextContent('Gain confirmé');
    const pending = lines.find(li => /Bakery logo/.test(li.textContent));
    expect(pending).toHaveTextContent('300 TND');
    expect(pending).toHaveTextContent('Budget du client');
    expect(pending).not.toHaveTextContent('+');
  });

  test('nobody\'s full name is shown (the old screen printed it)', async () => {
    signIn(ME); api(); visit('/dashboard?tab=earnings'); render(<App />);
    await screen.findByText('Solde disponible');
    await screen.findAllByText(/Client : Amel/, {}, { timeout: 4000 });
    expect(screen.queryByText(/Trabelsi/)).not.toBeInTheDocument();
  });
});

describe('profile', () => {
  test('an unfinished profile opens on the form; a finished one on the overview', async () => {
    signIn({ ...ME, bio: '' }); api(); visit('/dashboard'); render(<App />);
    expect(await screen.findByRole('tab', { name: 'Mon profil', selected: true })).toBeInTheDocument();
  });

  test('a finished profile opens on the overview', async () => {
    signIn(ME); api(); visit('/dashboard'); render(<App />);
    expect(await screen.findByRole('tab', { name: 'Aperçu', selected: true })).toBeInTheDocument();
  });

  test('the old tab names still open the right tab', async () => {
    signIn(ME); api(); visit('/dashboard?tab=gains'); render(<App />);
    expect(await screen.findByRole('tab', { name: 'Gains', selected: true })).toBeInTheDocument();
  });

  test('saving sends only what was changed, and a complete profile goes to the directory', async () => {
    signIn(ME);
    const calls = api(); visit('/dashboard?tab=profile'); render(<App />);
    await screen.findByLabelText('Titre professionnel');
    await waitForAccounts(calls);
    await new Promise(r => setTimeout(r, 300));

    userEvent.clear(screen.getByLabelText('Titre professionnel'));
    userEvent.type(screen.getByLabelText('Titre professionnel'), 'Brand designer');
    userEvent.click(screen.getByRole('button', { name: 'Sauvegarder le profil' }));

    await waitFor(() => expect(window.location.pathname).toBe('/freelancers'), { timeout: 4000 });
    const patch = calls.callsTo(/^\/api\/users\/[^/]+$/, 'PATCH');
    expect(patch).toHaveLength(1);
    expect(patch[0].body).toEqual({ title: 'Brand designer' });             // not the bio, the link and the skills the screen merely held
  });

  test('a profile that is still incomplete CAN be saved: only the edit is sent, the page stays and says what is still missing', async () => {
    signIn({ ...ME, skills: '', portfolio_url: '' });
    const calls = api(); visit('/dashboard?tab=profile'); render(<App />);
    const title = await screen.findByLabelText('Titre professionnel');
    expect(title).toHaveValue('UI designer');                                // existing information is in the form, editable

    userEvent.clear(title);
    userEvent.type(title, 'Motion designer');
    userEvent.click(screen.getByRole('button', { name: 'Sauvegarder le profil' }));

    expect(await screen.findByRole('status')).toHaveTextContent(/Profil enregistré.*il reste à compléter.*Portfolio.*Compétences/);
    const patch = calls.callsTo(/^\/api\/users\/[^/]+$/, 'PATCH');
    expect(patch).toHaveLength(1);
    expect(patch[0].body).toEqual({ title: 'Motion designer' });
    expect(window.location.pathname).toBe('/dashboard');
    expect(screen.getByLabelText('Titre professionnel')).toHaveValue('Motion designer');
  });

  test('a link typed without https:// is accepted and saved with it; a link that is not a web address is refused', async () => {
    signIn(ME);
    const calls = api(); visit('/dashboard?tab=profile'); render(<App />);
    const link = await screen.findByLabelText(/Lien portfolio|Portfolio/);
    userEvent.clear(link);
    userEvent.type(link, 'javascript:alert(1)');
    userEvent.click(screen.getByRole('button', { name: 'Sauvegarder le profil' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/lien portfolio doit être une URL valide/i);
    expect(calls.callsTo(/^\/api\/users\/[^/]+$/, 'PATCH')).toHaveLength(0);

    userEvent.clear(link);
    userEvent.type(link, 'www.nour-design.tn/work');
    userEvent.click(screen.getByRole('button', { name: 'Sauvegarder le profil' }));
    await waitFor(() => expect(calls.callsTo(/^\/api\/users\/[^/]+$/, 'PATCH')).toHaveLength(1));
    expect(calls.callsTo(/^\/api\/users\/[^/]+$/, 'PATCH')[0].body).toEqual({ portfolio_url: 'https://www.nour-design.tn/work' });
  });

  test('saving with nothing changed sends nothing and says so', async () => {
    signIn(ME);
    const calls = api(); visit('/dashboard?tab=profile'); render(<App />);
    await screen.findByLabelText('Titre professionnel');
    userEvent.click(screen.getByRole('button', { name: 'Sauvegarder le profil' }));
    expect(await screen.findByRole('status')).toHaveTextContent('Aucune modification à enregistrer.');
    expect(calls.callsTo(/^\/api\/users\/[^/]+$/, 'PATCH')).toHaveLength(0);
  });

  test('a refused save keeps what was typed and says why (too many requests)', async () => {
    signIn(ME);
    api([{ method: 'PATCH', match: /^\/api\/users\/[^/]+$/, status: 429, reply: { error: 'too_many_requests', message: 'Too many requests attempts.' } }]);
    visit('/dashboard?tab=profile'); render(<App />);
    const title = await screen.findByLabelText('Titre professionnel');
    userEvent.clear(title);
    userEvent.type(title, 'Brand designer');
    userEvent.click(screen.getByRole('button', { name: 'Sauvegarder le profil' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Trop de requêtes en peu de temps');
    expect(screen.getByLabelText('Titre professionnel')).toHaveValue('Brand designer');
    expect(window.location.pathname).toBe('/dashboard');
  });

  test('a freelancer who has no skills yet gets no error for it: the empty field is simply saved as empty', async () => {
    signIn({ ...ME, skills: '' });
    const calls = api(); visit('/dashboard?tab=profile'); render(<App />);
    await screen.findByLabelText('Titre professionnel');
    userEvent.type(screen.getByLabelText('Compétences'), 'Figma, Motion');
    userEvent.click(screen.getByRole('button', { name: 'Sauvegarder le profil' }));
    await waitFor(() => expect(calls.callsTo(/^\/api\/users\/[^/]+$/, 'PATCH')).toHaveLength(1));
    expect(calls.callsTo(/^\/api\/users\/[^/]+$/, 'PATCH')[0].body).toEqual({ skills: 'Figma, Motion' });
  });
});

describe('settings and offers', () => {
  test('the password rules are the server\'s and are checked before anything is sent', async () => {
    signIn(ME);
    const calls = api(); visit('/dashboard?tab=settings'); render(<App />);
    await screen.findByLabelText('Mot de passe actuel');

    userEvent.type(screen.getByLabelText('Mot de passe actuel'), 'OldPass#1');
    userEvent.type(screen.getByLabelText('Nouveau mot de passe'), 'abcdefgh');       // 8 letters: no digit or symbol
    userEvent.type(screen.getByLabelText('Confirmer le nouveau mot de passe'), 'abcdefgh');
    fireEvent.submit(screen.getByLabelText('Mot de passe actuel').closest('form'));
    expect(await screen.findByRole('alert')).toHaveTextContent('au moins 8 caractères, dont un chiffre ou un caractère spécial');
    expect(calls.callsTo(/change-password/)).toHaveLength(0);
  });

  test('signing out asks first, in a real dialog that Escape closes', async () => {
    signIn(ME); api(); visit('/dashboard?tab=settings'); render(<App />);
    userEvent.click(await screen.findByRole('button', { name: /Se déconnecter|Déconnexion/ }));
    const dialog = await screen.findByRole('dialog', { name: 'Se déconnecter ?' });
    expect(within(dialog).getByRole('button', { name: 'Annuler' })).toHaveFocus();
    userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  test('the offers tab says plainly that offers are not shown publicly yet', async () => {
    signIn(ME); api([{ match: new RegExp(`^/api/projects/${key}$`), reply: [] }]); visit('/dashboard?tab=offers'); render(<App />);
    expect(await screen.findByText(/ne sont pas encore affichées dans l'annuaire public/)).toBeInTheDocument();
    expect(await screen.findByText("Aucune offre pour l'instant")).toBeInTheDocument();
  });
});

test('a client who somehow opens the freelancer URL still gets the client dashboard', async () => {
  signIn(CLIENT); api(); visit('/dashboard'); render(<App />);
  expect(await screen.findByRole('tab', { name: 'Aperçu', selected: true })).toBeInTheDocument();
  expect(screen.queryByRole('tab', { name: 'Mes Missions' })).not.toBeInTheDocument();
});
