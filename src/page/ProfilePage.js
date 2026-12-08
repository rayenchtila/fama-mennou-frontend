import { useRef, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useTranslation } from 'react-i18next';
import { cldImg } from '../utils/cloudinary';
import { saveProfilePhoto, photoErrorText } from '../utils/profilePhoto';
import { toast } from '../components/Toast';
import { profileSaveError, BIO_MAX } from '../utils/profileErrors';

const AVATAR_COLORS = ['bg-indigo-500','bg-emerald-500','bg-rose-500','bg-amber-500','bg-sky-500','bg-fuchsia-500'];
// skills are stored as text but can arrive as a list (older accounts): the box always holds the text form
const skillsText = s => (!s ? '' : Array.isArray(s) ? s.join(', ') : s);

export default function ProfilePage() {
  const { user, updateUser } = useAuth();
  const { t } = useTranslation();
  const fileRef = useRef();
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [bio, setBio] = useState(user?.bio || '');
  const [skills, setSkills] = useState(skillsText(user?.skills));

  if (!user) return null;

  const color = AVATAR_COLORS[(user.email?.charCodeAt(0) ?? 0) % AVATAR_COLORS.length];

  async function handlePhoto(e) {
    const input = e.target;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    try {
      await saveProfilePhoto({ file, email: user.email, updateUser });
      toast.success(t('profile.photo_saved'));
    } catch (err) {
      toast.error(photoErrorText(err, t));
    }
  }

  // "Saved!" only once the server has said so — a refused save (a bio over the limit, an expired session) shows why.
  // Only what changed is sent, and the skills always go as text: sending the stored LIST back made the database keep
  // it as "{Figma,UI}".
  async function handleSave() {
    if (saving) return;
    const patch = {};
    if (bio.trim() !== (user.bio || '').trim()) patch.bio = bio.trim();
    if (user.role === 'freelancer' && skills.trim() !== skillsText(user.skills).trim()) patch.skills = skills.trim();
    if (!Object.keys(patch).length) { setSaved(true); setTimeout(() => setSaved(false), 2000); return; }
    setSaving(true);
    setSaveError('');
    const res = await updateUser(user.email, patch);
    setSaving(false);
    if (res?.error) { setSaveError(profileSaveError(res, t)); return; }
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  }

  return (
    <div className="pt-24 pb-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-2xl mx-auto">
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white mb-8 flex items-center gap-2">
          <svg className="w-6 h-6 text-indigo-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}><path strokeLinecap="round" strokeLinejoin="round" d="M15.75 6a3.75 3.75 0 11-7.5 0 3.75 3.75 0 017.5 0zM4.501 20.118a7.5 7.5 0 0114.998 0A17.933 17.933 0 0112 21.75c-2.676 0-5.216-.584-7.499-1.632z"/></svg>
          {t('pp.title')}
        </h1>

        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 mb-4">
          {/* Avatar */}
          <div className="flex items-center gap-5 mb-6">
            <div className="relative group cursor-pointer" onClick={() => fileRef.current?.click()}>
              {user.photo ? (
                <img src={cldImg(user.photo)} alt={user.name} className="w-20 h-20 rounded-2xl object-cover shadow-md" />
              ) : (
                <div className={`w-20 h-20 rounded-2xl ${color} flex items-center justify-center text-white text-2xl font-bold shadow-md`}>
                  {user.name?.slice(0, 2).toUpperCase()}
                </div>
              )}
              <div className="absolute inset-0 rounded-2xl bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                <svg className="w-4 h-4 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z"/><path strokeLinecap="round" strokeLinejoin="round" d="M15 13a3 3 0 11-6 0 3 3 0 016 0z"/></svg>
              </div>
            </div>
            <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={handlePhoto} />
            <div>
              <p className="text-xl font-bold text-slate-900 dark:text-white">{user.name}</p>
              <p className="text-sm text-slate-500 dark:text-slate-400">{user.email}</p>
              <div className="flex gap-2 mt-2">
                <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-indigo-100 dark:bg-indigo-900/30 text-indigo-700 dark:text-indigo-400 capitalize">{user.role}</span>
              </div>
            </div>
          </div>

          {/* Info */}
          <div className="grid grid-cols-2 gap-4 mb-6">
            {[
              { label: t('pp.region'), value: user.region },
              { label: t('pp.gender'), value: user.gender },
              { label: t('pp.dob'), value: user.dob },
              { label: t('pp.status'), value: user.cinStatus },
            ].filter(f => f.value).map(({ label, value }) => (
              <div key={label} className="bg-slate-50 dark:bg-slate-800 rounded-xl p-3">
                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-0.5">{label}</p>
                <p className="text-sm font-semibold text-slate-700 dark:text-slate-200 capitalize">{value}</p>
              </div>
            ))}
          </div>

          {/* Editable fields */}
          <div className="space-y-4">
            {user.role === 'freelancer' && (
              <div>
                <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1.5">{t('pp.skills')}</label>
                <input
                  type="text"
                  value={skills}
                  onChange={e => setSkills(e.target.value)}
                  placeholder="React, Figma, SEO..."
                  className="w-full text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white px-3 py-2.5 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
            )}
            <div>
              <div className="flex items-baseline justify-between gap-3 mb-1.5">
                <label htmlFor="pp-bio" className="block text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">{t('pp.bio')}</label>
                <span className={`text-[11px] font-semibold tabular-nums ${bio.length > BIO_MAX - 40 ? 'text-amber-600 dark:text-amber-400' : 'text-slate-400'}`}>{bio.length}/{BIO_MAX}</span>
              </div>
              <textarea
                id="pp-bio"
                value={bio}
                onChange={e => { setBio(e.target.value); setSaveError(''); }}
                maxLength={BIO_MAX}
                aria-describedby="pp-bio-hint"
                rows={3}
                placeholder={t('pp.bio_placeholder')}
                className="w-full text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white px-3 py-2.5 resize-none focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
              <p id="pp-bio-hint" className="mt-1.5 mb-0 text-xs text-slate-500 dark:text-slate-400">{t('profile.bio_hint', { max: BIO_MAX })}</p>
            </div>
            {saveError && <p role="alert" className="m-0 text-sm font-medium text-rose-600 dark:text-rose-400">{saveError}</p>}
            <button
              onClick={handleSave}
              disabled={saving}
              className="w-full py-2.5 rounded-xl text-sm font-bold bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white transition-colors"
            >
              {saved
                ? <span className="flex items-center justify-center gap-1.5"><svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}><polyline points="20 6 9 17 4 12"/></svg>{t('pp.saved')}</span>
                : t('pp.save')}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
