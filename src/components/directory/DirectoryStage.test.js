import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import '../../i18n';
import DirectoryStage from './DirectoryStage';

const person = (i, extra) => ({ id: i, email: `m${i}@x.tn`, name: `Membre${i} Nom`, title: `Métier ${i} | React, Vue`, region: 'Tunis', photo: null, ...extra });
const answer = rows => { global.fetch = jest.fn(() => Promise.resolve({ json: () => Promise.resolve({ rows }) })); };
const base = {
  title: 'Titre', subtitle: 'Sous-titre', search: '', placeholder: 'Chercher', filterLabel: 'Filtrer', facts: [{ value: 80, label: 'vérifiés' }],
  region: { value: '', onChange: () => {}, options: ['Tunis', 'Sfax'], allLabel: 'Toute la Tunisie', label: 'Région' },
};
const show = props => render(<MemoryRouter><DirectoryStage {...base} onSearch={() => {}} onSubmit={() => {}} {...props} /></MemoryRouter>);

afterEach(() => { delete global.fetch; });

test('the wall shows real members by trade, leaves test accounts out and hides the repeats from screen readers', async () => {
  answer([...Array(8)].map((_, i) => person(i)).concat(person(9, { title: 'Test' })));
  const { container } = show({ scene: 'wall' });
  await waitFor(() => expect(container.querySelectorAll('.dir-tile').length).toBeGreaterThan(0));
  expect(container.querySelector('.dir-tile strong').textContent).toBe('Métier 0');
  expect([...container.querySelectorAll('.dir-tile strong')].some(e => e.textContent === 'Test')).toBe(false);
  expect(container.querySelector('.dir-wall')).toHaveAttribute('aria-hidden', 'true');
  expect([...container.querySelectorAll('.dir-tile')].every(a => a.tabIndex === -1)).toBe(true);
});

test('the line pegs open projects only', async () => {
  answer([{ id: 1, title: 'Logo', budget: '300', status: 'open' }, { id: 2, title: 'Pris', budget: '10', status: 'taken' }]);
  const { container } = show({ scene: 'line' });
  await waitFor(() => expect(container.querySelectorAll('.dir-sheet').length).toBeGreaterThan(0));
  expect(new Set([...container.querySelectorAll('.dir-sheet h2')].map(e => e.textContent))).toEqual(new Set(['Logo']));
});

test('there is always a way straight to the list', async () => {
  answer([{ id: 1, title: 'Logo', budget: '300', status: 'open' }]);
  const onSkip = jest.fn();
  const { container } = show({ scene: 'line', onSkip });
  await waitFor(() => expect(container.querySelector('.dir-skip')).not.toBeNull());
  fireEvent.click(container.querySelector('.dir-skip'));
  expect(onSkip).toHaveBeenCalled();
});

test('no data: the panel and its search stay usable', async () => {
  global.fetch = jest.fn(() => Promise.reject(new Error('down')));
  const onSubmit = jest.fn(); const onSearch = jest.fn();
  show({ scene: 'wall', onSubmit, onSearch });
  await act(async () => {});
  fireEvent.change(screen.getAllByLabelText('Chercher')[0], { target: { value: 'react' } });
  expect(onSearch).toHaveBeenCalledWith('react');
  fireEvent.submit(screen.getAllByRole('search')[0]);
  expect(onSubmit).toHaveBeenCalled();
});

test('the pause button stops the movement and starts it again', async () => {
  answer([]);
  const { container } = show({ scene: 'wall' });
  await act(async () => {});
  const button = container.querySelector('.dir-pause');
  fireEvent.click(button);
  expect(container.querySelector('.dir-hero')).toHaveClass('dir-hold');
  expect(button).toHaveAttribute('aria-pressed', 'true');
  fireEvent.click(button);
  expect(container.querySelector('.dir-hero')).not.toHaveClass('dir-hold');
});
