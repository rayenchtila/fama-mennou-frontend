// The chat, rendered inside the whole app (router, auth, i18n, toasts) against a pretend API. French is the default
// language. The signed-in client's address has CAPITALS on purpose: the server stores and returns every address
// lower-cased, and the chat used to compare the two as-is — so for such an account its own messages looked like the
// other person's, and "typing…" never matched the open conversation.
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from './../App';
import { mockApi, visit, signIn } from '../testUtils/mockApi';

const ME = {
  email: 'Sarra.Client@Example.com', name: 'Sarra Ben Ali', role: 'client', region: 'Tunis', bio: 'Boutique en ligne.', photo: null,
  cinStatus: 'approved', cinVerified: true, isAdmin: false, skills: null, portfolio: [], availability: 'available', registeredAt: '2026-09-01T10:00:00Z',
};
const OMAR = { email: 'omar@example.com', name: 'Omar Trabelsi', role: 'freelancer', cin_status: 'approved', cin_verified: true, region: 'Sfax', photo: null };
const meKey = encodeURIComponent(ME.email);
const omarKey = encodeURIComponent(OMAR.email);
const at = new Date().toISOString();

const thread = [
  { id: 1, sender_email: 'sarra.client@example.com', receiver_email: OMAR.email, content: 'Bonjour Omar', is_read: true, created_at: at },
  { id: 2, sender_email: OMAR.email, receiver_email: 'sarra.client@example.com', content: 'Bonjour Sarra', is_read: true, created_at: at },
];

function api(extra = []) {
  return mockApi([
    ...extra,                                   // overrides first: the first route that matches answers
    { match: new RegExp(`^/api/messages/conversations/${meKey}$`), reply: [
      { other_email: OMAR.email, last_message: 'Bonjour Omar', created_at: at, is_read: true, sender_email: 'sarra.client@example.com', user_name: OMAR.name, user_photo: null, unread_count: '0' },
    ] },
    { match: new RegExp(`^/api/messages/${meKey}/${omarKey}$`), reply: thread },
    { method: 'PATCH', match: /^\/api\/messages\/read\//, reply: { success: true } },
    { method: 'POST', match: /^\/api\/messages\/(typing|stop-typing)$/, reply: { success: true } },
    { match: /^\/api\/users(\/public)?$/, reply: [OMAR] },
  ]);
}

const composer = () => screen.findByLabelText('Écrire un message…');
const longWait = { timeout: 4000 };

// jsdom has no object URLs (the chat previews a picked picture with one); a browser does
beforeAll(() => { URL.createObjectURL = () => 'blob:preview'; URL.revokeObjectURL = () => {}; });
afterEach(() => { localStorage.clear(); window.history.pushState({}, '', '/'); });

describe('an account whose address has capitals', () => {
  test('recognises its own messages (right side) and the other person\'s (left side)', async () => {
    signIn(ME); api(); visit(`/messages?with=${encodeURIComponent('Omar@Example.com')}`); render(<App />);

    const mine = await screen.findByText('Bonjour Omar', {}, longWait);
    const theirs = await screen.findByText('Bonjour Sarra');
    expect(mine.closest('.w-full')).toHaveClass('justify-end');
    expect(theirs.closest('.w-full')).toHaveClass('justify-start');
  });

  test('opens the thread of the lower-cased address, whatever capitals the link carried', async () => {
    signIn(ME); const calls = api(); visit(`/messages?with=${encodeURIComponent('Omar@Example.com')}`); render(<App />);

    await screen.findByText('Bonjour Omar', {}, longWait);
    expect(calls.callsTo(new RegExp(`^/api/messages/${meKey}/${omarKey}$`), 'GET').length).toBeGreaterThan(0);
    expect(calls.callsTo(/^\/api\/messages\/Sarra/, 'GET').filter(c => /Omar%40Example/.test(c.path))).toHaveLength(0);
  });

  test('the conversation list says "Vous :" for the last message she wrote', async () => {
    signIn(ME); api(); visit('/messages'); render(<App />);

    expect(await screen.findByText(/Vous :/, {}, longWait)).toBeInTheDocument();
  });
});

describe('typing indicator', () => {
  test('announces "typing" once for a whole burst of keystrokes, not once per key', async () => {
    signIn(ME); const calls = api(); visit(`/messages?with=${omarKey}`); render(<App />);

    const box = await composer();
    // The announcement is limited to one per 2.5 s. Freeze the clock for the burst, so a slow machine cannot stretch 52
    // keystrokes over two such windows.
    const realNow = Date.now; const frozen = realNow();
    Date.now = () => frozen;
    try { userEvent.type(box, 'Bonjour, je voudrais un devis pour mon site vitrine.'); }   // 52 keystrokes
    finally { Date.now = realNow; }
    expect(calls.callsTo(/^\/api\/messages\/typing$/, 'POST')).toHaveLength(1);
    expect(calls.callsTo(/^\/api\/messages\/typing$/, 'POST')[0].body).toMatchObject({ to: OMAR.email });
  });

  test('emptying the field retracts it; a field that was never announced sends nothing', async () => {
    signIn(ME); const calls = api(); visit(`/messages?with=${omarKey}`); render(<App />);

    const box = await composer();
    fireEvent.change(box, { target: { value: '' } });                                // nothing was announced → nothing to retract
    expect(calls.callsTo(/^\/api\/messages\/stop-typing$/, 'POST')).toHaveLength(0);

    userEvent.type(box, 'abc');
    expect(calls.callsTo(/^\/api\/messages\/typing$/, 'POST')).toHaveLength(1);
    userEvent.clear(box);
    await waitFor(() => expect(calls.callsTo(/^\/api\/messages\/stop-typing$/, 'POST')).toHaveLength(1));
  });

  test('sending the message retracts it too', async () => {
    signIn(ME); const calls = api([{ method: 'POST', match: /^\/api\/messages$/, reply: { id: 3 } }]); visit(`/messages?with=${omarKey}`); render(<App />);

    const box = await composer();
    userEvent.type(box, 'ok');
    fireEvent.keyDown(box, { key: 'Enter', code: 'Enter' });
    await waitFor(() => expect(calls.callsTo(/^\/api\/messages$/, 'POST')).toHaveLength(1));
    await waitFor(() => expect(calls.callsTo(/^\/api\/messages\/stop-typing$/, 'POST')).toHaveLength(1));
  });
});

describe('sending', () => {
  test('a refused message comes back into the box with the reason, instead of vanishing', async () => {
    signIn(ME); api([{ method: 'POST', match: /^\/api\/messages$/, status: 429, reply: { error: 'too_many_requests' } }]);
    visit(`/messages?with=${omarKey}`); render(<App />);

    const box = await composer();
    userEvent.type(box, 'Merci beaucoup');
    fireEvent.keyDown(box, { key: 'Enter', code: 'Enter' });

    expect(await screen.findByText('Trop de requêtes en peu de temps — patientez un instant puis réessayez.')).toBeInTheDocument();
    await waitFor(() => expect(box).toHaveValue('Merci beaucoup'));
  });

  test('a picture that fails to upload sends NOTHING (it used to go out as an empty message) and the draft survives', async () => {
    signIn(ME);
    const calls = api([{ method: 'POST', match: /^\/api\/uploads\/image$/, status: 500, reply: { error: 'upload_failed' } }]);
    visit(`/messages?with=${omarKey}`); render(<App />);

    const box = await composer();
    const picker = document.querySelector('input[type="file"]');
    userEvent.upload(picker, new File(['x'], 'photo.png', { type: 'image/png' }));
    userEvent.type(box, 'voici la photo');
    fireEvent.keyDown(box, { key: 'Enter', code: 'Enter' });

    expect(await screen.findByText('Le fichier n\'a pas pu être envoyé. Réessayez.')).toBeInTheDocument();
    expect(calls.callsTo(/^\/api\/messages$/, 'POST')).toHaveLength(0);
    await waitFor(() => expect(box).toHaveValue('voici la photo'));
  });

  test('a pending client is told why (existing behaviour kept)', async () => {
    signIn(ME); api([{ method: 'POST', match: /^\/api\/messages$/, status: 403, reply: { error: 'accountPendingApproval' } }]);
    visit(`/messages?with=${omarKey}`); render(<App />);

    const box = await composer();
    userEvent.type(box, 'Bonjour');
    fireEvent.keyDown(box, { key: 'Enter', code: 'Enter' });
    expect(await screen.findByText(/en attente d'approbation/)).toBeInTheDocument();
    await waitFor(() => expect(box).toHaveValue('Bonjour'));
  });
});
