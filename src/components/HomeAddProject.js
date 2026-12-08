import { useState, useId } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../context/AuthContext';
import { toast } from './Toast';
import FadeIn from './ds/FadeIn';
import Icon from './ds/Icon';
import { FieldLabel } from './ds/ModalShell';
import { EXPERIENCE_OPTIONS, PERIOD_OPTIONS, optionLabel } from '../utils/projectOptions';
import { DRAFT_LIMITS, EMPTY_DRAFT, loadDraft, saveDraft, validateDraft, requestPublish, publishDraft } from '../utils/projectDraft';

const API = process.env.REACT_APP_API_URL || 'https://famamennou-server.onrender.com/api';
const QUICK_BUDGETS = [100, 300, 500, 1000];

// "Add your project" on the home page — for visitors and clients (a freelancer does not post projects, so it is not drawn for one).
// Three fields are enough (title, description, budget); the form can be filled in BEFORE having an account. What is typed is
// kept on the device as a draft. Pressing the button signed out opens the Google sign-up / log-in with the draft untouched,
// and the project is published only once a client is signed in (see PendingProjectPublisher); a signed-in client publishes at once.
export default function HomeAddProject({ onLogin }) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const navigate = useNavigate();
  const uid = useId();
  const id = name => `${uid}-${name}`;
  const [form, setForm] = useState(loadDraft);
  const [errs, setErrs] = useState({});
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  if (user && user.role !== 'client') return null;
  const signedIn = !!user;

  const set = patch => {
    setForm(f => { const next = { ...f, ...patch }; saveDraft(next); return next; });
    setErrs(e => ({ ...e, ...Object.fromEntries(Object.keys(patch).map(k => [k, ''])) }));
    setErr('');
  };

  async function submit(e) {
    e.preventDefault();
    if (busy) return;
    const problems = validateDraft(form);
    if (Object.keys(problems).length) {
      setErrs(Object.fromEntries(Object.keys(problems).map(k => [k, t('prp.required')])));
      const first = ['title', 'description', 'budget'].find(k => problems[k]);
      requestAnimationFrame(() => document.getElementById(id(first))?.focus());
      return;
    }
    saveDraft(form);
    if (!signedIn) {
      // Not published yet — and nothing is created yet either. The dialog opens on "sign up as a client" (Google); the
      // project goes up once they are in.
      requestPublish();
      onLogin?.('signup', false, null, { role: 'client' });
      return;
    }
    setBusy(true); setErr('');
    const r = await publishDraft(API);
    setBusy(false);
    if (r.ok) {
      toast.success(t('home.add.published'));
      setForm({ ...EMPTY_DRAFT });
      navigate(`/projects?project=${r.project.id}`);
    } else {
      setErr(t(`home.add.err_${r.reason}`));
    }
  }

  const fieldErr = name => errs[name] && <p id={id(`${name}-err`)} role="alert" className="m-0 mt-1.5 text-[12px] font-medium text-ds-bad">{errs[name]}</p>;
  const a11y = name => ({ 'aria-invalid': errs[name] ? 'true' : undefined, 'aria-describedby': errs[name] ? id(`${name}-err`) : undefined });
  const optional = <span className="ms-1.5 text-[11.5px] font-medium text-ds-faint">({t('home.add.optional')})</span>;

  const select = (name, label, options, kind) => (
    <div>
      <FieldLabel htmlFor={id(name)}>{label}{optional}</FieldLabel>
      <div className="relative">
        <select id={id(name)} className="ds-input pe-10 text-[14px]" value={form[name]} onChange={e => set({ [name]: e.target.value })}>
          <option value="">{t('prp.select')}</option>
          {options.map(o => <option key={o} value={o}>{optionLabel(t, kind, o)}</option>)}
        </select>
        <Icon name="expand_more" size={20} className="pointer-events-none absolute end-3 top-1/2 -translate-y-1/2 text-ds-faint" />
      </div>
    </div>
  );

  return (
    <section id="add-project" className="ds-wrap pt-12 md:pt-16 lg:pt-20" aria-labelledby={id('h')}>
      <FadeIn>
        <div className="ds-card grid gap-8 p-5 sm:p-7 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-12 lg:p-10">
          {/* What it is */}
          <div className="min-w-0">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-ds-accent-line bg-ds-accent-soft px-3 py-1 text-[12px] font-bold uppercase tracking-[0.12em] text-ds-accent">
              <Icon name="add_circle" size={15} />{t('home.add.eyebrow')}
            </span>
            <h2 id={id('h')} className="mt-4 text-h-md-m text-ds-ink md:text-h-md">{signedIn ? t('home.add.title_client') : t('home.add.title')}</h2>
            <p className="mt-2 text-b-md text-ds-mute md:text-base">{signedIn ? t('home.add.sub_client') : t('home.add.sub')}</p>
            {!signedIn && (
              <ul className="m-0 mt-6 hidden list-none flex-col gap-3 p-0 sm:flex">
                {['b1', 'b2', 'b3'].map(k => (
                  <li key={k} className="flex items-start gap-3 text-[14.5px] leading-snug text-ds-ink-2">
                    <span className="ds-verified mt-px flex h-6 w-6 flex-none items-center justify-center rounded-full bg-ds-ok text-white"><Icon name="check" size={15} /></span>
                    <span>{t(`home.add.${k}`)}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* The form */}
          <form onSubmit={submit} noValidate className="flex min-w-0 flex-col gap-4" aria-label={t('home.add.title')}>
            <div>
              <FieldLabel htmlFor={id('title')} required>{t('prp.project_title')}</FieldLabel>
              <input id={id('title')} name="title" className="ds-input text-[14px]" value={form.title} maxLength={DRAFT_LIMITS.title}
                onChange={e => set({ title: e.target.value })} placeholder={t('prp.project_title_placeholder')} autoComplete="off" {...a11y('title')} />
              {fieldErr('title')}
            </div>

            <div>
              <FieldLabel htmlFor={id('description')} required>{t('prp.description')}</FieldLabel>
              <textarea id={id('description')} name="description" className="ds-input resize-none text-[14px] leading-relaxed" rows={4} value={form.description}
                maxLength={DRAFT_LIMITS.description} onChange={e => set({ description: e.target.value })} placeholder={t('prp.description_placeholder')} {...a11y('description')} />
              {fieldErr('description')}
            </div>

            <div>
              <FieldLabel htmlFor={id('budget')} required>{t('prp.budget_tnd')}</FieldLabel>
              <div className="flex items-stretch overflow-hidden rounded-xl border border-ds-line bg-ds-input focus-within:border-ds-accent">
                <input id={id('budget')} name="budget" type="number" min="1" step="1" inputMode="numeric" value={form.budget} placeholder="500"
                  onChange={e => set({ budget: e.target.value })} {...a11y('budget')}
                  className="min-h-12 min-w-0 flex-1 border-0 bg-transparent px-4 text-[15px] font-bold tabular-nums text-ds-ink outline-none placeholder:font-medium placeholder:text-ds-faint" />
                <span className="flex items-center border-s border-ds-line px-4 text-[13px] font-bold text-ds-mute">TND</span>
              </div>
              <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label={t('prp.budget_tnd')}>
                {QUICK_BUDGETS.map(v => (
                  <button key={v} type="button" onClick={() => set({ budget: String(v) })} aria-pressed={String(form.budget) === String(v)}
                    className={`ds-chip min-h-9 cursor-pointer px-3 text-[13px] font-semibold tabular-nums ${String(form.budget) === String(v) ? 'border-ds-accent-line bg-ds-accent-soft text-ds-accent' : ''}`}>
                    {v} TND
                  </button>
                ))}
              </div>
              {fieldErr('budget')}
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              {select('experience', t('prp.experience'), EXPERIENCE_OPTIONS, 'experience')}
              {select('period', t('prp.period'), PERIOD_OPTIONS, 'period')}
            </div>

            {err && (
              <div role="alert" className="flex items-start gap-2.5 rounded-xl border border-ds-bad/30 bg-ds-bad/10 px-3.5 py-2.5 text-[13px] font-medium text-ds-bad">
                <Icon name="error" size={18} className="mt-px flex-none" /><span>{err}</span>
              </div>
            )}

            <button type="submit" disabled={busy} className="ds-btn ds-btn-primary ds-btn-lg w-full" data-testid="home-add-submit">
              {busy ? t('home.add.cta_busy') : signedIn ? t('home.add.cta_client') : t('home.add.cta_visitor')}
              {!busy && <Icon name="arrow_forward" size={18} flip />}
            </button>
            {!signedIn && <p className="m-0 text-center text-[12.5px] leading-relaxed text-ds-faint">{t('home.add.note_visitor')}</p>}
          </form>
        </div>
      </FadeIn>
    </section>
  );
}
