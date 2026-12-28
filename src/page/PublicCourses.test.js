// Courses are public: a visitor can browse the catalogue and read any course page. Watching a lesson, enrolling and
// writing to the instructor still need an account — the course page asks for one (the log-in dialog opens on top of the
// page they were reading) instead of bouncing them to the home page. The lesson player stays private.
// The default language is French, so the assertions read the copy a visitor actually sees.
import { render, screen, within, fireEvent, waitFor } from '@testing-library/react';
import App from './../App';
import { mockApi, visit, signIn, CLIENT } from '../testUtils/mockApi';

const COURSE = {
  id: 7, title: 'Design de produit', description: 'Un cours pour apprendre à concevoir.', creator_email: 'leila.prof@example.com',
  instructor_name: 'Leila Mansour', category: 'Design', full_price: '120.00', discount_pct: 0, avg_rating: '4.5',
  total_students: 12, lesson_count: 2, review_count: 0, total_duration_min: 30, is_published: true, status: 'approved',
};
const FREE_COURSE = { ...COURSE, id: 8, title: 'Initiation gratuite', full_price: '0.00' };
// What the real server sends a visitor: the free preview plays, the paid lesson has its video withheld.
const LESSONS = [
  { id: 1, course_id: 7, title: 'Introduction au design', status: 'approved', is_free_preview: true, video_url: 'https://cdn.example/intro.mp4', duration_min: 10 },
  { id: 2, course_id: 7, title: 'Module avancé', status: 'approved', is_free_preview: false, video_url: null, locked: true, duration_min: 20 },
];

const api = (extra = []) => mockApi([
  ...extra,
  { match: /^\/api\/courses\/stats/, reply: { courses: 2, categories: 1, instructors: 1, enrollments: 12 } },
  { match: /^\/api\/courses\?/, reply: { rows: [COURSE, FREE_COURSE], total: 2, totalPages: 1 } },
  { match: /^\/api\/courses\/7$/, reply: COURSE },
  { match: /^\/api\/courses\/8$/, reply: FREE_COURSE },
  { match: /^\/api\/lessons\/course\/7$/, reply: LESSONS },
]);
const personalCalls = /course-purchases\/user|course-requests\/status/;
const longWait = { timeout: 4000 };

afterEach(() => { localStorage.clear(); window.history.pushState({}, '', '/'); });

describe('a visitor who is not signed in', () => {
  test('can browse the catalogue — no log-in dialog, no redirect', async () => {
    api(); visit('/courses'); render(<App />);

    expect(await screen.findByText('Design de produit', {}, longWait)).toBeInTheDocument();
    expect(screen.getByText('Initiation gratuite')).toBeInTheDocument();
    expect(window.location.pathname).toBe('/courses');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  test('"show more" adds the next courses under the first ones', async () => {
    const many = [...Array(14)].map((_, i) => ({ ...COURSE, id: 100 + i, title: `Formation ${i + 1}` }));
    api([
      { match: /^\/api\/courses\?.*page=1&/, reply: { rows: many.slice(0, 12), total: 14, totalPages: 2 } },
      { match: /^\/api\/courses\?.*page=2&/, reply: { rows: many.slice(11), total: 14, totalPages: 2 } },
    ]); visit('/courses'); render(<App />);

    fireEvent.click(await screen.findByRole('button', { name: 'Afficher 2 de plus' }, longWait));
    expect(await screen.findByText('Formation 14')).toBeInTheDocument();
    expect(screen.getAllByText('Formation 12')).toHaveLength(1);               // sent twice, shown once
    expect(screen.getByText('Formation 1')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /de plus/ })).not.toBeInTheDocument();
  });

  test('can read a course page: price, curriculum with the paid lesson locked, and a hint about the account', async () => {
    const net = api(); visit('/courses/7'); render(<App />);

    expect(await screen.findByRole('heading', { level: 1, name: 'Design de produit' }, longWait)).toBeInTheDocument();
    expect(await screen.findByText('Introduction au design')).toBeInTheDocument();
    expect(screen.getByText('Module avancé')).toBeInTheDocument();
    expect(screen.getByTestId('cdp-login-hint')).toHaveTextContent(/connectez-vous ou créez un compte/i);
    expect(window.location.pathname).toBe('/courses/7');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    // a visitor has no purchases or requests to look up, so none are asked for
    expect(net.callsTo(personalCalls)).toHaveLength(0);
  });

  test('is asked to log in — on the course page — when they try to buy, and nothing is bought', async () => {
    const net = api(); visit('/courses/7'); render(<App />);

    await screen.findByRole('heading', { level: 1, name: 'Design de produit' }, longWait);
    fireEvent.click(screen.getByRole('button', { name: 'Acheter le cours' }));

    const dialog = await screen.findByRole('dialog');
    expect(dialog).toHaveAttribute('aria-labelledby', 'auth-title');
    expect(window.location.pathname).toBe('/courses/7');                        // still on the course, not sent home
    expect(net.callsTo(/course-purchases|course-requests/, 'POST')).toHaveLength(0);
  });

  test('is asked to log in when they try to enroll in a free course', async () => {
    const net = api(); visit('/courses/8'); render(<App />);

    await screen.findByRole('heading', { level: 1, name: 'Initiation gratuite' }, longWait);
    fireEvent.click(screen.getByRole('button', { name: "S'inscrire gratuitement" }));

    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    expect(window.location.pathname).toBe('/courses/8');
    expect(net.callsTo(/course-purchases|course-requests|\/messages/, 'POST')).toHaveLength(0);
  });

  test('cannot open a lesson — even the free preview — without logging in first', async () => {
    api(); visit('/courses/7'); render(<App />);

    fireEvent.click(await screen.findByText('Introduction au design', {}, longWait));
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    expect(window.location.pathname).toBe('/courses/7');                        // the player was not opened
  });

  test('is asked to log in before writing to the instructor', async () => {
    api(); visit('/courses/7'); render(<App />);

    await screen.findByRole('heading', { level: 1, name: 'Design de produit' }, longWait);
    fireEvent.click(screen.getByRole('button', { name: /contacter/i }));
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    expect(window.location.pathname).toBe('/courses/7');
  });

  test('is still sent home and asked to log in when they open a lesson player address directly', async () => {
    api(); visit('/courses/7/lesson/1'); render(<App />);

    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    expect(window.location.pathname).toBe('/');
  });
});

describe('a signed-in client', () => {
  test('sees no log-in hint, and their purchases and request status are looked up', async () => {
    signIn(CLIENT);
    const net = api(); visit('/courses/7'); render(<App />);

    await screen.findByRole('heading', { level: 1, name: 'Design de produit' }, longWait);
    await waitFor(() => expect(net.callsTo(personalCalls).length).toBeGreaterThan(0));
    expect(screen.queryByTestId('cdp-login-hint')).not.toBeInTheDocument();
    expect(within(document.body).queryByRole('dialog')).not.toBeInTheDocument();
  });

  // The server's single-course answer had no lesson_count, so every enrolment stopped at "no lessons yet".
  test('can enrol in a free course even when the server sends no lesson count', async () => {
    signIn(CLIENT);
    const { lesson_count, ...noCount } = FREE_COURSE;
    const net = api([
      { match: /^\/api\/courses\/8$/, reply: noCount },
      { match: /^\/api\/lessons\/course\/8$/, reply: LESSONS },
      { method: 'POST', match: /^\/api\/course-purchases$/, reply: { success: true } },
    ]); visit('/courses/8'); render(<App />);

    expect(await screen.findByText('Introduction au design', {}, longWait)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: "S'inscrire gratuitement" }));
    await waitFor(() => expect(net.callsTo(/^\/api\/course-purchases$/, 'POST')).toHaveLength(1));
    expect(await screen.findByText('Inscription réussie !')).toBeInTheDocument();
  });

  test('a course discounted by 100 % is free: it enrols directly, with no payment request', async () => {
    signIn(CLIENT);
    const net = api([
      { match: /^\/api\/courses\/7$/, reply: { ...COURSE, discount_pct: 100 } },
      { method: 'POST', match: /^\/api\/course-purchases$/, reply: { success: true } },
    ]); visit('/courses/7'); render(<App />);

    fireEvent.click(await screen.findByRole('button', { name: "S'inscrire gratuitement" }, longWait));
    await waitFor(() => expect(net.callsTo(/^\/api\/course-purchases$/, 'POST')).toHaveLength(1));
    expect(net.callsTo(/course-requests/, 'POST')).toHaveLength(0);
  });

  test('a course that really has no lessons cannot be enrolled in', async () => {
    signIn(CLIENT);
    const net = api([
      { match: /^\/api\/courses\/8$/, reply: { ...FREE_COURSE, lesson_count: 0 } },
    ]); visit('/courses/8'); render(<App />);

    fireEvent.click(await screen.findByRole('button', { name: "S'inscrire gratuitement" }, longWait));
    expect(await screen.findByText(/pas encore de leçons/)).toBeInTheDocument();
    expect(net.callsTo(/course-purchases$/, 'POST')).toHaveLength(0);
  });
});
