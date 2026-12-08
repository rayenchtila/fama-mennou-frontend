// Tests of the real application, rendered whole (router, auth, i18n, pages) against a pretend API.
// They replace create-react-app's sample ("renders learn react link"), which could never match this app.
// The default language is French, so the assertions read the copy a visitor actually sees.
// Browser stand-ins (fetch, matchMedia, scrollTo …) are in src/setupTests.js; the API pretender is src/testUtils/mockApi.js.
import { render, screen, within } from '@testing-library/react';
import App from './App';
import { mockApi, visit, signIn, CLIENT } from './testUtils/mockApi';

afterEach(() => {
  localStorage.clear();
  window.history.pushState({}, '', '/');
});

describe('a visitor who is not signed in', () => {
  test('sees the brand, the main navigation and the home page', async () => {
    mockApi();
    visit('/');
    render(<App />);

    const header = await screen.findByRole('banner');
    expect(within(header).getByRole('link', { name: 'Fama Mennou' })).toHaveAttribute('href', '/');
    const nav = within(header).getByRole('navigation', { name: 'Primary' });
    expect(within(nav).getAllByRole('link').map(a => a.getAttribute('href'))).toEqual(['/freelancers', '/clients', '/courses']);
    expect(within(header).getAllByRole('button', { name: /se connecter/i }).length).toBeGreaterThan(0);
    // on the home page the sign-up button is the "post a need" call to action (it opens the sign-up dialog)
    expect(within(header).getAllByRole('button', { name: /publier un besoin/i }).length).toBeGreaterThan(0);
    expect(await screen.findByRole('heading', { level: 1 })).toBeInTheDocument();
  });

  test('is sent home and asked to log in when they open a private page', async () => {
    mockApi();
    visit('/dashboard');
    render(<App />);

    const dialog = await screen.findByRole('dialog');
    expect(dialog).toHaveAttribute('aria-labelledby', 'auth-title');
    expect(window.location.pathname).toBe('/');
  });

  test('opening a shared project link shows the project and what the platform guarantees', async () => {
    mockApi([{ match: /^\/api\/projects\/by-id\/5$/, reply: {
      id: 5, title: 'Landing page for a bakery', description: 'Two pages, French and Arabic.', budget: '900',
      period: 'De 1 à 2 semaines', experience: '3-5 ans', region: 'Sfax', client_name: 'Amel Trabelsi', client_region: 'Sfax',
      keywords: 'react figma', created_at: new Date().toISOString(), client_email: 'amel@example.com',
    } }]);
    visit('/project/5');
    render(<App />);

    expect(await screen.findByRole('heading', { level: 1, name: 'Landing page for a bakery' })).toBeInTheDocument();
    expect(screen.getByText('900 TND')).toBeInTheDocument();
    expect(screen.getByText('Amel')).toBeInTheDocument();                       // first word of the name only
    expect(screen.queryByText(/Trabelsi/)).not.toBeInTheDocument();
    expect(screen.getByText('Paiement vérifié avant le démarrage')).toBeInTheDocument();
    expect(screen.getByText('Clients approuvés')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Créer un compte' })).toBeInTheDocument();
  });

  test('is told when a shared project link no longer exists', async () => {
    mockApi([{ match: /^\/api\/projects\/by-id\/404$/, status: 404, reply: { error: 'not found' } }]);
    visit('/project/404');
    render(<App />);

    expect(await screen.findByText('Projet introuvable')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /accueil|home/i })).toHaveAttribute('href', '/');
  });
});

describe('a signed-in client', () => {
  const email = encodeURIComponent(CLIENT.email);
  const projects = [
    { id: 1, title: 'Logo for a bakery', status: 'open', freelancer_email: null, budget: '300', created_at: new Date().toISOString() },
    { id: 2, title: 'Online shop', status: 'open', freelancer_email: null, budget: '1500', created_at: new Date().toISOString() },
    { id: 3, title: 'Mobile app', status: 'in_progress', freelancer_email: 'f1@example.com', budget: '2000', created_at: new Date().toISOString() },
  ];

  test('gets an overview built from their own projects, proposals and messages', async () => {
    signIn(CLIENT);
    mockApi([
      { match: new RegExp(`^/api/projects/${email}$`), reply: projects },
      { match: /^\/api\/proposals\/project\/2$/, reply: [{ id: 21, status: 'pending' }, { id: 22, status: 'pending' }] },
      { match: /^\/api\/proposals\/project\/3$/, reply: [{ id: 31, status: 'accepted' }] },
      { match: /^\/api\/project-payments\/project\/3$/, reply: [] },
      { match: new RegExp(`^/api/messages/conversations/${email}$`), reply: [
        { other_email: 'f1@example.com', last_message: 'Hello', created_at: new Date().toISOString(), is_read: false, sender_email: 'f1@example.com', user_name: 'Nour Khelifi', user_photo: null, unread_count: '3' },
      ] },
    ]);
    visit('/dashboard');
    render(<App />);

    // what needs the client, most urgent first: a payment proof, then applications, then messages
    const todoHeading = await screen.findByRole('heading', { name: 'À traiter' });
    const todo = within(todoHeading.closest('section')).getAllByRole('link');
    expect(todo.map(a => a.getAttribute('href'))).toEqual(['/projects?project=3', '/projects?project=2', '/messages']);
    expect(within(todo[0]).getByText('Envoyez la preuve de paiement')).toBeInTheDocument();
    expect(within(todo[1]).getByText('2 candidatures à examiner')).toBeInTheDocument();
    expect(within(todo[2]).getByText('3 messages non lus')).toBeInTheDocument();

    // the project that needs paying is on the "payment" step of its progress rail
    const row = screen.getByRole('heading', { name: 'Mobile app' }).closest('li');
    expect(within(row).getByRole('list', { name: 'Avancement du projet' })).toBeInTheDocument();
    expect(row.querySelector('[aria-current="step"]')).toHaveTextContent('Paiement vérifié');
    expect(within(row).getByText(/D17, Flouci ou virement RIB/)).toBeInTheDocument();
  });

  test('is told so, with a retry, when their projects cannot be loaded', async () => {
    signIn(CLIENT);
    let healthy = false;
    let projectRequests = 0;
    mockApi([{ match: new RegExp(`^/api/projects/${email}$`), reply: projects }]);
    // a failing server: the projects request answers 500 until we say otherwise
    const original = global.fetch;
    global.fetch = (input, init) => {
      if (String(input).includes(`/projects/${email}`)) {
        projectRequests += 1;
        if (!healthy) return Promise.resolve({ ok: false, status: 500, headers: { get: () => 'application/json' }, json: async () => ({ error: 'x' }), text: async () => '{}' });
      }
      return original(input, init);
    };
    visit('/dashboard');
    render(<App />);

    // the hook asks twice (one retry after 1.5 s), then shows the message — real timers, so allow for the wait
    expect(await screen.findByRole('alert', {}, { timeout: 4000 })).toHaveTextContent(/Impossible de charger vos projets/);
    expect(projectRequests).toBe(2);

    healthy = true;
    screen.getByRole('button', { name: 'Réessayer' }).click();
    expect(await screen.findByRole('heading', { name: 'Mobile app' })).toBeInTheDocument();
  });

  test('opens the profile editor from /dashboard?tab=profile, and the form has real labels', async () => {
    signIn(CLIENT);
    mockApi();
    visit('/dashboard?tab=profile');
    render(<App />);

    expect(await screen.findByRole('tab', { name: 'Profil', selected: true })).toBeInTheDocument();
    expect(screen.getByLabelText('Nom complet')).toHaveValue('Sami Ben Ali');
    expect(screen.getByLabelText('Région')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sauvegarder le profil' })).toBeInTheDocument();
  });

  test('can open the publish dialog, which is named, labelled and announces missing fields', async () => {
    signIn(CLIENT);
    const api = mockApi([{ match: new RegExp(`^/api/projects/${email}`), reply: { rows: [], total: 0, totalPages: 1, page: 1 } }]);
    visit('/projects?post=1');
    render(<App />);

    const dialog = await screen.findByRole('dialog', { name: 'Publier un projet' });
    for (const field of within(dialog).getAllByRole('textbox')) {
      expect(field).toHaveAccessibleName();
    }
    within(dialog).getByRole('button', { name: 'Publier le projet' }).click();
    expect((await within(dialog).findAllByRole('alert')).length).toBeGreaterThanOrEqual(4);
    expect(api.callsTo(/^\/api\/projects$/, 'POST')).toHaveLength(0);          // nothing is sent while the form is incomplete
  });
});
