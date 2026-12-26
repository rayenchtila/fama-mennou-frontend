import { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../context/AuthContext';
import { cldImg } from '../utils/cloudinary';
import SEOHead, { PersonJsonLd } from '../components/Seohead';
import Icon from '../components/ds/Icon';
import { firstWord, getInitials } from '../utils/names';
import { formatDate } from '../utils/formatDate';
import { emailName } from '../utils/memberId';
import useMemberId from '../hooks/useMemberId';

const API = process.env.REACT_APP_API_URL || 'https://api.famamennou.tn/api';

const ensureHttp = url => (url && !/^https?:\/\//.test(url) ? `https://${url}` : url);
const parseSkills = raw =>
  Array.isArray(raw) ? raw.filter(Boolean)
  : typeof raw === 'string' && raw.trim() ? raw.split(',').map(s => s.trim()).filter(Boolean) : [];

// Five stars read as one picture: "4 out of 5", not five anonymous icons.
function Stars({ value }) {
  const { t } = useTranslation();
  const v = Math.max(0, Math.min(5, Math.round(value)));
  return (
    <span role="img" aria-label={t('fl.rating_of', { value: Number(value).toFixed(1) })} className="inline-flex items-center gap-0.5 text-ds-warn">
      {[1, 2, 3, 4, 5].map(i => <Icon key={i} name="star" size={16} fill={i <= v} className={i <= v ? '' : 'opacity-40'} />)}
    </span>
  );
}

const Section = ({ id, title, children }) => (
  <section aria-labelledby={id} className="mt-8">
    <h2 id={id} className="m-0 mb-3 border-b border-ds-line pb-2.5 text-[15px] font-bold text-ds-ink">{title}</h2>
    {children}
  </section>
);

// A person's public profile. Everything here is data the platform really holds for them: name (first word only), title,
// region, availability, member-since year, skills, portfolio link, bio, and the reviews other members left — the rating
// is computed from those reviews. (There is deliberately no "projects completed" number: nothing records it.)
export default function PublicProfilePage() {
  const { email: rawEmail } = useParams();
  const { users, user: currentUser, authFetch } = useAuth();
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();

  const [reviews, setReviews] = useState([]);
  const [loadingReviews, setLoadingReviews] = useState(true);
  const [photoFailed, setPhotoFailed] = useState(false);          // a photo that will not load falls back to the initial

  const { id: memberId, publicId } = useMemberId(rawEmail || '', currentUser?.email);
  const email = memberId || '';
  // An address never stays in the address bar, where it would be copied and shared with the link.
  useEffect(() => {
    if (publicId && publicId !== rawEmail) navigate(`/profile/${encodeURIComponent(publicId)}`, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [publicId, rawEmail]);
  const list = users || [];
  const profile = list.find(u => u.email?.toLowerCase() === email.toLowerCase());
  useEffect(() => { setPhotoFailed(false); }, [profile?.photo]);

  // record a profile view (skipped for own profile / logged-out visitors — handled server-side, this call is fire-and-forget)
  useEffect(() => {
    if (!email || !currentUser?.email) return;
    authFetch(`${API}/users/${encodeURIComponent(email)}/view`, { method: 'POST' }).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [email]);

  useEffect(() => {
    if (!email) return;
    setLoadingReviews(true);
    fetch(`${API}/reviews/${encodeURIComponent(email)}`)
      .then(r => r.json())
      .then(data => setReviews(Array.isArray(data) ? data : []))
      .catch(() => setReviews([]))
      .finally(() => setLoadingReviews(false));
  }, [email]);

  const shell = children => <div className="ds relative min-h-screen bg-ds-canvas pt-[66px] text-ds-ink">{children}</div>;

  if (!profile && (list.length === 0 || !memberId)) {
    return shell(<div aria-busy="true" role="status" className="mx-auto max-w-3xl px-5 pt-10"><span className="sr-only">{t('Loading…')}</span><div className="ds-skeleton h-44 rounded-2xl" /><div className="ds-skeleton mt-6 h-28 rounded-2xl" /></div>);
  }
  if (!profile) {
    return shell(
      <div className="mx-auto max-w-3xl px-5 pt-16 text-center">
        <span aria-hidden="true" className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-ds-high text-ds-accent"><Icon name="person_off" size={28} /></span>
        <p className="m-0 text-[17px] font-bold text-ds-ink-2">{t('Profile not found')}</p>
        <button type="button" onClick={() => navigate(-1)} className="ds-btn ds-btn-tonal mt-5"><Icon name="arrow_back" size={18} flip />{t('Back')}</button>
      </div>
    );
  }

  const shownName = firstWord(profile.name) || emailName(email);
  const skills = parseSkills(profile.skills);
  const isFreelancer = profile.role === 'freelancer';
  const avgRating = reviews.length ? reviews.reduce((s, r) => s + r.rating, 0) / reviews.length : 0;
  const memberYear = profile.registeredAt ? new Date(profile.registeredAt).getFullYear() : null;
  const isOwn = currentUser?.email?.toLowerCase() === email.toLowerCase();
  const portfolioHref = ensureHttp(profile.portfolio_url);
  const roleLabel = isFreelancer ? t('Freelancer') : profile.role === 'client' ? t('Client') : profile.role || '—';
  const avail = profile.availability === 'busy' ? 'busy' : profile.availability === 'unavailable' ? 'unavailable' : 'available';
  const availCls = avail === 'unavailable' ? 'text-ds-bad' : avail === 'busy' ? 'text-ds-warn' : 'text-ds-ok';
  const availDot = avail === 'unavailable' ? 'bg-ds-bad' : avail === 'busy' ? 'bg-ds-warn' : 'bg-ds-ok';
  const seoDesc = profile.bio
    ? profile.bio.slice(0, 155)
    : `${shownName} — ${roleLabel} sur FamaMennou${skills.length ? `. Compétences : ${skills.slice(0, 4).join(', ')}` : ''}.`;

  return shell(
    <main className="mx-auto w-full max-w-3xl px-5 pb-28 pt-6 md:pb-16">
      <SEOHead
        title={`${shownName} — ${roleLabel}`}
        url={`/profile/${encodeURIComponent(publicId || email)}`}
        description={seoDesc}
        image={profile.avatar_url || undefined}
        type="profile"
        keywords={`${shownName}, freelancer tunisie, ${skills.slice(0, 3).join(', ')}, profil freelance`}
      />
      <PersonJsonLd user={{ name: shownName, email: publicId || email, role: profile.role, bio: profile.bio, avatar: profile.avatar_url }} />

      <button type="button" onClick={() => navigate(-1)} className="ds-btn ds-btn-tonal ds-btn-sm"><Icon name="arrow_back" size={18} flip />{t('Back')}</button>

      <article aria-labelledby="pp-name" className="ds-card mt-5 p-5 md:p-7">
        <div className="flex items-start gap-4 md:gap-5">
          <div className="flex h-20 w-20 flex-none items-center justify-center overflow-hidden rounded-2xl bg-ds-high text-[28px] font-bold text-ds-accent md:h-24 md:w-24">
            {profile.photo && !photoFailed
              ? <img src={profile.photo.startsWith('data:') ? profile.photo : cldImg(profile.photo)} alt="" className="h-full w-full object-cover" onError={() => setPhotoFailed(true)} />
              : getInitials(profile.name || emailName(profile.email))}
          </div>
          <div className="min-w-0 flex-1">
            <h1 id="pp-name" className="m-0 text-[24px] font-extrabold leading-tight tracking-tight text-ds-ink md:text-[28px]">{shownName}</h1>
            {profile.title && <p className="m-0 mt-1 text-[14px] font-semibold text-ds-accent">{profile.title}</p>}
            <ul className="m-0 mt-3 flex list-none flex-wrap items-center gap-x-4 gap-y-2 p-0 text-[13px] text-ds-mute">
              {isOwn && <li dir="ltr" className="flex items-center gap-1.5"><Icon name="mail" size={16} />{profile.email}</li>}
              {profile.region && <li className="flex items-center gap-1.5"><Icon name="location_on" size={16} />{profile.region}</li>}
              {isFreelancer && <li className={`flex items-center gap-1.5 font-semibold ${availCls}`}><span aria-hidden="true" className={`h-2 w-2 rounded-full ${availDot}`} />{t(avail === 'busy' ? 'Busy' : avail === 'unavailable' ? 'Unavailable' : 'Available')}</li>}
              {memberYear && <li className="flex items-center gap-1.5"><Icon name="calendar_month" size={16} />{t('Since {{year}}', { year: memberYear })}</li>}
            </ul>
          </div>
        </div>
        <p dir="auto" className={`m-0 mt-5 border-t border-ds-line pt-5 text-[14.5px] leading-relaxed ${profile.bio ? 'text-ds-ink-2' : 'italic text-ds-faint'}`}>
          {profile.bio || t('No bio added yet.')}
        </p>
      </article>

      <dl className="m-0 mt-4 grid grid-cols-3 gap-px overflow-hidden rounded-2xl border border-ds-line bg-ds-line">
        {[
          [t('Rating'), reviews.length ? avgRating.toFixed(1) : '—'],
          [t('Reviews'), loadingReviews ? '…' : reviews.length],
          [t('Member since'), memberYear || '—'],
        ].map(([label, value]) => (
          <div key={label} className="bg-ds-card p-4 text-center">
            <dd className="m-0 text-[22px] font-extrabold tabular-nums text-ds-ink">{value}</dd>
            <dt className="mt-1 text-[12px] font-semibold text-ds-mute">{label}</dt>
          </div>
        ))}
      </dl>

      {isFreelancer && (
        <Section id="pp-skills" title={t('Skills & Expertise')}>
          {skills.length > 0
            ? <ul className="m-0 flex list-none flex-wrap gap-2 p-0">{skills.map((s, i) => <li key={i} className="ds-chip ds-chip-accent !text-[13px]">{s}</li>)}</ul>
            : <p className="m-0 text-[14px] text-ds-faint">{t('No skills added yet.')}</p>}
        </Section>
      )}

      {isFreelancer && (
        <Section id="pp-portfolio" title={t('fd.item.portfolio')}>
          {portfolioHref ? (
            <a href={portfolioHref} target="_blank" rel="noopener noreferrer" className="ds-tonal ds-tonal-hover flex items-center gap-3 p-4">
              <span aria-hidden="true" className="flex h-10 w-10 flex-none items-center justify-center rounded-lg bg-ds-high text-ds-accent"><Icon name="link" size={22} /></span>
              <span className="min-w-0 flex-1">
                <span className="block text-[13px] font-semibold text-ds-ink">{t('fd.portfolio_open')}</span>
                <span dir="ltr" className="block truncate text-[12.5px] text-ds-mute">{portfolioHref}</span>
              </span>
              <Icon name="open_in_new" size={18} flip className="flex-none text-ds-faint" />
            </a>
          ) : <p className="m-0 text-[14px] text-ds-faint">{t('No portfolio link added yet.')}</p>}
        </Section>
      )}

      <Section id="pp-reviews" title={t('Reviews & Ratings')}>
        {loadingReviews ? (
          <p role="status" aria-busy="true" className="m-0 text-[14px] text-ds-mute">{t('Loading…')}</p>
        ) : reviews.length === 0 ? (
          <p className="m-0 text-[14px] text-ds-faint">{t('No reviews yet.')}</p>
        ) : (
          <>
            <p className="m-0 mb-4 flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="text-[28px] font-extrabold tabular-nums text-ds-ink">{avgRating.toFixed(1)}</span>
              <Stars value={avgRating} />
              <span className="text-[13px] text-ds-mute">{t('ppp.reviews_count', { count: reviews.length })}</span>
            </p>
            <ul className="m-0 grid list-none gap-3 p-0">
              {reviews.map((r, i) => (
                <li key={i} className="ds-tonal p-4">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span className="text-[14px] font-bold text-ds-ink">{firstWord(r.clientName || r.client_name) || '—'}</span>
                    <Stars value={r.rating} />
                    {r.created_at && <span className="text-[12px] text-ds-faint">{formatDate(r.created_at, i18n.language)}</span>}
                  </div>
                  {r.comment && <p dir="auto" className="m-0 mt-2 text-[14px] leading-relaxed text-ds-ink-2">{r.comment}</p>}
                </li>
              ))}
            </ul>
          </>
        )}
      </Section>

      {/* One element: a bar fixed to the bottom of a phone, a plain block under the content from md up. */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-ds-line bg-ds-canvas p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:static md:mt-8 md:border-0 md:bg-transparent md:p-0">
        {isOwn ? (
          <div className="ds-tonal flex flex-wrap items-center justify-between gap-3 p-3 md:p-4">
            <div className="min-w-0">
              <p className="m-0 text-[13px] font-bold text-ds-ink">{t('This is your profile')}</p>
              <p className="m-0 hidden text-[12px] text-ds-mute md:block">{t('Update your info from the dashboard')}</p>
            </div>
            <Link to="/dashboard?tab=profile" className="ds-btn ds-btn-primary flex-none"><Icon name="edit" size={18} />{t('Edit profile')}</Link>
          </div>
        ) : currentUser ? (
          <Link to={`/messages?with=${encodeURIComponent(email)}`} className="ds-btn ds-btn-primary ds-btn-lg w-full"><Icon name="chat" size={20} />{t('Send a message')}</Link>
        ) : null}
      </div>
    </main>
  );
}
