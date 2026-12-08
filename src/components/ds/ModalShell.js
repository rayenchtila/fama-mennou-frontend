import { useEffect, useRef } from 'react';

// What Tab may land on: not disabled, not hidden, not taken out of the tab order (tabindex="-1").
const FOCUSABLE = ['a[href]', 'button', 'input:not([type="hidden"])', 'select', 'textarea', '[tabindex]']
  .map(s => `${s}:not([disabled]):not([tabindex="-1"])`).join(', ');

// Dialog shell shared by the directory pages: a centred card on desktop, a
// bottom sheet on phones. Escape and a click on the backdrop close it.
//
// Keyboard and screen readers: focus moves into the dialog when it opens (to the
// field that asked for it with autoFocus, else the first control), Tab and
// Shift+Tab stay inside it, and focus goes back to whatever opened it on close.
export default function ModalShell({ onClose, maxWidth = 480, labelledBy, children }) {
  const panelRef = useRef(null);

  useEffect(() => {
    const opener = document.activeElement;
    const panel = panelRef.current;
    if (panel && !panel.contains(document.activeElement)) (panel.querySelector(FOCUSABLE) || panel).focus();
    return () => { if (opener && typeof opener.focus === 'function' && document.contains(opener)) opener.focus(); };
  }, []);

  useEffect(() => {
    const onKey = e => {
      if (e.key === 'Escape') { onClose(); return; }
      if (e.key !== 'Tab') return;
      const panel = panelRef.current;
      if (!panel) return;
      const items = [...panel.querySelectorAll(FOCUSABLE)].filter(el => el.offsetParent !== null || el === document.activeElement);
      if (!items.length) { e.preventDefault(); panel.focus(); return; }
      const first = items[0], last = items[items.length - 1];
      if (!panel.contains(document.activeElement)) { e.preventDefault(); first.focus(); }
      else if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="ds fm-backdrop-blur-in fixed inset-0 z-[1000] flex items-end justify-center overflow-y-auto sm:items-center sm:p-5"
      style={{ background: 'var(--fm-overlay)' }}
      onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div ref={panelRef} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby={labelledBy}
        className="ds-pop max-h-[92vh] w-full overflow-y-auto !rounded-b-none p-5 pb-7 outline-none sm:my-auto sm:!rounded-2xl sm:p-7"
        style={{ maxWidth }}>
        {children}
      </div>
    </div>
  );
}

// Small uppercase caption above a form control; `extra` sits at the far end.
// Give it `htmlFor` (the control's id) and it is a real <label>, so the control
// is announced with its name and a click on the caption focuses it; `id` lets a
// custom control (a listbox button) point back at it with aria-labelledby.
export function FieldLabel({ children, required, extra, htmlFor, id }) {
  const Tag = htmlFor ? 'label' : 'span';
  return (
    <div className="mb-1.5 flex items-center justify-between gap-2">
      <Tag id={id} htmlFor={htmlFor} className="text-[11px] font-bold uppercase tracking-[0.06em] text-ds-mute">
        {children}{required && <span aria-hidden="true" className="ms-1 text-ds-bad">*</span>}
      </Tag>
      {extra}
    </div>
  );
}
