import { useState, useRef, useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../context/AuthContext';
import { cldImg } from '../utils/cloudinary';
import { saveProfilePhoto, photoErrorText } from '../utils/profilePhoto';
import { toast } from '../components/Toast';
import { firstWord, getInitials } from '../utils/names';
import { profileSaveError } from '../utils/profileErrors';
import { TUNISIAN_REGIONS } from '../utils/regions';
import usePendingClientReadOnly from '../hooks/usePendingClientReadOnly';
import useClientOverview from '../hooks/useClientOverview';
import ClientOverview from '../components/client/ClientOverview';
import SEOHead from '../components/Seohead';
import Icon from '../components/ds/Icon';
import Avatar from '../components/ds/Avatar';

const TABS = ['overview', 'profile'];

export default function ClientDashboard() {
  const { t, i18n } = useTranslation();
  const { user, updateUser } = useAuth();
  const readOnly = usePendingClientReadOnly();
  const photoRef = useRef();
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') === 'profile' ? 'profile' : 'overview';   // /dashboard?tab=profile is linked from the public profile

  const overview = useClientOverview(user?.email);

  /* ── Profile form state (unchanged) ── */
  const [name,   setName]   = useState(user?.name   || '');
  const [bio,    setBio]    = useState(user?.bio    || '');
  const [region, setRegion] = useState(user?.region || '');
  const [photo,  setPhoto]  = useState(user?.photo  || '');
  const [saving,      setSaving]      = useState(false);
  const [saved,       setSaved]       = useState(false);
  const [saveError,   setSaveError]   = useState('');
  const [photoBusy,   setPhotoBusy]   = useState(false);
  const [nothingNew,  setNothingNew]  = useState(false);
  // What has been typed since the last save: the account's stored values flow into the form when they arrive (after a
  // reload, once the session answers) but never over text that is being typed.
  const touched = useRef(new Set());
  const storedBio = user?.bio, storedRegion = user?.region, storedPhoto = user?.photo;
  useEffect(() => { if (!touched.current.has('bio')) setBio(storedBio || ''); }, [storedBio]);
  useEffect(() => { if (!touched.current.has('region')) setRegion(storedRegion || ''); }, [storedRegion]);
  useEffect(() => { setPhoto(p => (p && p.startsWith('blob:') ? p : storedPhoto || '')); }, [storedPhoto]);

  if (!user) return null;

  const hour      = new Date().getHours();
  const greeting  = hour < 12 ? t('dash.greet.morning') : hour < 18 ? t('dash.greet.afternoon') : t('dash.greet.evening');
  const firstName = firstWord(name || user.name) || t('dash.role.client');
  const avatarSrc = photo || user.photo;

  /* ── Profile handlers ── */
  // A new picture is uploaded AND saved on the account in one step, and the answer of that save is checked: it used to
  // be awaited without looking at the result, so a refused save left the new picture on screen until the next refresh.
  async function handlePhotoFile(e) {
    const input = e.target;
    const file = input.files?.[0];
    input.value = '';                                  // picking the same file again must still fire
    if (!file) return;
    const before = photo;
    setPhoto(URL.createObjectURL(file));
    setPhotoBusy(true); setSaveError('');
    try {
      const url = await saveProfilePhoto({ file, email: user.email, updateUser });
      setPhoto(url);
      toast.success(t('profile.photo_saved'));
    } catch (err) {
      setPhoto(before && !before.startsWith('blob:') ? before : user.photo || '');
      toast.error(photoErrorText(err, t));
    } finally { setPhotoBusy(false); }
  }

  // Region and bio are saved when they changed — nothing forces every field to be filled before anything can be saved.
  // (The name is fixed after sign-up; the picture is saved when it is picked.)
  async function handleSave(e) {
    e.preventDefault();
    setNothingNew(false);
    const patch = {};
    const nextBio = bio.trim();
    if (nextBio !== (user.bio || '').trim()) patch.bio = nextBio;
    if (region !== (user.region || '')) patch.region = region;
    if (!Object.keys(patch).length) { setSaveError(''); setNothingNew(true); return; }
    setSaveError('');
    setSaving(true);
    // "Saved" only once the server has said so; a refusal says why instead.
    const res = await updateUser(user.email, patch);
    setSaving(false);
    if (res?.error) { setSaveError(profileSaveError(res, t)); return; }
    touched.current.clear();
    setBio(nextBio);
    setSaved(true);
    setTimeout(() => setSaved(false), 3000);
  }

  const completionItems = [
    { done: !!avatarSrc,                       label: t('cd.item.photo') },
    { done: !!(name || user.name || '').trim(), label: t('cd.item.full_name') },
    { done: !!region,                           label: t('cd.item.region') },
    { done: !!(bio  || user.bio  || '').trim(), label: t('cd.item.bio') },
  ];
  const completion = Math.round(completionItems.filter(i => i.done).length / completionItems.length * 100);
  const missing    = completionItems.filter(i => !i.done);
  const isComplete = completion === 100;

  function selectTab(next) {
    const p = new URLSearchParams(params);
    if (next === 'overview') p.delete('tab'); else p.set('tab', next);
    setParams(p, { replace: true });
  }

  // Arrow keys move between the two tabs; "forward" follows the reading direction.
  function onTabKey(e) {
    const rtl = i18n.dir() === 'rtl';
    const forward = rtl ? 'ArrowLeft' : 'ArrowRight';
    const back = rtl ? 'ArrowRight' : 'ArrowLeft';
    if (e.key !== forward && e.key !== back && e.key !== 'Home' && e.key !== 'End') return;
    e.preventDefault();
    const i = TABS.indexOf(tab);
    const next = e.key === 'Home' ? 0 : e.key === 'End' ? TABS.length - 1
      : (i + (e.key === forward ? 1 : -1) + TABS.length) % TABS.length;
    selectTab(TABS[next]);
    requestAnimationFrame(() => document.getElementById(`cd-tab-${TABS[next]}`)?.focus());
  }

  return (
    <div className="ds relative min-h-screen bg-ds-canvas pt-[66px] text-ds-ink">
      <SEOHead title={t('cdash.tab_overview')} url="/dashboard" noIndex />

      <div className="ds-wrap pb-20 pt-8 md:pt-10">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div className="min-w-0">
            <h1 className="m-0 text-h-md-m text-ds-ink md:text-h-md">
              {greeting}{i18n.language === 'ar' ? '،' : ','} <span className="text-ds-accent">{firstName}</span>
            </h1>
          </div>
          {!readOnly && (
            <Link to="/projects?post=1" className="ds-btn ds-btn-primary flex-none">
              <Icon name="add" size={18} />{t('nav.cta_project')}
            </Link>
          )}
        </header>

        <div role="tablist" aria-label={t('dash.role.client')} onKeyDown={onTabKey}
          className="mb-8 mt-6 flex gap-1 border-b border-ds-line">
          {TABS.map(key => {
            const active = tab === key;
            return (
              <button key={key} id={`cd-tab-${key}`} type="button" role="tab"
                aria-selected={active} aria-controls={`cd-panel-${key}`} tabIndex={active ? 0 : -1}
                onClick={() => selectTab(key)}
                className={`-mb-px min-h-11 border-b-2 px-4 text-[14px] font-semibold transition-colors ${
                  active ? 'border-ds-accent text-ds-ink' : 'border-transparent text-ds-mute hover:text-ds-ink'}`}>
                {t(`cdash.tab_${key}`)}
              </button>
            );
          })}
        </div>

        {tab === 'overview' ? (
          <div id="cd-panel-overview" role="tabpanel" aria-labelledby="cd-tab-overview">
            <ClientOverview overview={overview} canPost={!readOnly} />
          </div>
        ) : (
          <div id="cd-panel-profile" role="tabpanel" aria-labelledby="cd-tab-profile" className="mx-auto max-w-3xl">
            <section className="ds-card overflow-hidden">
              <div className="flex items-center gap-4 p-5 md:p-6">
                <div className="relative flex-none">
                  <Avatar className="flex h-20 w-20 items-center justify-center overflow-hidden rounded-2xl bg-ds-high text-[26px] font-bold text-ds-accent"
                    src={avatarSrc ? (avatarSrc.startsWith('data:') || avatarSrc.startsWith('blob:') ? avatarSrc : cldImg(avatarSrc)) : ''} initial={getInitials(name || user.email)} />
                  <button type="button" onClick={() => photoRef.current?.click()} aria-label={t('cd.item.photo')} disabled={photoBusy} aria-busy={photoBusy}
                    className="absolute -bottom-1.5 -end-1.5 flex h-9 w-9 items-center justify-center rounded-full border-2 border-ds-card bg-ds-accent text-ds-on-accent disabled:opacity-60">
                    <Icon name="photo_camera" size={18} />
                  </button>
                  <input type="file" accept="image/*" ref={photoRef} className="hidden" onChange={handlePhotoFile} />
                </div>
                <div className="min-w-0">
                  <p className="m-0 truncate text-[18px] font-bold text-ds-ink">{firstWord(name || user.name) || '—'}</p>
                  <p className="m-0 mt-0.5 truncate text-[13px] text-ds-mute" dir="ltr">{user.email}</p>
                  {region
                    ? <span className="ds-chip mt-2"><Icon name="location_on" size={14} />{region}</span>
                    : <p className="m-0 mt-2 text-[12px] text-ds-faint">{t('cd.no_region')}</p>}
                </div>
              </div>
              <div className="border-t border-ds-line px-5 py-4 md:px-6">
                <div className="mb-2 flex items-center justify-between gap-3">
                  <p className={`m-0 text-[13px] font-semibold ${isComplete ? 'text-ds-ok' : 'text-ds-ink-2'}`}>
                    {isComplete ? t('cd.profile_complete') : t('cd.complete_profile')}
                  </p>
                  <span className="text-[13px] font-bold tabular-nums text-ds-ink">{completion}%</span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-ds-high" role="progressbar" aria-valuenow={completion} aria-valuemin={0} aria-valuemax={100} aria-label={t('cd.complete_profile')}>
                  <div className={`h-full rounded-full transition-[width] duration-500 ${isComplete ? 'bg-ds-ok' : 'bg-ds-accent'}`} style={{ width: `${completion}%` }} />
                </div>
                {missing.length > 0 && (
                  <ul className="m-0 mt-3 flex list-none flex-wrap gap-2 p-0">
                    {missing.map(item => <li key={item.label} className="ds-chip">{item.label}</li>)}
                  </ul>
                )}
              </div>
            </section>

            <form onSubmit={handleSave} className="ds-card mt-6 overflow-hidden" noValidate>
              <div className="border-b border-ds-line px-5 py-4 md:px-6">
                <h2 className="m-0 text-[15px] font-bold text-ds-ink">{t('cd.profile_info')}</h2>
                <p className="m-0 mt-0.5 text-[12px] text-ds-mute">{t('cd.visible_clients')}</p>
              </div>

              <div className="space-y-5 px-5 py-5 md:px-6">
                <div>
                  <label htmlFor="cd-name" className="mb-1.5 block text-[13px] font-semibold text-ds-ink-2">{t('cd.full_name')}</label>
                  <input id="cd-name" className="ds-input opacity-70" value={name} readOnly aria-readonly="true"
                    placeholder={t('cd.full_name_placeholder')} onChange={e => setName(e.target.value)} />
                </div>

                <div>
                  <label htmlFor="cd-region" className="mb-1.5 block text-[13px] font-semibold text-ds-ink-2">{t('cd.region')}</label>
                  <div className="relative">
                    <select id="cd-region" className="ds-input pe-10" value={region} onChange={e => { touched.current.add('region'); setRegion(e.target.value); setSaveError(''); setNothingNew(false); }}>
                      <option value="">{t('cd.select_region')}</option>
                      {TUNISIAN_REGIONS.map(r => <option key={r} value={r}>{r}</option>)}
                    </select>
                    <Icon name="expand_more" size={20} className="pointer-events-none absolute end-3 top-1/2 -translate-y-1/2 text-ds-faint" />
                  </div>
                </div>

                <div>
                  <div className="mb-1.5 flex items-baseline justify-between gap-3">
                    <label htmlFor="cd-bio" className="text-[13px] font-semibold text-ds-ink-2">{t('cd.bio')}</label>
                    <span className={`text-[12px] tabular-nums ${bio.length > 260 ? 'text-ds-warn' : 'text-ds-faint'}`}>{bio.length}/300</span>
                  </div>
                  <textarea id="cd-bio" className="ds-input resize-none leading-relaxed" rows={4} maxLength={300}
                    value={bio} onChange={e => { touched.current.add('bio'); setBio(e.target.value); setSaveError(''); setNothingNew(false); }} placeholder={t('cd.bio_placeholder')} />
                </div>
              </div>

              <div className="border-t border-ds-line bg-ds-low px-5 py-4 md:px-6">
                {saveError && (
                  <p role="alert" className="m-0 mb-3 rounded-lg border border-ds-bad/40 bg-ds-bad/10 px-3.5 py-2.5 text-[13px] font-semibold text-ds-bad">{saveError}</p>
                )}
                {saved && (
                  <p role="status" className="m-0 mb-3 flex items-center gap-2 rounded-lg border border-ds-ok/40 bg-ds-ok/10 px-3.5 py-2.5 text-[13px] font-semibold text-ds-ok">
                    <Icon name="check_circle" size={18} />{t('cd.profile_saved')} {t('cd.changes_visible')}
                  </p>
                )}
                {nothingNew && <p role="status" className="m-0 mb-3 text-[13px] font-semibold text-ds-mute">{t('profile.nothing_to_save')}</p>}
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="m-0 text-[12px] text-ds-mute">{t('cd.changes_immediate')}</p>
                  <button type="submit" disabled={saving} className="ds-btn ds-btn-primary">
                    {saving ? t('cd.saving') : saved ? t('cd.saved') : t('cd.save_profile')}
                  </button>
                </div>
              </div>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
