import { useCallback, useEffect, useState, useId } from 'react';
import { useTranslation } from 'react-i18next';
import Icon from '../ds/Icon';
import ModalShell from '../ds/ModalShell';
import { EXPERIENCE_OPTIONS, optionLabel } from '../../utils/projectOptions';
import { budgetLabel } from '../../utils/budget';
import { formatDate } from '../../utils/formatDate';

const API = process.env.REACT_APP_API_URL || 'https://famamennou-server.onrender.com/api';
const EMPTY = { title: '', description: '', keywords: ['', '', '', '', ''], experience: '' };

// A freelancer's own service offers. The API lets a freelancer publish one (POST /projects, same table as client projects)
// and exposes the list publicly at /projects/browse/freelancer-offers — but no page of the site lists them yet, so today
// an offer is visible only here. The note below says so; whether to show offers in a public directory is a product decision.
export default function OffersTab({ user }) {
  const { t, i18n } = useTranslation();
  const uid = useId();
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(EMPTY);
  const [expError, setExpError] = useState(false);
  const [posting, setPosting] = useState(false);
  const [postError, setPostError] = useState('');
  const [toDelete, setToDelete] = useState(null);

  const load = useCallback(() => {
    setLoading(true);
    fetch(`${API}/projects/${encodeURIComponent(user.email)}`)
      .then(r => r.json()).catch(() => [])
      .then(data => { if (Array.isArray(data)) setProjects(data); setLoading(false); });
  }, [user.email]);
  useEffect(() => { load(); }, [load]);

  async function handlePost(e) {
    e.preventDefault();
    if (!form.experience) { setExpError(true); return; }
    setPosting(true); setPostError('');
    try {
      const res = await fetch(`${API}/projects`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          clientEmail: user.email, title: form.title.trim(), description: form.description.trim(),
          keywords: form.keywords.filter(k => k.trim()).join(' '), experience: form.experience,
        }),
      });
      const data = await res.json();
      if (!res.ok) setPostError(data.error || t('fd.err_publish'));
      else { setForm(EMPTY); setExpError(false); setOpen(false); load(); }
    } catch { setPostError(t('fd.err_network')); }
    setPosting(false);
  }

  async function confirmDelete() {
    const id = toDelete;
    setToDelete(null);
    try { await fetch(`${API}/projects/${id}`, { method: 'DELETE' }); setProjects(prev => prev.filter(p => p.id !== id)); } catch { /* the list stays as it was */ }
  }

  const id = n => `${uid}-${n}`;
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="m-0 text-[18px] font-bold text-ds-ink">{t('fl.offers_title')}</h2>
          <p className="m-0 mt-1 max-w-xl text-[13px] leading-relaxed text-ds-mute">{t('fl.offers_note')}</p>
        </div>
        <button type="button" aria-expanded={open} onClick={() => { setOpen(o => !o); setExpError(false); setPostError(''); }} className="ds-btn ds-btn-primary flex-none">
          <Icon name={open ? 'close' : 'add'} size={18} />{open ? t('fd.cancel') : t('fd.new_project')}
        </button>
      </div>

      {open && (
        <form onSubmit={handlePost} className="ds-card space-y-4 p-5 md:p-6">
          <div>
            <label htmlFor={id('title')} className="mb-1.5 block text-[13px] font-semibold text-ds-ink-2">{t('fd.offer_title')} <span aria-hidden="true" className="text-ds-bad">*</span></label>
            <input id={id('title')} required className="ds-input" value={form.title} onChange={e => setForm(f => ({ ...f, title: e.target.value }))} placeholder={t('fd.offer_title_placeholder')} />
          </div>
          <div>
            <label htmlFor={id('desc')} className="mb-1.5 block text-[13px] font-semibold text-ds-ink-2">{t('fd.services_desc')} <span aria-hidden="true" className="text-ds-bad">*</span></label>
            <textarea id={id('desc')} required rows={3} className="ds-input resize-none leading-relaxed" value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} placeholder={t('fd.services_desc_placeholder')} />
          </div>
          <fieldset className="m-0 border-0 p-0">
            <legend className="mb-1.5 p-0 text-[13px] font-semibold text-ds-ink-2">{t('fd.skills')}</legend>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {form.keywords.map((kw, i) => (
                <label key={i} className="flex min-w-0 items-center overflow-hidden rounded-lg border border-ds-line bg-ds-input focus-within:border-ds-accent">
                  <span aria-hidden="true" className="ps-2.5 text-[13px] font-bold text-ds-faint">#</span>
                  <input maxLength={25} value={kw} aria-label={t('fd.skill_n', { n: i + 1 })} placeholder={t('fd.skill_n', { n: i + 1 })}
                    onChange={e => { const v = e.target.value.replace(/[#\s]/g, '').slice(0, 25); setForm(f => ({ ...f, keywords: f.keywords.map((k, ix) => (ix === i ? v : k)) })); }}
                    className="min-h-10 w-full min-w-0 border-0 bg-transparent px-1.5 text-[13px] font-semibold text-ds-ink outline-none placeholder:text-ds-faint" />
                </label>
              ))}
            </div>
          </fieldset>
          <div>
            <label htmlFor={id('exp')} className="mb-1.5 block text-[13px] font-semibold text-ds-ink-2">{t('fd.my_experience')} <span aria-hidden="true" className="text-ds-bad">*</span></label>
            <div className="relative">
              <select id={id('exp')} className="ds-input pe-10" value={form.experience} aria-invalid={expError ? 'true' : undefined}
                onChange={e => { setForm(f => ({ ...f, experience: e.target.value })); setExpError(false); }}>
                <option value="">{t('fd.select_dots')}</option>
                {EXPERIENCE_OPTIONS.map(o => <option key={o} value={o}>{optionLabel(t, 'experience', o)}</option>)}
              </select>
              <Icon name="expand_more" size={20} className="pointer-events-none absolute end-3 top-1/2 -translate-y-1/2 text-ds-faint" />
            </div>
            {expError && <p role="alert" className="m-0 mt-1.5 text-[12px] font-medium text-ds-bad">{t('fd.err_experience')}</p>}
          </div>
          {postError && <p role="alert" className="m-0 text-[13px] font-semibold text-ds-bad">{postError}</p>}
          <button type="submit" disabled={posting || !form.title.trim() || !form.description.trim() || !form.experience} className="ds-btn ds-btn-primary ds-btn-lg w-full">
            {posting ? t('fd.publishing') : t('fd.publish_project')}
          </button>
        </form>
      )}

      {loading ? (
        <p role="status" className="m-0 text-[14px] text-ds-mute">{t('fd.loading')}</p>
      ) : projects.length === 0 ? (
        <div className="ds-tonal px-5 py-10 text-center">
          <span aria-hidden="true" className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-ds-high text-ds-accent"><Icon name="folder_open" size={24} /></span>
          <p className="m-0 text-[15px] font-bold text-ds-ink">{t('fd.no_offers')}</p>
          <p className="mx-auto mb-0 mt-1.5 max-w-sm text-[13px] leading-relaxed text-ds-mute">{t('fd.no_offers_sub')}</p>
        </div>
      ) : (
        <ul className="m-0 grid list-none gap-3 p-0">
          {projects.map(p => {
            const kws = p.keywords ? p.keywords.split(/\s+/).filter(Boolean) : [];
            const budget = budgetLabel(p.budget);
            const st = ['open', 'in_progress', 'completed'].includes(p.status) ? p.status : 'open';
            return (
              <li key={p.id} className="ds-card p-4 md:p-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="m-0 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] text-ds-faint">
                      <span className={st === 'in_progress' ? 'ds-chip ds-chip-accent' : 'ds-chip'}>{t(`fd.status.${st}`)}</span>
                      <span>{formatDate(p.created_at, i18n.language, { day: 'numeric', month: 'long', year: 'numeric' })}</span>
                    </p>
                    <h3 className="m-0 mt-1.5 text-[15px] font-bold text-ds-ink">{p.title}</h3>
                  </div>
                  <button type="button" onClick={() => setToDelete(p.id)} aria-label={`${t('fd.delete')} — ${p.title}`} className="ds-iconbtn flex-none text-ds-mute hover:text-ds-bad"><Icon name="delete" size={20} /></button>
                </div>
                <p className="m-0 mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[12.5px] text-ds-mute">
                  {budget && <span className="font-semibold" dir="ltr">{budget}</span>}
                  {p.experience && <span>{t('fd.experience_label', { value: optionLabel(t, 'experience', p.experience) })}</span>}
                  {p.period && <span>{t('fd.period_label', { value: optionLabel(t, 'period', p.period) })}</span>}
                </p>
                {p.description && <p dir="auto" className="m-0 mt-2 line-clamp-3 text-[14px] leading-relaxed text-ds-ink-2">{p.description}</p>}
                {kws.length > 0 && <ul className="m-0 mt-3 flex list-none flex-wrap gap-1.5 p-0">{kws.map((k, i) => <li key={i} className="ds-tag" dir="ltr">#{k.replace(/^#/, '')}</li>)}</ul>}
              </li>
            );
          })}
        </ul>
      )}

      {toDelete !== null && (
        <ModalShell onClose={() => setToDelete(null)} maxWidth={400} labelledBy={id('del')}>
          <h3 id={id('del')} className="m-0 mb-2 text-[18px] font-extrabold text-ds-ink">{t('fd.confirm_delete_project')}</h3>
          <div className="mt-5 flex gap-2.5">
            <button type="button" onClick={() => setToDelete(null)} className="ds-btn ds-btn-tonal ds-btn-lg flex-1">{t('fd.no_cancel')}</button>
            <button type="button" onClick={confirmDelete} className="ds-btn ds-btn-lg flex-1 !bg-[#b91c1c] !text-white">{t('fd.yes_delete')}</button>
          </div>
        </ModalShell>
      )}
    </div>
  );
}
