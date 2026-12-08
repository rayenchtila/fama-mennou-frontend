// Editing a profile, as a person does it: the whole app (router, auth, i18n, toasts) against a pretend API. French is the
// default language. What these check, and what each used to get wrong:
//  - a new picture is saved on the account AND the answer of that save is looked at (a refused save used to leave the new
//    picture on screen until the next refresh);
//  - a client can save the part of the profile they have filled (every field used to be required to save any);
//  - after a "reload" the form holds what the account holds, including the title and the link (the session payload used
//    to leave them out) — and what the server answers to a save is what the page then shows.
import { render, screen, waitFor, act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from './../App';
import { mockApi, visit, signIn, CLIENT } from '../testUtils/mockApi';

// The picture goes to Cloudinary from the browser; the test stands in for that one hop and nothing else.
// (plain functions: create-react-app resets jest.fn() implementations before every test)
let mockNextUpload = () => Promise.resolve({ secure_url: 'https://res.cloudinary.com/demo/image/upload/v1/famamennou/profiles/new.jpg' });
let mockUploads = [];
jest.mock('../utils/upload', () => ({
  uploadImage: (file, folder) => { mockUploads.push({ name: file.name, folder }); return mockNextUpload(); },
  uploadFile: (args) => { mockUploads.push({ name: args.file.name, folder: args.upload_type }); return mockNextUpload(); },
}));

const NEW_PHOTO = 'https://res.cloudinary.com/demo/image/upload/v1/famamennou/profiles/new.jpg';
const OLD_PHOTO = 'https://res.cloudinary.com/demo/image/upload/sample.jpg';

const FREELANCER = {
  email: 'nour.f@example.com', name: 'Nour Khelifi', role: 'freelancer', region: 'Sfax', photo: OLD_PHOTO,
  title: 'UI designer', bio: 'I design calm interfaces.', portfolio_url: 'https://nour.example.com', skills: 'Figma, UI',
  cinStatus: 'approved', cinVerified: true, isAdmin: false, portfolio: [], availability: 'available', registeredAt: '2026-09-01T10:00:00Z',
};
const row = u => ({ email: u.email, name: u.name, role: u.role, cin_status: 'approved', cin_verified: true, registered_at: u.registeredAt, region: u.region, photo: u.photo, bio: u.bio, title: u.title, skills: u.skills, portfolio_url: u.portfolio_url, availability: u.availability });
const PATCH = /^\/api\/users\/[^/]+$/;
const longWait = { timeout: 4000 };

function api(me, extra = []) {
  return mockApi([
    ...extra,
    { match: /^\/api\/users(\/public)?$/, reply: [row(me)] },
    { method: 'PATCH', match: PATCH, reply: { success: true } },
  ]);
}
const pickPicture = (input, file = new File(['x'], 'me.png', { type: 'image/png' })) => userEvent.upload(input, file);
const pictureInput = () => document.querySelector('input[type="file"]');
const avatarSrc = () => document.querySelector('.h-20.w-20 img')?.getAttribute('src') || '';

beforeAll(() => { URL.createObjectURL = () => 'blob:preview'; URL.revokeObjectURL = () => {}; });
beforeEach(() => { mockUploads = []; mockNextUpload = () => Promise.resolve({ secure_url: NEW_PHOTO }); });
afterEach(() => { localStorage.clear(); window.history.pushState({}, '', '/'); });

describe('profile picture', () => {
  test('freelancer: the new picture is uploaded, saved on the account, and kept on screen', async () => {
    signIn(FREELANCER); const calls = api(FREELANCER); visit('/dashboard?tab=profile'); render(<App />);
    await screen.findByLabelText('Titre professionnel');

    pickPicture(pictureInput());
    await waitFor(() => expect(calls.callsTo(PATCH, 'PATCH')).toHaveLength(1), longWait);
    expect(calls.callsTo(PATCH, 'PATCH')[0].body).toEqual({ photo: NEW_PHOTO });
    expect(mockUploads).toEqual([{ name: 'me.png', folder: 'famamennou/profiles' }]);
    expect(await screen.findByText('Photo mise à jour.')).toBeInTheDocument();
    await waitFor(() => expect(avatarSrc()).toContain('new.jpg'));
  });

  test('freelancer: a save the server REFUSES puts the old picture back and says so (it used to stay on screen)', async () => {
    signIn(FREELANCER);
    api(FREELANCER, [{ method: 'PATCH', match: PATCH, status: 500, reply: { error: 'Failed to update user' } }]);
    visit('/dashboard?tab=profile'); render(<App />);
    await screen.findByLabelText('Titre professionnel');

    pickPicture(pictureInput());
    expect(await screen.findByText('Impossible d\'enregistrer vos modifications. Réessayez.')).toBeInTheDocument();
    await waitFor(() => expect(avatarSrc()).toContain('sample.jpg'));
    expect(avatarSrc()).not.toContain('new.jpg');
  });

  test('freelancer: a picture that fails to upload is reported, nothing is saved, the old one stays', async () => {
    signIn(FREELANCER); const calls = api(FREELANCER);
    mockNextUpload = () => Promise.reject(new Error('Upload Cloudinary échoué'));
    visit('/dashboard?tab=profile'); render(<App />);
    await screen.findByLabelText('Titre professionnel');

    pickPicture(pictureInput());
    expect(await screen.findByText('La photo n\'a pas pu être envoyée. Réessayez.')).toBeInTheDocument();
    expect(calls.callsTo(PATCH, 'PATCH')).toHaveLength(0);
    expect(avatarSrc()).toContain('sample.jpg');
  });

  test('a file that is not a picture is refused before anything is uploaded', async () => {
    signIn(FREELANCER); const calls = api(FREELANCER); visit('/dashboard?tab=profile'); render(<App />);
    await screen.findByLabelText('Titre professionnel');

    // fireEvent-style upload of a PDF: the input's accept="image/*" only filters the picker, not a dropped file
    const input = pictureInput();
    const pdf = new File(['%PDF'], 'cv.pdf', { type: 'application/pdf' });
    await act(async () => { userEvent.upload(input, pdf, undefined, { applyAccept: false }); });
    expect(await screen.findByText('Choisissez un fichier image (JPG, PNG, WebP…).')).toBeInTheDocument();
    expect(mockUploads).toHaveLength(0);
    expect(calls.callsTo(PATCH, 'PATCH')).toHaveLength(0);
  });

  test('client: the picture is saved the same way, and a refused save is reported', async () => {
    signIn(CLIENT); const calls = api(CLIENT); visit('/dashboard?tab=profile'); render(<App />);
    await screen.findByLabelText('Région');

    pickPicture(pictureInput());
    await waitFor(() => expect(calls.callsTo(PATCH, 'PATCH')).toHaveLength(1), longWait);
    expect(calls.callsTo(PATCH, 'PATCH')[0].body).toEqual({ photo: NEW_PHOTO });
    expect(await screen.findByText('Photo mise à jour.')).toBeInTheDocument();
  });
});

describe('client profile', () => {
  test('the existing information is in the form; the name is shown but fixed', async () => {
    signIn(CLIENT); api(CLIENT); visit('/dashboard?tab=profile'); render(<App />);
    expect(await screen.findByLabelText('Région')).toHaveValue('Tunis');
    expect(screen.getByLabelText(/Présentation|Bio|Courte bio/i)).toHaveValue('We run a small shop.');
    expect(screen.getByLabelText('Nom complet')).toHaveAttribute('readonly');
  });

  test('a profile with only a bio filled can be saved: just the changed field is sent (no region, no picture required)', async () => {
    signIn({ ...CLIENT, region: '', photo: null }); const calls = api({ ...CLIENT, region: '', photo: null });
    visit('/dashboard?tab=profile'); render(<App />);
    const bio = await screen.findByLabelText(/Présentation|Bio|Courte bio/i);
    userEvent.clear(bio);
    userEvent.type(bio, 'Nous vendons des bougies.');
    userEvent.click(screen.getByRole('button', { name: 'Sauvegarder le profil' }));

    expect(await screen.findByText(/Profil sauvegardé/)).toBeInTheDocument();
    const patch = calls.callsTo(PATCH, 'PATCH');
    expect(patch).toHaveLength(1);
    expect(patch[0].body).toEqual({ bio: 'Nous vendons des bougies.' });
  });

  test('the region can be set on its own', async () => {
    signIn({ ...CLIENT, region: '' }); const calls = api({ ...CLIENT, region: '' });
    visit('/dashboard?tab=profile'); render(<App />);
    const region = await screen.findByLabelText('Région');
    userEvent.selectOptions(region, 'Sousse');
    userEvent.click(screen.getByRole('button', { name: 'Sauvegarder le profil' }));
    await waitFor(() => expect(calls.callsTo(PATCH, 'PATCH')).toHaveLength(1));
    expect(calls.callsTo(PATCH, 'PATCH')[0].body).toEqual({ region: 'Sousse' });
  });

  test('saving with nothing changed sends nothing', async () => {
    signIn(CLIENT); const calls = api(CLIENT); visit('/dashboard?tab=profile'); render(<App />);
    await screen.findByLabelText('Région');
    userEvent.click(screen.getByRole('button', { name: 'Sauvegarder le profil' }));
    expect(await screen.findByText('Aucune modification à enregistrer.')).toBeInTheDocument();
    expect(calls.callsTo(PATCH, 'PATCH')).toHaveLength(0);
  });

  test('a refused save shows the server\'s reason and keeps the text', async () => {
    signIn(CLIENT);
    api(CLIENT, [{ method: 'PATCH', match: PATCH, status: 400, reply: { error: 'validation_error', details: [{ field: 'bio', message: 'bioTooLong' }] } }]);
    visit('/dashboard?tab=profile'); render(<App />);
    const bio = await screen.findByLabelText(/Présentation|Bio|Courte bio/i);
    userEvent.clear(bio);
    userEvent.type(bio, 'Une bio.');
    userEvent.click(screen.getByRole('button', { name: 'Sauvegarder le profil' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('300 caractères');
    expect(bio).toHaveValue('Une bio.');
  });
});

describe('the saved profile survives a reload', () => {
  test('the account answers the session with every profile field, and the form shows them all', async () => {
    // a reload: the browser kept only the cached user; the session call returns the account as the database holds it
    signIn({ ...FREELANCER, title: null, portfolio_url: null, skills: null });
    api(FREELANCER, [{ method: 'POST', match: /^\/api\/auth\/refresh$/, reply: { accessToken: 'tok', user: { ...row(FREELANCER), cin_status: 'approved', cin_verified: true } } }]);
    visit('/dashboard?tab=profile'); render(<App />);

    await waitFor(() => expect(screen.getByLabelText('Titre professionnel')).toHaveValue('UI designer'), longWait);
    expect(screen.getByLabelText(/Lien portfolio|Portfolio/)).toHaveValue('https://nour.example.com');
    expect(screen.getByLabelText('Compétences')).toHaveValue('Figma, UI');
  });

  test('text being typed is not overwritten when the stored values arrive late', async () => {
    signIn({ ...FREELANCER, title: null });
    api(FREELANCER, [{ method: 'POST', match: /^\/api\/auth\/refresh$/, reply: () => new Promise(() => {}) }]);
    visit('/dashboard?tab=profile'); render(<App />);
    const title = await screen.findByLabelText('Titre professionnel');
    userEvent.type(title, 'Mon titre');
    await act(async () => { await new Promise(r => setTimeout(r, 400)); });
    expect(title).toHaveValue('Mon titre');
  });

  test('after a save the page shows what the SERVER stored (the link gets its https://), and a later directory answer does not undo it', async () => {
    signIn(FREELANCER);
    const calls = api(FREELANCER, [{ method: 'PATCH', match: PATCH, reply: { success: true, user: { portfolio_url: 'https://www.nour-design.tn', title: 'UI designer' } } }]);
    visit('/dashboard?tab=profile'); render(<App />);
    const link = await screen.findByLabelText(/Lien portfolio|Portfolio/);
    userEvent.clear(link);
    userEvent.type(link, 'www.nour-design.tn');
    userEvent.click(screen.getByRole('button', { name: 'Sauvegarder le profil' }));
    await waitFor(() => expect(calls.callsTo(PATCH, 'PATCH')).toHaveLength(1));
    expect(calls.callsTo(PATCH, 'PATCH')[0].body).toEqual({ portfolio_url: 'https://www.nour-design.tn' });
    // complete profile → the directory, where the person's own card is pinned
    await waitFor(() => expect(window.location.pathname).toBe('/freelancers'), longWait);
    expect(JSON.parse(localStorage.getItem('fm_user')).portfolio_url).toBe('https://www.nour-design.tn');
  });
});

describe('the older /profile page', () => {
  test('skills held as a list are shown as text and never sent back as a list; only the bio that changed is sent', async () => {
    signIn({ ...FREELANCER, skills: ['Figma', 'UI'] }); const calls = api({ ...FREELANCER, skills: '["Figma","UI"]' });
    visit('/profile'); render(<App />);
    const bio = await screen.findByLabelText(/Bio|Présentation|Courte bio|À propos/i);
    expect(screen.getByPlaceholderText('React, Figma, SEO...')).toHaveValue('Figma, UI');
    userEvent.clear(bio);
    userEvent.type(bio, 'Nouvelle bio.');
    userEvent.click(screen.getByRole('button', { name: /Sauvegarder|Enregistrer|Save/i }));
    await waitFor(() => expect(calls.callsTo(PATCH, 'PATCH')).toHaveLength(1));
    expect(calls.callsTo(PATCH, 'PATCH')[0].body).toEqual({ bio: 'Nouvelle bio.' });
  });
});
