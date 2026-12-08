import { useState } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import ModalShell, { FieldLabel } from './ModalShell';

// A page with a button that opens a dialog containing two fields and two buttons.
function Page({ onClose = () => {} }) {
  const [open, setOpen] = useState(false);
  return (
    <div>
      <button type="button" onClick={() => setOpen(true)}>Open</button>
      {open && (
        <ModalShell labelledBy="t" onClose={() => { onClose(); setOpen(false); }}>
          <h3 id="t">Edit the thing</h3>
          <FieldLabel htmlFor="a" required>First</FieldLabel>
          <input id="a" />
          <FieldLabel>Plain caption</FieldLabel>
          <input id="b" aria-label="Second" />
          <button type="button">Cancel</button>
          <button type="button">Save</button>
        </ModalShell>
      )}
    </div>
  );
}

// jsdom does no layout, so every element's offsetParent is null — which ModalShell reads as "not visible" when it works
// out which controls Tab may visit. Give elements a parent the way a browser would; nothing else about them changes.
beforeAll(() => {
  Object.defineProperty(HTMLElement.prototype, 'offsetParent', { configurable: true, get() { return this.parentNode; } });
});

const open = async () => { userEvent.click(screen.getByRole('button', { name: 'Open' })); return screen.findByRole('dialog', { name: 'Edit the thing' }); };

test('is a modal dialog with a name, and focus moves into it', async () => {
  render(<Page />);
  const dialog = await open();
  expect(dialog).toHaveAttribute('aria-modal', 'true');
  expect(screen.getByRole('textbox', { name: 'First' })).toHaveFocus();            // the first control
});

test('Tab and Shift+Tab stay inside the dialog', async () => {
  render(<Page />);
  await open();
  const first = screen.getByRole('textbox', { name: 'First' });
  const save = screen.getByRole('button', { name: 'Save' });
  save.focus();
  userEvent.tab();
  expect(first).toHaveFocus();                                     // forward from the last control wraps to the first
  userEvent.tab({ shift: true });
  expect(save).toHaveFocus();                                      // backward from the first wraps to the last
});

test('Escape closes it and focus goes back to the button that opened it', async () => {
  const onClose = jest.fn();
  render(<Page onClose={onClose} />);
  const opener = screen.getByRole('button', { name: 'Open' });
  await open();
  userEvent.keyboard('{Escape}');
  expect(onClose).toHaveBeenCalledTimes(1);
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(opener).toHaveFocus();
});

test('a click on the backdrop closes it, a click inside does not', async () => {
  const onClose = jest.fn();
  render(<Page onClose={onClose} />);
  const dialog = await open();
  userEvent.click(dialog);
  expect(onClose).not.toHaveBeenCalled();
  userEvent.click(dialog.parentElement);                           // the backdrop around the panel
  expect(onClose).toHaveBeenCalledTimes(1);
});

describe('FieldLabel', () => {
  test('with htmlFor it is a real <label>, so the control is named and the asterisk is not read out', () => {
    render(<><FieldLabel htmlFor="x" required>Title</FieldLabel><input id="x" /></>);
    expect(screen.getByRole('textbox', { name: 'Title' })).toBe(document.getElementById('x'));   // accessible name: the asterisk is aria-hidden
    expect(document.querySelector('label[for="x"]').textContent).toBe('Title*');
    expect(document.querySelector('label[for="x"] span')).toHaveAttribute('aria-hidden', 'true');
  });

  test('without htmlFor it stays a caption (no label element)', () => {
    render(<FieldLabel>Group caption</FieldLabel>);
    expect(document.querySelector('label')).toBeNull();
    expect(screen.getByText('Group caption').tagName).toBe('SPAN');
  });

  test('id lets a custom control name itself through aria-labelledby', () => {
    render(<><FieldLabel id="cap">Duration</FieldLabel><button aria-labelledby="cap">1 to 3 days</button></>);
    expect(screen.getByRole('button', { name: 'Duration' })).toBeInTheDocument();
  });
});
