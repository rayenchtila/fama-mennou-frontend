import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import Icon from '../ds/Icon';
import Avatar from '../ds/Avatar';
import { toast } from '../Toast';
import { cldImg } from '../../utils/cloudinary';
import { firstWord, getInitials } from '../../utils/names';
import { profileSaveError } from '../../utils/profileErrors';
import { profileCompleteness } from '../../utils/profileCompleteness';
import { normalizeProfileLink } from '../../utils/profileLink';
import { saveProfilePhoto, photoErrorText } from '../../utils/profilePhoto';
import { TUNISIAN_REGIONS } from '../../utils/regions';

const API = process.env.REACT_APP_API_URL || 'https://famamennou-server.onrender.com/api';
const skillsText = s => (!s ? '' : Array.isArray(s) ? s.join(', ') : s);

// The freelancer's public profile, edited.
//
// Every field is editable on its own: a save sends ONLY what was changed (so a screen that has not finished loading can
// never blank what the account already holds), nothing forces all five fields to be filled before anything can be saved,
// and a link typed as "monsite.com" is saved as "https://monsite.com". The five fields are what the public directory
// needs to list a freelancer — the progress bar below says which are still missing; saving a profile that is still
// incomplete stays on this screen and says so, saving a complete one goes straight to the directory, where their own
// card is pinned. A save the server refuses says why and keeps the person here with their text intact.
export default function ProfileTab({ user, updateUser }) {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const [photo, setPhoto] = useState(user.photo || '');
  const [bio, setBio] = useState(user.bio || '');
  const [title, setTitle] = useState(user.title || '');
  const [region, setRegion] = useState(user.region || '');
  const [portfolioUrl, setPortfolioUrl] = useState(user.portfolio_url || '');
  const [skills, setSkills] = useState(skillsText(user.skills));
  const [saving, setSaving] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const photoRef = useRef();
  // The fields the person has typed in since the last save. The account's stored values flow into the form when they
  // arrive (after a reload, once the session answers) — but never over something that is being typed.
  const touched = useRef(new Set());
  const edit = (field, setter) => e => { touched.current.add(field); setter(e.target.value); setError(''); setNotice(''); };

  useEffect(() => { if (!touched.current.has('bio')) setBio(user.bio || ''); }, [user.bio]);
  useEffect(() => { if (!touched.current.has('title')) setTitle(user.title || ''); }, [user.title]);
  useEffect(() => { if (!touched.current.has('region')) setRegion(user.region || ''); }, [user.region]);
  useEffect(() => { if (!touched.current.has('skills')) setSkills(skillsText(user.skills)); }, [user.skills]);
  useEffect(() => { if (!touched.current.has('portfolio')) setPortfolioUrl(user.portfolio_url || ''); }, [user.portfolio_url]);
  useEffect(() => { setPhoto(p => (p && p.startsWith('blob:') ? p : user.photo || '')); }, [user.photo]);

  async function handleSave(e) {
    e.preventDefault();
    setNotice('');
    // a link typed without "https://" is fine; only something that is not a web address is refused
    const link = normalizeProfileLink(portfolioUrl);
    if (!link.ok) { setError(t('fd.err_portfolio_url')); return; }

    // only what changed
    const patch = {};
    const nextBio = bio.trim(), nextTitle = title.trim(), nextSkills = skills.trim();
    if (nextBio !== (user.bio || '').trim()) patch.bio = nextBio;
    if (nextTitle !== (user.title || '').trim()) patch.title = nextTitle;
    if (link.value !== (user.portfolio_url || '').trim()) patch.portfolio_url = link.value;
    if (nextSkills !== skillsText(user.skills).trim()) patch.skills = nextSkills;
    if (region && region !== (user.region || '')) patch.region = region;
    if (!Object.keys(patch).length) { setError(''); setNotice(t('profile.nothing_to_save')); return; }

    setError('');
    setSaving(true);
    const res = await updateUser(user.email, patch);
    if (res?.error) { setError(profileSaveError(res, t)); setSaving(false); return; }
    fetch(`${API}/notifications`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'user', kind: `profile_saved_${Date.now()}`, title: t('fd.notif_updated_title'), message: t('fd.notif_updated_msg'), email: user.email, name: user.name }),
    }).catch(() => {});
    setSaving(false);

    // the form now shows exactly what was stored (the link with its https://, the text trimmed)
    touched.current.clear();
    setBio(nextBio); setTitle(nextTitle); setSkills(nextSkills); setPortfolioUrl(link.value);

    const after = profileCompleteness(user, { photo: photo || user.photo, title: nextTitle, bio: nextBio, portfolio_url: link.value, skills: nextSkills });
    if (after.complete) { navigate('/freelancers', { state: { profileCompleted: true } }); return; }
    const sep = i18n.language === 'ar' ? '، ' : ', ';
    setNotice(t('profile.saved_missing', { items: after.missing.map(m => t(m.labelKey)).join(sep) }));
  }

  async function handlePhotoFile(e) {
    const input = e.target;
    const file = input.files?.[0];
    input.value = '';                                  // picking the same file again must still fire
    if (!file) return;
    const before = photo;
    setPhoto(URL.createObjectURL(file));
    setPhotoBusy(true);
    setError(''); setNotice('');
    try {
      const url = await saveProfilePhoto({ file, email: user.email, updateUser });
      setPhoto(url);
      toast.success(t('profile.photo_saved'));
    } catch (err) {
      setPhoto(before && !before.startsWith('blob:') ? before : user.photo || '');
      toast.error(photoErrorText(err, t));
    } finally { setPhotoBusy(false); }
  }

  const avatar = photo || user.photo;
  const progress = profileCompleteness(user, { photo: avatar, title, bio, portfolio_url: portfolioUrl, skills });
  const cin = user.cinStatus;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <section className="ds-card overflow-hidden">
        <div className="flex flex-wrap items-center gap-4 p-5 md:p-6">
          <div className="relative flex-none">
            <Avatar className="flex h-20 w-20 items-center justify-center overflow-hidden rounded-2xl bg-ds-high text-[26px] font-bold text-ds-accent"
              src={avatar ? (avatar.startsWith('data:') || avatar.startsWith('blob:') ? avatar : cldImg(avatar)) : ''} initial={getInitials(user.name || user.email)} />
            <button type="button" onClick={() => photoRef.current?.click()} aria-label={t('fd.change_photo')} disabled={photoBusy} aria-busy={photoBusy}
              className="absolute -bottom-1.5 -end-1.5 flex h-9 w-9 items-center justify-center rounded-full border-2 border-ds-card bg-ds-accent text-ds-on-accent disabled:opacity-60">
              <Icon name="photo_camera" size={18} />
            </button>
            <input type="file" accept="image/*" ref={photoRef} className="hidden" onChange={handlePhotoFile} tabIndex={-1} aria-hidden="true" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="m-0 truncate text-[18px] font-bold text-ds-ink">{firstWord(user.name) || '—'}</p>
            {(title || user.title) && <p className="m-0 mt-0.5 truncate text-[13px] font-semibold text-ds-accent">{title || user.title}</p>}
            <p className="m-0 mt-0.5 truncate text-[13px] text-ds-mute" dir="ltr">{user.email}</p>
          </div>
          <Link to={`/profile/${encodeURIComponent(user.email)}`} className="ds-btn ds-btn-tonal ds-btn-sm flex-none">
            {t('fd.view_public_profile')}<Icon name="open_in_new" size={16} flip />
          </Link>
        </div>

        <div className="border-t border-ds-line px-5 py-4 md:px-6">
          <div className="mb-2 flex items-center justify-between gap-3">
            <p className={`m-0 text-[13px] font-semibold ${progress.complete ? 'text-ds-ok' : 'text-ds-ink-2'}`}>{progress.complete ? t('cd.profile_complete') : t('cd.complete_profile')}</p>
            <span className="text-[13px] font-bold tabular-nums text-ds-ink">{progress.pct}%</span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-ds-high" role="progressbar" aria-valuenow={progress.pct} aria-valuemin={0} aria-valuemax={100} aria-label={t('cd.complete_profile')}>
            <div className={`h-full rounded-full transition-[width] duration-500 ${progress.complete ? 'bg-ds-ok' : 'bg-ds-accent'}`} style={{ width: `${progress.pct}%` }} />
          </div>
          {progress.missing.length > 0 && (
            <ul className="m-0 mt-3 flex list-none flex-wrap gap-2 p-0">{progress.missing.map(m => <li key={m.key} className="ds-chip">{t(m.labelKey)}</li>)}</ul>
          )}
        </div>
      </section>

      <section className="ds-tonal flex items-start gap-3 p-4">
        <Icon name={cin === 'approved' ? 'verified_user' : cin === 'pending' ? 'schedule' : 'error'} size={22} fill={cin === 'approved'}
          className={`mt-0.5 flex-none ${cin === 'approved' ? 'text-ds-ok' : cin === 'pending' ? 'text-ds-warn' : 'text-ds-bad'}`} />
        <div className="min-w-0">
          <p className="m-0 text-[14px] font-bold text-ds-ink">{cin === 'approved' ? t('dash.identity.verified') : cin === 'pending' ? t('dash.identity.verifying') : t('dash.identity.not_verified')}</p>
          <p className="m-0 mt-1 text-[13px] leading-relaxed text-ds-mute">{cin === 'approved' ? t('fd.identity.verified_desc') : cin === 'pending' ? t('fd.identity.pending_desc') : t('fd.identity.none_desc')}</p>
        </div>
      </section>

      <form onSubmit={handleSave} noValidate className="ds-card overflow-hidden">
        <div className="border-b border-ds-line px-5 py-4 md:px-6">
          <h2 className="m-0 text-[15px] font-bold text-ds-ink">{t('fd.profile_info')}</h2>
          <p className="m-0 mt-0.5 text-[12px] text-ds-mute">{t('fd.visible_clients')}</p>
        </div>
        <div className="space-y-5 px-5 py-5 md:px-6">
          <div>
            <label htmlFor="fl-title" className="mb-1.5 block text-[13px] font-semibold text-ds-ink-2">{t('fd.title')}</label>
            <input id="fl-title" type="text" className="ds-input" maxLength={120} value={title} onChange={edit('title', setTitle)} placeholder={t('fd.title_placeholder')} />
          </div>

          <div>
            <label htmlFor="fl-region" className="mb-1.5 block text-[13px] font-semibold text-ds-ink-2">{t('cd.region')}</label>
            <div className="relative">
              <select id="fl-region" className="ds-input pe-10" value={region} onChange={edit('region', setRegion)}>
                <option value="">{t('cd.select_region')}</option>
                {TUNISIAN_REGIONS.map(r => <option key={r} value={r}>{r}</option>)}
              </select>
              <Icon name="expand_more" size={20} className="pointer-events-none absolute end-3 top-1/2 -translate-y-1/2 text-ds-faint" />
            </div>
          </div>

          <div>
            <div className="mb-1.5 flex items-baseline justify-between gap-3">
              <label htmlFor="fl-bio" className="text-[13px] font-semibold text-ds-ink-2">{t('fd.bio')}</label>
              <span className={`text-[12px] tabular-nums ${bio.length > 260 ? 'text-ds-warn' : 'text-ds-faint'}`}>{bio.length}/300</span>
            </div>
            <textarea id="fl-bio" className="ds-input resize-none leading-relaxed" rows={4} maxLength={300} value={bio} onChange={edit('bio', setBio)} placeholder={t('fd.bio_placeholder')} />
          </div>

          <div>
            <label htmlFor="fl-portfolio" className="mb-1.5 block text-[13px] font-semibold text-ds-ink-2">{t('fd.portfolio_label')}</label>
            <input id="fl-portfolio" type="url" dir="ltr" className="ds-input" maxLength={300} value={portfolioUrl} onChange={edit('portfolio', setPortfolioUrl)} placeholder="https://yourportfolio.com" aria-describedby="fl-portfolio-hint" />
            <p id="fl-portfolio-hint" className="m-0 mt-1.5 text-[12px] text-ds-faint">{t('fd.portfolio_hint')}</p>
          </div>

          <div>
            <label htmlFor="fl-skills" className="mb-1.5 block text-[13px] font-semibold text-ds-ink-2">{t('fd.skills')}</label>
            <input id="fl-skills" type="text" className="ds-input" maxLength={2000} value={skills} onChange={edit('skills', setSkills)} placeholder={t('fl.skills_ph')} aria-describedby="fl-skills-hint" />
            <p id="fl-skills-hint" className="m-0 mt-1.5 text-[12px] text-ds-faint">{t('fl.skills_hint')}</p>
          </div>
        </div>

        <div className="border-t border-ds-line bg-ds-low px-5 py-4 md:px-6">
          {error && <p role="alert" className="m-0 mb-3 rounded-lg border border-ds-bad/40 bg-ds-bad/10 px-3.5 py-2.5 text-[13px] font-semibold text-ds-bad">{error}</p>}
          {notice && <p role="status" className="m-0 mb-3 flex items-start gap-2 rounded-lg border border-ds-ok/40 bg-ds-ok/10 px-3.5 py-2.5 text-[13px] font-semibold text-ds-ok"><Icon name="check_circle" size={18} className="mt-px flex-none" />{notice}</p>}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="m-0 text-[12px] text-ds-mute">{t('cd.changes_immediate')}</p>
            <button type="submit" disabled={saving} className="ds-btn ds-btn-primary">{saving ? t('cd.saving') : t('cd.save_profile')}</button>
          </div>
        </div>
      </form>
    </div>
  );
}
