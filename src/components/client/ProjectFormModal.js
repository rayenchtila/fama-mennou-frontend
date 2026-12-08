import { useState, useId } from 'react';
import { useTranslation } from 'react-i18next';
import ModalShell, { FieldLabel } from '../ds/ModalShell';
import Icon from '../ds/Icon';
import useBodyScrollLock from '../../hooks/useBodyScrollLock';
import { EXPERIENCE_OPTIONS, PERIOD_OPTIONS, optionLabel } from '../../utils/projectOptions';

const API = process.env.REACT_APP_API_URL || 'https://famamennou-server.onrender.com/api';
const KEYWORDS = 5;

const parseKeywords = raw => {
  const kws = String(raw || '').split(/\s+/).filter(Boolean).map(k => k.replace(/^#/, ''));
  while (kws.length < KEYWORDS) kws.push('');
  return kws.slice(0, KEYWORDS);
};

// One form for publishing a project (mode="create") and for the one-time edit (mode="edit"). It replaces two
// near-identical hand-built dialogs: same fields, same validation, same requests — now a real dialog (role,
// name, Escape, focus) with every field tied to a <label>, errors announced, and the budget stepper named.
export default function ProjectFormModal({ mode, user, project, onClose, onDone }) {
  const { t } = useTranslation();
  const uid = useId();
  const create = mode === 'create';
  useBodyScrollLock(true); // this component only exists while the dialog is open

  const [form, setForm] = useState(() => create
    ? { title: '', description: '', budget: '500', experience: '', period: '', keywords: parseKeywords('') }
    : { title: project.title || '', description: project.description || '', budget: project.budget ? String(project.budget) : '0',
        experience: project.experience || '', period: project.period || '', keywords: parseKeywords(project.keywords) });
  const [errs, setErrs] = useState({});
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const id = name => `${uid}-${name}`;
  const set = patch => setForm(f => ({ ...f, ...patch }));
  const stepBudget = delta => set({ budget: String(Math.max(0, (Number(form.budget) || 0) + delta)) });

  async function submit(e) {
    e.preventDefault();
    const errors = {};
    if (!form.title.trim())       errors.title = t('prp.required');
    if (!form.description.trim()) errors.description = t('prp.required');
    if (!form.experience)         errors.experience = t('prp.required');
    if (!form.period)             errors.period = t('prp.required');
    if (create) {
      if (form.budget === '' || form.budget === null || isNaN(Number(form.budget)) || Number(form.budget) < 0) errors.budget = t('prp.required');
      if (form.keywords.some(k => !k.trim())) errors.keywords = t('prp.required');
    }
    setErrs(errors);
    if (Object.keys(errors).length) {
      // put the keyboard (and a screen reader) on the first field that needs attention
      const first = ['title', 'description', 'experience', 'period', 'budget', 'keywords'].find(k => errors[k]);
      requestAnimationFrame(() => document.getElementById(id(first === 'keywords' ? 'kw0' : first))?.focus());
      return;
    }
    setBusy(true); setErr('');
    const keywords = form.keywords.filter(k => k.trim()).map(k => `#${k.trim()}`).join(' ');
    try {
      const res = create
        ? await fetch(`${API}/projects`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ clientEmail: user.email, ...form, keywords }) })
        : await fetch(`${API}/projects/${project.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...form, keywords }) });
      const data = await res.json();
      if (!res.ok || data.error) { setErr(data.error || t('prp.err_server')); return; }
      onDone();
    } catch { setErr(t('prp.err_server_unreachable')); }
    finally { setBusy(false); }
  }

  const fieldErr = name => errs[name] && <p id={id(`${name}-err`)} role="alert" className="m-0 mt-1.5 text-[12px] font-medium text-ds-bad">{errs[name]}</p>;
  const a11y = name => ({ 'aria-invalid': errs[name] ? 'true' : undefined, 'aria-describedby': errs[name] ? id(`${name}-err`) : undefined });

  const select = (name, label, options, kind) => (
    <div>
      <FieldLabel htmlFor={id(name)} required>{label}</FieldLabel>
      <div className="relative">
        <select id={id(name)} className="ds-input pe-10 text-[14px]" value={form[name]} onChange={e => set({ [name]: e.target.value })} {...a11y(name)}>
          <option value="">{t('prp.select')}</option>
          {options.map(o => <option key={o} value={o}>{optionLabel(t, kind, o)}</option>)}
        </select>
        <Icon name="expand_more" size={20} className="pointer-events-none absolute end-3 top-1/2 -translate-y-1/2 text-ds-faint" />
      </div>
      {fieldErr(name)}
    </div>
  );

  return (
    <ModalShell onClose={onClose} maxWidth={560} labelledBy={id('title-h')}>
      <div className="mb-5 flex items-center justify-between gap-3">
        <h3 id={id('title-h')} className="m-0 text-[18px] font-extrabold text-ds-ink">{create ? t('prp.post_project') : t('prp.edit_project')}</h3>
        <button type="button" onClick={onClose} aria-label={t('Cancel')} className="ds-iconbtn ds-iconbtn-boxed"><Icon name="close" size={20} /></button>
      </div>

      {!create && (
        <div className="mb-5 flex items-start gap-2.5 rounded-xl border border-ds-warn/30 bg-ds-warn/10 px-3.5 py-2.5">
          <Icon name="info" size={18} className="mt-px flex-none text-ds-warn" />
          <p className="m-0 text-[12.5px] font-medium leading-relaxed text-ds-warn">{t('prp.edit_warning_pre')} <strong>{t('prp.edit_warning_once')}</strong>{t('prp.edit_warning_post')}</p>
        </div>
      )}

      <form onSubmit={submit} noValidate className="flex flex-col gap-4">
        <div>
          <FieldLabel htmlFor={id('title')} required>{t('prp.project_title')}</FieldLabel>
          <input id={id('title')} className="ds-input text-[14px]" value={form.title} onChange={e => set({ title: e.target.value })}
            placeholder={create ? t('prp.project_title_placeholder') : undefined} autoFocus {...a11y('title')} />
          {fieldErr('title')}
        </div>

        <div>
          <FieldLabel htmlFor={id('description')} required>{t('prp.description')}</FieldLabel>
          <textarea id={id('description')} className="ds-input resize-none text-[14px] leading-relaxed" rows={3} value={form.description}
            onChange={e => set({ description: e.target.value })} placeholder={create ? t('prp.description_placeholder') : undefined} {...a11y('description')} />
          {fieldErr('description')}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          {select('experience', t('prp.experience'), EXPERIENCE_OPTIONS, 'experience')}
          {select('period', t('prp.period'), PERIOD_OPTIONS, 'period')}
        </div>

        <div>
          <FieldLabel htmlFor={id('budget')} required={create}>{t('prp.budget_tnd')}</FieldLabel>
          <div className="flex items-stretch overflow-hidden rounded-xl border border-ds-line bg-ds-input focus-within:border-ds-accent">
            <button type="button" onClick={() => stepBudget(-100)} aria-label={t('prp.budget_less')} className="flex min-h-11 min-w-12 items-center justify-center text-ds-mute hover:text-ds-ink"><Icon name="remove" size={20} /></button>
            <input id={id('budget')} type="number" step="1" min="0" inputMode="numeric" value={form.budget} onChange={e => set({ budget: e.target.value })}
              className="min-w-0 flex-1 border-0 bg-transparent text-center text-[15px] font-bold tabular-nums text-ds-ink outline-none" {...a11y('budget')} />
            <button type="button" onClick={() => stepBudget(100)} aria-label={t('prp.budget_more')} className="flex min-h-11 min-w-12 items-center justify-center text-ds-mute hover:text-ds-ink"><Icon name="add" size={20} /></button>
          </div>
          {fieldErr('budget')}
        </div>

        <fieldset className="m-0 border-0 p-0" aria-describedby={errs.keywords ? id('keywords-err') : undefined}>
          <legend className="mb-1.5 p-0"><FieldLabel required={create}>{t('prp.keywords')}</FieldLabel></legend>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {form.keywords.map((kw, i) => (
              <label key={i} className={`flex min-w-0 items-center overflow-hidden rounded-lg border bg-ds-input focus-within:border-ds-accent ${errs.keywords && !kw.trim() ? 'border-ds-bad' : 'border-ds-line'}`}>
                <span aria-hidden="true" className="ps-2.5 text-[13px] font-bold text-ds-faint">#</span>
                <input id={id(`kw${i}`)} maxLength={25} value={kw} aria-label={t('prp.word_n', { n: i + 1 })} placeholder={t('prp.word_n', { n: i + 1 })}
                  onChange={e => { const v = e.target.value.replace(/[#\s]/g, ''); setForm(f => ({ ...f, keywords: f.keywords.map((k, idx) => (idx === i ? v : k)) })); }}
                  className="min-h-10 w-full min-w-0 border-0 bg-transparent px-1.5 text-[13px] font-semibold text-ds-ink outline-none placeholder:text-ds-faint" />
              </label>
            ))}
          </div>
          {fieldErr('keywords')}
        </fieldset>

        {err && <p role="alert" className="m-0 text-[13px] font-semibold text-ds-bad">{err}</p>}
        <button type="submit" disabled={busy} className="ds-btn ds-btn-primary ds-btn-lg w-full">
          {create ? (busy ? t('prp.publishing') : t('prp.publish_project')) : (busy ? t('prp.editing') : t('prp.save_changes'))}
        </button>
      </form>
    </ModalShell>
  );
}
