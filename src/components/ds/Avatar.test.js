import { render, screen, fireEvent } from '@testing-library/react';
import Avatar from './Avatar';
import { Figure, FigureGrid } from './parts';

describe('Avatar', () => {
  test('shows the photo when there is one', () => {
    const { container } = render(<Avatar src="https://x/p.jpg" initial="N" />);
    expect(container.querySelector('img')).toHaveAttribute('src', 'https://x/p.jpg');
    expect(screen.queryByText('N')).not.toBeInTheDocument();
  });
  test('shows the initial when there is no photo', () => {
    const { container } = render(<Avatar src="" initial="N" />);
    expect(container.querySelector('img')).toBeNull();
    expect(screen.getByText('N')).toBeInTheDocument();
  });
  test('falls back to the initial when the photo fails to load (it used to leave an empty tile)', () => {
    const { container } = render(<Avatar src="https://x/broken.jpg" initial="N" />);
    fireEvent.error(container.querySelector('img'));
    expect(container.querySelector('img')).toBeNull();
    expect(screen.getByText('N')).toBeInTheDocument();
  });
  test('a new photo gets a fresh chance after a failure', () => {
    const { container, rerender } = render(<Avatar src="https://x/broken.jpg" initial="N" />);
    fireEvent.error(container.querySelector('img'));
    rerender(<Avatar src="https://x/new.jpg" initial="N" />);
    expect(container.querySelector('img')).toHaveAttribute('src', 'https://x/new.jpg');
  });
});

describe('Figure and FigureGrid', () => {
  test('an amount keeps its unit small beside it, in one readable string', () => {
    render(<Figure value={0} text="470.00" unit="TND" label="Balance" />);
    expect(screen.getByText('Balance').previousSibling).toHaveTextContent('470.00 TND');
  });
  test('a figure that needs attention is set in the accent only when it is above zero', () => {
    const { rerender } = render(<Figure value={2} label="Unread" attention />);
    expect(screen.getByText('2').className).toMatch(/text-ds-accent/);
    rerender(<Figure value={0} label="Unread" attention />);
    expect(screen.getByText('0').className).not.toMatch(/text-ds-accent/);
  });
  test('three figures never leave an empty cell: one column on a phone, three from small tablets', () => {
    const { container } = render(<FigureGrid label="x"><Figure value={1} label="a" /><Figure value={2} label="b" /><Figure value={3} label="c" /></FigureGrid>);
    expect(container.querySelector('.grid').className).toMatch(/sm:grid-cols-3/);
    expect(container.querySelector('.grid').className).not.toMatch(/md:grid-cols-4/);
  });
  test('four figures sit two-by-two on a phone and in a row from tablet', () => {
    const { container } = render(<FigureGrid label="x">{[1, 2, 3, 4].map(n => <Figure key={n} value={n} label={`f${n}`} />)}</FigureGrid>);
    expect(container.querySelector('.grid').className).toMatch(/grid-cols-2/);
    expect(container.querySelector('.grid').className).toMatch(/md:grid-cols-4/);
  });
});
