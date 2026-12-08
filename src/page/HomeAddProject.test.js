// "Add your project" on the home page. A visitor fills the form BEFORE having an account; pressing the button asks them to sign in
// or up with Google (the project is kept, nothing is created or published yet); only once a client is signed in is the project
// sent. Rendered inside the whole app against a pretend API; French is the default language.
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import App from './../App';
import { mockApi, visit, signIn, CLIENT } from '../testUtils/mockApi';

// The Google pop-up and the Cloudflare check do not exist in a test browser: the first answers at once, the second hands out a token.
jest.mock('@react-oauth/google', () => ({
  GoogleOAuthProvider: ({ children }) => children,
  useGoogleLogin: ({ onSuccess }) => () => onSuccess({ access_token: 'g-token' }),
}));
jest.mock('../components/auth/Turnstile', () => {
  const React = require('react');
  return React.forwardRef(function MockTurnstile(props, ref) {
    React.useImperativeHandle(ref, () => ({ getToken: async () => 'stub-token', reset: () => {} }));
    return null;
  });
});

const NEW_CLIENT = { email: 'nour.client@gmail.com', name: 'Nour Gharbi', role: 'client', cin_status: 'approved', cin_verified: true, status_seen: true, registered_at: '2026-12-08T10:00:00Z' };
const TYPED = { title: 'Site vitrine pour mon atelier', description: 'Deux pages, en français et en arabe.', budget: '450', experience: '3-5 ans', period: 'De 1 à 2 semaines' };
const DRAFT_KEY = 'fm_project_draft';
const INTENT_KEY = 'fm_project_publish_intent';
const longWait = { timeout: 4000 };

const api = (extra = []) => mockApi([
  ...extra,
  // Google: asked to create → the account exists (no session); then the ordinary log-in → the client and a token.
  { match: /^\/api\/auth\/google$/, reply: ({ body }) => (body && body.signup ? { success: true, registered: true } : { success: true, user: NEW_CLIENT, accessToken: 'tok' }) },
  { method: 'POST', match: /^\/api\/projects$/, reply: ({ body }) => ({ id: 77, ...body }) },
]);

const form = () => screen.getByRole('form', { name: /ajoutez votre projet/i });
const field = (name) => form().querySelector(`[name="${name}"]`);
function fillIn(values = TYPED) {
  for (const [name, value] of Object.entries(values)) fireEvent.change(field(name), { target: { value } });
}
const submit = () => fireEvent.click(screen.getByTestId('home-add-submit'));
const posts = (net) => net.callsTo(/^\/api\/projects$/, 'POST');

afterEach(() => { localStorage.clear(); sessionStorage.clear(); window.history.pushState({}, '', '/'); });

describe('a visitor who is not signed in', () => {
  test('sees the section on the home page, with its five required fields and the Google call to action', async () => {
    api(); visit('/'); render(<App />);

    expect(await screen.findByRole('heading', { level: 2, name: "Ajoutez votre projet en moins d'une minute" }, longWait)).toBeInTheDocument();
    for (const name of ['title', 'description', 'budget', 'experience', 'period']) expect(field(name)).toBeInTheDocument();
    expect(within(form()).queryByText(/facultatif/i)).not.toBeInTheDocument();       // nothing on this form is optional
    expect(within(form()).getByLabelText(/expérience/i)).toBe(field('experience'));
    expect(within(form()).getByLabelText(/période/i)).toBe(field('period'));
    expect(screen.getByTestId('home-add-submit')).toHaveTextContent('Continuer avec Google pour publier');
    expect(screen.getByText(/Aucun compte n'est créé avant/)).toBeInTheDocument();
  });

  test('is told what is missing, and nothing opens, when the form is incomplete', async () => {
    const net = api(); visit('/'); render(<App />);
    await screen.findByRole('heading', { level: 2, name: "Ajoutez votre projet en moins d'une minute" }, longWait);

    submit();
    expect(within(form()).getAllByRole('alert')).toHaveLength(5);                    // title, description, budget, experience, period
    expect(field('title')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(sessionStorage.getItem(INTENT_KEY)).toBeNull();
    expect(posts(net)).toHaveLength(0);

    fillIn({ title: 'x', description: 'y', budget: '0', experience: '3-5 ans', period: 'De 1 à 2 semaines' });   // a budget of zero is not a budget
    submit();
    expect(within(form()).getAllByRole('alert')).toHaveLength(1);
    expect(field('budget')).toHaveAttribute('aria-invalid', 'true');
  });

  test('the experience level and the period cannot be skipped: each one is named, focused, and cleared once chosen', async () => {
    const net = api(); visit('/'); render(<App />);
    await screen.findByRole('heading', { level: 2, name: "Ajoutez votre projet en moins d'une minute" }, longWait);

    fillIn({ title: TYPED.title, description: TYPED.description, budget: TYPED.budget });   // everything but the two lists
    submit();
    expect(within(form()).getAllByRole('alert')).toHaveLength(2);
    expect(field('experience')).toHaveAttribute('aria-invalid', 'true');
    expect(field('period')).toHaveAttribute('aria-invalid', 'true');
    await waitFor(() => expect(field('experience')).toHaveFocus());                  // the first thing to fix
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(sessionStorage.getItem(INTENT_KEY)).toBeNull();
    expect(posts(net)).toHaveLength(0);

    fillIn({ experience: TYPED.experience });                                        // choosing one clears its message only
    expect(field('experience')).not.toHaveAttribute('aria-invalid');
    expect(within(form()).getAllByRole('alert')).toHaveLength(1);
    submit();
    expect(field('period')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    fillIn({ period: TYPED.period }); submit();                                      // both chosen → on to Google
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
  });

  test('a draft saved before these fields became required still asks for them', async () => {
    localStorage.setItem(DRAFT_KEY, JSON.stringify({ title: TYPED.title, description: TYPED.description, budget: '450' }));
    api(); visit('/'); render(<App />);
    await screen.findByRole('heading', { level: 2, name: "Ajoutez votre projet en moins d'une minute" }, longWait);
    expect(field('title')).toHaveValue(TYPED.title);
    submit();
    expect(within(form()).getAllByRole('alert')).toHaveLength(2);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  test('keeps what they type on the device, and finds it again after a reload', async () => {
    api(); visit('/'); const first = render(<App />);
    await screen.findByRole('heading', { level: 2, name: "Ajoutez votre projet en moins d'une minute" }, longWait);
    fillIn();
    expect(JSON.parse(localStorage.getItem(DRAFT_KEY))).toMatchObject(TYPED);
    first.unmount();

    api(); render(<App />);
    await screen.findByRole('heading', { level: 2, name: "Ajoutez votre projet en moins d'une minute" }, longWait);
    expect(field('title')).toHaveValue(TYPED.title);
    expect(field('description')).toHaveValue(TYPED.description);
    expect(field('budget')).toHaveValue(450);
  });

  test('a quick budget button fills the amount', async () => {
    api(); visit('/'); render(<App />);
    await screen.findByRole('heading', { level: 2, name: "Ajoutez votre projet en moins d'une minute" }, longWait);
    fireEvent.click(within(form()).getByRole('button', { name: '300 TND' }));
    expect(field('budget')).toHaveValue(300);
  });

  test('pressing Publish opens the Google sign-up for clients — and publishes nothing yet', async () => {
    const net = api(); visit('/'); render(<App />);
    await screen.findByRole('heading', { level: 2, name: "Ajoutez votre projet en moins d'une minute" }, longWait);

    fillIn(); submit();
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByRole('button', { name: /S'inscrire avec Google/ })).toBeInTheDocument();   // the client side, no form to fill
    expect(within(dialog).queryByLabelText(/mot de passe/i)).not.toBeInTheDocument();
    expect(posts(net)).toHaveLength(0);
    expect(net.callsTo(/\/auth\/google$/)).toHaveLength(0);                          // no account is created before the Google tap
    expect(sessionStorage.getItem(INTENT_KEY)).not.toBeNull();
    expect(JSON.parse(localStorage.getItem(DRAFT_KEY))).toMatchObject(TYPED);
  });

  test('signs up with Google and the project they wrote is published, exactly once, then they land on it', async () => {
    const net = api(); visit('/'); render(<App />);
    await screen.findByRole('heading', { level: 2, name: "Ajoutez votre projet en moins d'une minute" }, longWait);

    fillIn(); submit();
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: /S'inscrire avec Google/ }));

    await waitFor(() => expect(posts(net)).toHaveLength(1), longWait);
    expect(posts(net)[0].body).toEqual({
      title: TYPED.title, description: TYPED.description, budget: '450', experience: TYPED.experience, period: TYPED.period, keywords: '',
    });
    // the account was created first (signup: true), then signed in — and only then was the project sent
    const google = net.callsTo(/\/auth\/google$/);
    expect(google.map(c => !!c.body.signup)).toEqual([true, false]);
    expect(net.calls.indexOf(posts(net)[0])).toBeGreaterThan(net.calls.indexOf(google[1]));
    await waitFor(() => expect(window.location.pathname).toBe('/projects'), longWait);
    expect(window.location.search).toBe('?project=77');
    expect(localStorage.getItem(DRAFT_KEY)).toBeNull();                              // the draft is spent
    expect(sessionStorage.getItem(INTENT_KEY)).toBeNull();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  test('closing the dialog without signing in publishes nothing and withdraws the request, but keeps the draft', async () => {
    const net = api(); visit('/'); render(<App />);
    await screen.findByRole('heading', { level: 2, name: "Ajoutez votre projet en moins d'une minute" }, longWait);

    fillIn(); submit();
    await screen.findByRole('dialog');
    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(sessionStorage.getItem(INTENT_KEY)).toBeNull();
    expect(JSON.parse(localStorage.getItem(DRAFT_KEY))).toMatchObject(TYPED);
    expect(posts(net)).toHaveLength(0);
  });
});

describe('a signed-in client', () => {
  test('publishes straight away — no dialog — and lands on the project', async () => {
    signIn(CLIENT);
    const net = api(); visit('/'); render(<App />);

    expect(await screen.findByRole('heading', { level: 2, name: 'Publier un nouveau projet' }, longWait)).toBeInTheDocument();
    expect(screen.getByTestId('home-add-submit')).toHaveTextContent('Publier mon projet');
    fillIn(); submit();

    await waitFor(() => expect(posts(net)).toHaveLength(1), longWait);
    expect(posts(net)[0].body).toMatchObject({ title: TYPED.title, budget: '450' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await waitFor(() => expect(window.location.pathname).toBe('/projects'), longWait);
    expect(window.location.search).toBe('?project=77');
    expect(localStorage.getItem(DRAFT_KEY)).toBeNull();
  });

  test('when the server refuses, says so and keeps the project they wrote', async () => {
    signIn(CLIENT);
    const net = api([{ method: 'POST', match: /^\/api\/projects$/, status: 500, reply: { error: 'internal_error' } }]);
    visit('/'); render(<App />);
    await screen.findByRole('heading', { level: 2, name: 'Publier un nouveau projet' }, longWait);

    fillIn(); submit();
    expect(await within(form()).findByRole('alert')).toHaveTextContent(/brouillon est conservé/);
    expect(posts(net)).toHaveLength(1);
    expect(JSON.parse(localStorage.getItem(DRAFT_KEY))).toMatchObject(TYPED);
    expect(window.location.pathname).toBe('/');
  });
});

describe('a freelancer', () => {
  test('is not offered the form — freelancers do not post projects', async () => {
    signIn({ ...CLIENT, role: 'freelancer', email: 'nour.f@example.com', cinStatus: 'approved' });
    api(); visit('/'); render(<App />);

    await screen.findByRole('heading', { level: 1 }, longWait);
    expect(screen.queryByTestId('home-add-submit')).not.toBeInTheDocument();
  });
});
