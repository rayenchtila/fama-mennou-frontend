import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import '../../i18n';
import TalentScene, { PEOPLE } from './TalentScene';

const rows = Array.from({ length: 10 }, (_, i) => ({ id: i + 1, name: `Membre${i + 1} Nom`, title: 'Designer', photo: `https://res.cloudinary.com/x/image/upload/v1/p${i + 1}.jpg` }));
const answer = (list, ok = true) => { global.fetch = jest.fn(url => (String(url).includes('/stats') ? Promise.resolve({ ok, json: async () => ({ verified_freelancers: 80 }) }) : ok ? Promise.resolve({ ok, json: async () => ({ rows: list }) }) : Promise.reject(new Error('offline')))); };
let broken = () => false;
beforeEach(() => { broken = () => false; global.Image = class { set src(v) { setTimeout(() => (broken(v) ? this.onerror() : this.onload()), 0); } }; });
const show = () => render(<MemoryRouter><TalentScene /></MemoryRouter>);
const scrollTo = (section, p) => act(async () => {
  section.getBoundingClientRect = () => ({ top: -p * 2000, height: 2000 + window.innerHeight });
  fireEvent.scroll(window);
  await new Promise(r => window.requestAnimationFrame(r));
});

describe('the held scene of the Home page', () => {
  test('question, answer, line-up follow the scroll, both ways', async () => {
    answer(rows);
    const { container } = show();
    await screen.findByText('Membre1');
    const s = container.querySelector('section');
    for (const [p, beat] of [[0, '0'], [0.4, '1'], [0.9, '2'], [0.4, '1']]) { await scrollTo(s, p); expect(s).toHaveAttribute('data-beat', beat); }
  });

  test('shows members by first name, skips test accounts and photos that do not load', async () => {
    answer([{ id: 99, name: 'Test Compte', photo: 'https://res.cloudinary.com/x/image/upload/v1/t.jpg' }, ...rows]);
    broken = src => /p1\.jpg/.test(src);
    const { container } = show();
    await screen.findByText('Membre2');
    expect(container.querySelectorAll('figure')).toHaveLength(PEOPLE);
    expect(container).not.toHaveTextContent(/Test|Nom/);
    expect(screen.queryByText('Membre1')).toBeNull();
    expect(screen.getByText('Membre9')).toBeInTheDocument();
  });

  test('when the CDN refuses face crops, the plain photo is used', async () => {
    answer(rows);
    broken = src => src.includes('g_face');
    const { container } = show();
    await screen.findByText('Membre1');
    expect(container.querySelector('img').src).toContain('/upload/f_auto,q_auto/');
  });

  test('uses the live number and leads to the directory', async () => {
    answer(rows);
    show();
    expect(await screen.findByText('80 freelancers vérifiés, partout en Tunisie')).toBeInTheDocument();
    expect(screen.getByText('Voir les profils').closest('a')).toHaveAttribute('href', '/freelancers');
  });

  test.each([['the server is down', () => answer([], false)], ['the photos do not load', () => { answer(rows); broken = () => true; }]])('no scene when %s', async (_, given) => {
    given();
    const { container } = show();
    await act(async () => { await new Promise(r => setTimeout(r, 60)); });
    expect(container).toBeEmptyDOMElement();
  });

  test('reduced motion: no scene, the finished line-up at once', async () => {
    answer(rows);
    const was = window.matchMedia;
    window.matchMedia = () => ({ matches: true, addListener() {}, removeListener() {} });
    const { container } = show();
    await screen.findByText('Membre1');
    await waitFor(() => expect(container.querySelector('section')).toHaveAttribute('data-beat', '2'));
    window.matchMedia = was;
  });
});
