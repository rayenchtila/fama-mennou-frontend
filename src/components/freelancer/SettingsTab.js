import { useState, useId } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../context/AuthContext';
import Icon from '../ds/Icon';
import ModalShell from '../ds/ModalShell';
import { firstWord } from '../../utils/names';

const API = process.env.REACT_APP_API_URL || 'https://famamennou-server.onrender.com/api';

// Account details, password change and sign-out. The password rules are the server's (8+ characters, at least one digit
// or symbol); the change goes through the same single call as before and the name shown is the first word only.
export default function SettingsTab({ user }) {
  const { t } = useTranslation();
  const { addNotification, authFetch, logout } = useAuth();
  const uid = useId();
  const [pw, setPw] = useState({ current: '', next: '', confirm: '' });
  const [error, setError] = useState('');
  const [ok, setOk] = useState(false);
  const [saving, setSaving] = useState(false);
  const [confirmLogout, setConfirmLogout] = useState(false);

  async function changePassword(e) {
    e.preventDefault();
    setError(''); setOk(false);
    if (!pw.current)                    { setError(t('fd.pw_current_required')); return; }
    if (pw.next.length < 8)             { setError(t('fl.pw_rules')); return; }
    if (!/[^A-Za-z]/.test(pw.next))     { setError(t('fl.pw_rules')); return; }
    if (pw.next !== pw.confirm)         { setError(t('fd.pw_mismatch')); return; }

    setSaving(true);
    try {
      // one call: it checks the current password and stores the new one together
      const res = await authFetch(`${API}/auth/change-password`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: user.email, currentPassword: pw.current, newPassword: pw.next }),
      });
      const data = await res.json();
      if (data.error === 'wrongPassword') { setError(t('fd.pw_wrong')); return; }
      if (data.error === 'validation_error' || data.error === 'passwordTooShort') { setError(t('fl.pw_rules')); return; }
      if (data.error) { setError(t('fd.pw_error')); return; }
      setOk(true);
      setPw({ current: '', next: '', confirm: '' });
      await addNotification({ type: 'user', kind: 'password_changed', title: t('fd.pw_changed_notif_title'), message: t('fd.pw_changed_notif_msg'), email: user.email, name: user.name });
    } catch { setError(t('fd.pw_network')); }
    finally { setSaving(false); }
  }

  const cin = user.cinStatus;
  const id = n => `${uid}-${n}`;
  const field = (name, labelKey, autoComplete) => (
    <div>
      <label htmlFor={id(name)} className="mb-1.5 block text-[13px] font-semibold text-ds-ink-2">{t(labelKey)}</label>
      <input id={id(name)} type="password" required autoComplete={autoComplete} dir="ltr" className="ds-input" value={pw[name]} onChange={e => setPw(p => ({ ...p, [name]: e.target.value }))} />
    </div>
  );

  return (
    <div className="mx-auto grid max-w-5xl items-start gap-6 lg:grid-cols-2">
      <div className="space-y-6">
        <section className="ds-card p-5 md:p-6" aria-labelledby={id('account')}>
          <h2 id={id('account')} className="m-0 mb-3 text-[15px] font-bold text-ds-ink">{t('fd.account_info')}</h2>
          <dl className="m-0 divide-y divide-ds-line">
            {[
              [t('fd.email'), <span dir="ltr">{user.email}</span>],
              [t('fd.name'), firstWord(user.name) || '—'],
              [t('fd.role'), t('dash.role.freelancer')],
              [t('fd.cin_status'), <span className={`ds-chip ${cin === 'approved' ? '!text-ds-ok' : cin === 'pending' ? '!text-ds-warn' : '!text-ds-bad'}`}>{cin === 'approved' ? t('fd.verified') : cin === 'pending' ? t('fd.pending') : t('fd.unverified')}</span>],
            ].map(([label, value], i) => (
              <div key={i} className="flex items-center justify-between gap-4 py-3">
                <dt className="text-[13px] text-ds-mute">{label}</dt>
                <dd className="m-0 min-w-0 break-words text-end text-[14px] font-semibold text-ds-ink">{value}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section className="ds-tonal flex flex-wrap items-center justify-between gap-4 p-5" aria-labelledby={id('out')}>
          <div className="min-w-0">
            <h2 id={id('out')} className="m-0 text-[14px] font-bold text-ds-ink">{t('fd.sign_out')}</h2>
            <p className="m-0 mt-1 text-[13px] text-ds-mute">{t('fl.signout_sub')}</p>
          </div>
          <button type="button" onClick={() => setConfirmLogout(true)} className="ds-btn !border-ds-bad/60 !text-ds-bad"><Icon name="logout" size={18} flip />{t('fd.tab.logout')}</button>
        </section>
      </div>

      <form onSubmit={changePassword} noValidate className="ds-card space-y-4 p-5 md:p-6" aria-labelledby={id('pw')}>
        <h2 id={id('pw')} className="m-0 text-[15px] font-bold text-ds-ink">{t('fd.change_password')}</h2>
        {field('current', 'fd.current_pw', 'current-password')}
        {field('next', 'fd.new_pw', 'new-password')}
        {field('confirm', 'fd.confirm_pw', 'new-password')}
        <p className="m-0 text-[12px] text-ds-faint">{t('fl.pw_rules')}</p>
        {error && <p role="alert" className="m-0 rounded-lg border border-ds-bad/40 bg-ds-bad/10 px-3.5 py-2.5 text-[13px] font-semibold text-ds-bad">{error}</p>}
        {ok && <p role="status" className="m-0 flex items-center gap-2 rounded-lg border border-ds-ok/40 bg-ds-ok/10 px-3.5 py-2.5 text-[13px] font-semibold text-ds-ok"><Icon name="check_circle" size={18} />{t('fd.pw_success')}</p>}
        <button type="submit" disabled={saving} className="ds-btn ds-btn-primary w-full">{saving ? t('fd.changing') : t('fd.change_password')}</button>
      </form>

      {confirmLogout && (
        <ModalShell onClose={() => setConfirmLogout(false)} maxWidth={400} labelledBy={id('lo')}>
          <h3 id={id('lo')} className="m-0 mb-1.5 text-[18px] font-extrabold text-ds-ink">{t('fd.logout_confirm')}</h3>
          <p className="m-0 text-[13.5px] leading-relaxed text-ds-mute">{t('fd.logout_redirect')}</p>
          <div className="mt-5 flex gap-2.5">
            <button type="button" onClick={() => setConfirmLogout(false)} className="ds-btn ds-btn-tonal ds-btn-lg flex-1">{t('fd.cancel')}</button>
            <button type="button" onClick={() => { logout(); setConfirmLogout(false); }} className="ds-btn ds-btn-lg flex-1 !bg-[#b91c1c] !text-white">{t('fd.yes_logout')}</button>
          </div>
        </ModalShell>
      )}
    </div>
  );
}
