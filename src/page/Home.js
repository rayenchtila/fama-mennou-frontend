import { useState, useEffect, useMemo } from 'react';
import { Link, useNavigate, Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useTranslation } from 'react-i18next';
import SEOHead, { OrganizationJsonLd, WebSiteJsonLd, LocalBusinessJsonLd, FAQJsonLd } from '../components/Seohead';
import HomeAdVideo from '../components/HomeAdVideo';
import HomeAddProject from '../components/HomeAddProject';
import HomeBackground, { HomeCallBand } from '../components/home/HomeBackground';
import Approach, { useReveal } from '../components/home/Approach';
import TalentScene from '../components/home/TalentScene';
import { PaymentStamp, RoleStack, SidewaysSteps } from '../components/home/ScrollScenes';
import useScrollScene from '../components/home/useScrollScene';
import Tally from '../components/home/Tally';
import '../components/home/homeAir.css';
import DemoVideoSection from '../components/DemoVideoSection';
import Icon from '../components/ds/Icon';
import CategoryPills from '../components/ds/CategoryPills';
import { cldImg } from '../utils/cloudinary';
import { firstWord, getInitials } from '../utils/names';
import { normalizeUser } from '../utils/normalizeUser';
import { budgetLabel } from '../utils/budget';
import { optionLabel } from '../utils/projectOptions';
import useLivePoll from '../hooks/useLivePoll';
import { loadFreelancerStats, loadProjectStats } from '../utils/liveStats';
import { emailName } from '../utils/memberId';

const API = process.env.REACT_APP_API_URL || 'https://api.famamennou.tn/api';
const nf = new Intl.NumberFormat('fr-TN');
// The full stop of each word of the hero promise, one colour per audience: clients · freelancers · learners
// (the same three colours the background scenes use). Decoration only: the words themselves are in the text colour.
const HERO_DOTS = ['#5B4FE9', '#0F766E', '#C2410C'];

// Direction (stated up front, per the frontend-design skill): the supplied
// "Dark Precision Minimalist" system — obsidian slate-indigo canvas, hairline
// glass borders, indigo→violet accents — applied to the page that already
// existed, section for section. The one recurring move is the *verification
// glow*: every "this has been checked" signal (the verified tick on a profile,
// the review step of the payment flow) carries the same soft accent halo, so
// trust has one visual vocabulary. Desktop and phone are laid out separately:
// the phone gets a stacked search, scroll-snap rails instead of tall stacks and
// a vertical timeline for the steps.

const AVATAR_GRADIENTS = [
  '#818cf8',
  '#7c3aed',
  '#4f46e5',
];
function pickGradient(seed) {
  const code = (seed || '').charCodeAt(0) || 0;
  return AVATAR_GRADIENTS[code % AVATAR_GRADIENTS.length];
}

const COURSE_GRADIENTS = {
  Technology: '#818cf8',
  Design: '#7c3aed',
  Marketing: '#4f46e5',
  Writing: '#818cf8',
  'E-commerce': '#06b6d4',
  Finance: '#7c3aed',
};
const DEFAULT_COURSE_GRADIENT = '#818cf8';

// ── Shared section pieces ─────────────────────────────────────────────────────
function SectionHeader({ title, sub, to, cta }) {
  return (
    <div className={`mb-8 flex flex-wrap items-end justify-between gap-4 md:mb-12`}>
      <div className="min-w-0 max-w-3xl">
        <h2 className="home-h2 text-ds-ink">{title}</h2>
        {sub && <p className="home-lead mt-3 text-ds-mute">{sub}</p>}
      </div>
      {to && (
        <Link to={to} className="ds-btn ds-btn-glass ds-btn-sm flex-none">
          {cta} <Icon name="arrow_forward" size={16} flip />
        </Link>
      )}
    </div>
  );
}

// Phone: a scroll-snap rail that bleeds to the screen edges. Tablet and up: a
// regular grid. Children size themselves with `w-[84%] sm:w-[55%] md:w-auto`.
function CardRail({ children, className = '' }) {
  return (
    <div className={`ds-snap-x -mx-5 scroll-px-5 px-5 pb-3 md:mx-0 md:grid md:grid-cols-2 md:gap-5 md:overflow-visible md:px-0 md:pb-0 lg:grid-cols-3 ${className}`}>
      {children}
    </div>
  );
}
const RAIL_ITEM = 'w-[84%] sm:w-[55%] md:w-auto';

function SkeletonCard({ height = 220 }) {
  return <div className={`ds-card ds-skeleton ${RAIL_ITEM}`} style={{ height }} aria-hidden="true" />;
}
function StateMessage({ text }) {
  return (
    <div className="ds-card w-full px-6 py-10 text-center text-[17px] text-ds-mute md:col-span-full">
      {text}
    </div>
  );
}

// ── Section: Hero ─────────────────────────────────────────────────────────────
function HeroSection() {
  const [typeIdx, setTypeIdx] = useState(0);
  const [query, setQuery] = useState('');
  const navigate = useNavigate();
  const { t } = useTranslation();
  const { user } = useAuth();

  const SEARCH_LABELS = [t('home.search.tab1'), t('home.search.tab2'), t('home.search.tab3')];
  const SEARCH_PLACEHOLDERS = [t('home.search.ph1'), t('home.search.ph2'), t('home.search.ph3')];

  const handleSearch = (e) => {
    e.preventDefault();
    const q = query.trim();
    const paths = ['/freelancers', '/clients', '/courses'];
    navigate(q ? `${paths[typeIdx]}?q=${encodeURIComponent(q)}` : paths[typeIdx]);
  };

  const title = t('home.hero.title');
  const words = title.split(/\s+/).filter(Boolean);
  const goToForm = (e) => {
    const form = document.getElementById('add-project');
    if (!form) return;
    e.preventDefault();
    const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    form.scrollIntoView({ behavior: still ? 'auto' : 'smooth', block: 'start' });
    form.querySelector('input')?.focus({ preventScroll: true });
  };
  const heroRef = useReveal(); // the copy column plays its arrival once, the first time it is seen

  return (
    <section className="relative overflow-hidden">
      <div className="ds-ambient" aria-hidden="true" />
      <div className="ds-wrap home-hero-grid relative grid items-center gap-10 pb-14 pt-12 md:pb-20 md:pt-20 lg:grid-cols-[1.1fr_0.9fr] lg:gap-16 lg:pb-24 lg:pt-24">

        {/* Copy column — each part arrives from its own side and docks (homeMotion.css: .fm-hero) */}
        <div ref={heroRef} className="fm-hero min-w-0">
          {/* The promise, large and light: one word per line, each closed by a full stop in the colour of its
              audience. Words arrive from their own side. The h1 keeps the whole sentence for screen readers. */}
          <p className="fm-h fm-seal m-0 mb-6 inline-block rounded-md px-2.5 py-1 text-base font-medium leading-snug"
            style={{ background: '#FACC15', color: '#1B1B2F' }}>
            {t('home.hero.subtitle')}
          </p>
          <h1 aria-label={title} className="home-h1 m-0 flex flex-col items-start text-ds-ink">
            {words.map((w, i) => (
              <span key={i} aria-hidden="true" className={`fm-h fm-h${Math.min(i + 1, 3)} block`}>
                {w.replace(/\.$/, '')}{w.endsWith('.') && <span style={{ color: HERO_DOTS[i % HERO_DOTS.length] }}>.</span>}
              </span>
            ))}
          </h1>

          {/* One main action. A visitor or a client goes to the form just below; a freelancer, who does not post
              projects (the form is not drawn for one), goes to the open projects. */}
          <div className="fm-h fm-more mt-9 flex flex-col gap-3 sm:flex-row">
            {user && user.role !== 'client' ? (
              <Link to="/clients" className="ds-btn ds-btn-primary ds-btn-lg">{t('home.ac.client.cta')}</Link>
            ) : (
              <a href="#add-project" onClick={goToForm} className="ds-btn ds-btn-primary ds-btn-lg">{t('home.final.post')}</a>
            )}
            <Link to="/freelancers" className="ds-btn ds-btn-glass ds-btn-lg">{t('home.final.explore')}</Link>
          </div>

          {/* Type tabs + search */}
          <div className="fm-h fm-more mt-8 w-full max-w-xl">
            <div role="tablist" aria-label={t('home.search.btn')}
              className="mb-3 flex w-full rounded-xl border border-ds-line bg-ds-low p-1 sm:inline-flex sm:w-auto">
              {SEARCH_LABELS.map((label, i) => (
                <button key={label} type="button" role="tab" aria-selected={typeIdx === i} onClick={() => setTypeIdx(i)}
                  className={`flex-1 rounded-lg px-4 py-2 text-[15px] font-medium transition-all sm:flex-none sm:px-5 ${
                    typeIdx === i ? 'bg-ds-fill text-white shadow-ds-btn' : 'text-ds-mute hover:text-ds-ink'}`}>
                  {label}
                </button>
              ))}
            </div>
            <form onSubmit={handleSearch} className="ds-search ps-4" role="search">
              <Icon name="search" size={20} className="flex-none text-ds-faint" />
              <input value={query} onChange={e => setQuery(e.target.value)} placeholder={SEARCH_PLACEHOLDERS[typeIdx]}
                aria-label={SEARCH_PLACEHOLDERS[typeIdx]} />
              <button type="submit" className="ds-btn ds-btn-primary !min-h-11 flex-none !px-3.5 sm:!px-5" aria-label={t('home.search.btn')}>
                <span className="hidden sm:inline">{t('home.search.btn')}</span>
                <Icon name="arrow_forward" size={20} flip className="sm:hidden" />
              </button>
            </form>
          </div>
        </div>

        {/* Visual — the video the admin published under "Publicité" (live today), in the exact spot the
            photo used to take; it draws its own glow + card chrome. With no campaign live there is
            nothing to show: the wrapper stays empty, so it is hidden and adds no gap. */}
        <div className="home-hero-visual min-w-0 empty:hidden">
          <HomeAdVideo variant="hero" />
        </div>

      </div>
    </section>
  );
}

// ── Section: Trust strip — live platform counts. Every tile reads the same
// public /stats endpoints the Freelancers and Clients pages use, so each number
// is real, refreshes itself while the page is open, and moves up *or down* as
// freelancers get verified (or leave) and clients post projects — nobody
// hand-edits a figure here. No "+" suffix: the values are exact.
function TrustStripSection() {
  const { t } = useTranslation();
  const { data, loading } = useLivePoll(async () => {
    const [fl, pr] = await Promise.all([loadFreelancerStats(), loadProjectStats()]);
    return { verified: fl.verified, activeClients: pr.activeClients, regions: fl.regions, proposals: pr.proposalsSent };
  });

  const tiles = [
    { value: data?.verified,      desc: t('home.trust.t1d'), accent: true },
    { value: data?.activeClients, desc: t('home.trust.t2d') },
    { value: data?.regions,       desc: t('home.trust.t3d') },
    { value: data?.proposals,     desc: t('home.trust.t4d') },
  ];
  return (
    <section className="home-sec">
      <div className="ds-wrap grid grid-cols-2 gap-x-6 gap-y-10 md:gap-x-0 lg:grid-cols-4">
        {tiles.map((tile, i) => (
          <Approach key={i} index={i} count={tiles.length} className="home-col md:pe-6">
            <Tally value={tile.value} fallback={loading ? '…' : '—'} className={`block text-[44px] font-normal leading-none tracking-tight tabular-nums sm:text-[60px] ${tile.accent ? 'text-ds-accent' : 'text-ds-ink'}`} />
            <p className="mt-3 text-base leading-[1.45] text-ds-mute">{tile.desc}</p>
          </Approach>
        ))}
      </div>
    </section>
  );
}

// ── Section: Available talent — live from the directory endpoint (the same one the
// Freelancers page uses), with the same category tabs. Top-rated first; only
// freelancers who mark themselves available. ─────────────────────────────────────
const TALENT_COUNT = 4;

function useTalents(category) {
  const [state, setState] = useState({ items: [], loading: true, error: false });

  useEffect(() => {
    let cancelled = false;
    setState(s => ({ ...s, loading: true, error: false }));
    const q = new URLSearchParams({ page: '1', limit: String(TALENT_COUNT), sort: 'rating', availability: 'available' });
    if (category !== 'All') q.set('category', category);
    const url = `${API}/users/public/freelancers?${q}`;
    const load = () => fetch(url).then(r => r.json());
    // A transient 429/500 (e.g. right as Neon wakes from an idle suspend) answers with a
    // non-list body — retry once before showing an error.
    load()
      .then(d => (Array.isArray(d?.rows) ? d : new Promise(res => setTimeout(res, 2000)).then(load)))
      .then(d => {
        if (cancelled) return;
        const ok = Array.isArray(d?.rows);
        setState({
          items: ok ? d.rows.slice(0, TALENT_COUNT).map(r => ({
            ...normalizeUser(r, false),
            aggRating: Number(r.agg_rating) || 0,
            aggReviews: Number(r.agg_review_count) || 0,
          })) : [],
          loading: false,
          error: !ok,
        });
      })
      .catch(() => { if (!cancelled) setState({ items: [], loading: false, error: true }); });
    return () => { cancelled = true; };
  }, [category]);

  return state;
}

function TalentCard({ f, index }) {
  const { t } = useTranslation();
  const skills = (Array.isArray(f.skills) ? f.skills : String(f.skills || '').split(',')).map(s => String(s).trim()).filter(Boolean).slice(0, 4);
  const role = f.title || skills[0] || '';
  const availCls = f.availability === 'unavailable' ? 'text-ds-bad' : f.availability === 'busy' ? 'text-ds-warn' : 'text-ds-ok';
  const availLabel = f.availability === 'unavailable' ? t('Unavailable') : f.availability === 'busy' ? t('Busy') : t('Available');

  return (
    <Approach as="article" index={index} count={TALENT_COUNT} className={`ds-card ds-card-hover relative flex flex-col p-5 ${RAIL_ITEM}`}>
      <div className="flex items-start gap-3.5">
        <span className="relative flex-none">
          {f.photo ? (
            <img src={cldImg(f.photo)} alt="" loading="lazy" className="h-14 w-14 rounded-xl bg-ds-high object-cover"
              onError={e => { e.currentTarget.style.display = 'none'; e.currentTarget.nextSibling.style.display = 'flex'; }} />
          ) : null}
          <span className="h-14 w-14 items-center justify-center rounded-xl text-base font-medium text-white"
            style={{ background: pickGradient(f.email || f.name), display: f.photo ? 'none' : 'flex' }}>
            {getInitials(f.name)}
          </span>
          <span className="ds-verified absolute -bottom-1 -end-1 flex h-5 w-5 items-center justify-center rounded-full bg-[#4338ca] text-white ring-2 ring-ds-card" title={t('Verified')}>
            <Icon name="check" size={13} />
          </span>
        </span>
        <div className="min-w-0 flex-1">
          <h3 dir="auto" className="m-0 truncate text-[16px] font-medium text-ds-ink">{firstWord(f.name)}</h3>
          {role && <p dir="auto" className="m-0 mt-0.5 line-clamp-2 text-[15px] font-medium leading-[1.35] text-ds-accent">{role}</p>}
        </div>
      </div>

      <div className="mt-3.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
        {f.region && <span className="inline-flex items-center gap-1 text-ds-faint"><Icon name="location_on" size={14} />{f.region}</span>}
        <span className={`inline-flex items-center gap-1.5 font-medium ${availCls}`}><span className="ds-dot" />{availLabel}</span>
      </div>

      {f.bio && <p dir="auto" className="m-0 mt-3 line-clamp-3 text-[16px] leading-5 text-ds-mute">{f.bio}</p>}

      {skills.length > 0 && (
        <div className="mt-3.5 flex flex-wrap gap-1.5">
          {skills.map(s => <span key={s} className="ds-tag"><bdi>{s}</bdi></span>)}
        </div>
      )}

      <div className="mt-auto pt-[18px]">
        <div className="flex items-end justify-between gap-3 border-t border-ds-line pt-4">
          <div className="min-w-0">
            <span className="block text-[13px] font-medium text-ds-faint">{t('home.tl.rating')}</span>
            {f.aggRating > 0 ? (
              <span className="inline-flex items-center gap-1 text-[17px] font-medium text-ds-ink">
                <Icon name="star" size={16} fill className="text-ds-warn" />
                <span className="tabular-nums">{f.aggRating.toFixed(1)}</span>
                {f.aggReviews > 0 && <span className="text-sm font-medium tabular-nums text-ds-faint">({f.aggReviews})</span>}
              </span>
            ) : (
              <span className="text-[17px] font-medium text-ds-ink">{t('home.ff.new')}</span>
            )}
          </div>
          {/* The whole card is the link target (stretched): a single tab stop. */}
          <Link to={`/profile/${encodeURIComponent(f.email)}`} className="ds-btn ds-btn-accent ds-btn-sm after:absolute after:inset-0 after:content-['']">
            {t('home.tl.profile')}
          </Link>
        </div>
      </div>
    </Approach>
  );
}

function TalentsSection() {
  const { t } = useTranslation();
  const [category, setCategory] = useState('All');
  const { items, loading, error } = useTalents(category);
  const firstLoad = loading && items.length === 0;
  const empty = !loading && !error && items.length === 0;

  return (
    <section className="ds-wrap home-sec">
      <div className="mb-6 flex flex-col gap-4 md:mb-9 lg:flex-row lg:items-end lg:justify-between lg:gap-8">
        <div className="min-w-0 max-w-xl">
          <h2 className="home-h2 text-ds-ink">{t('home.tl.title')}</h2>
          <p className="home-lead mt-3 text-ds-mute">{t('home.tl.sub')}</p>
        </div>
        <CategoryPills variant="tonal" value={category} onChange={setCategory} label={t('Category')}
          className="-mx-5 px-5 lg:mx-0 lg:max-w-[44rem] lg:justify-end lg:px-0" />
      </div>

      <CardRail className={`lg:!grid-cols-4 transition-opacity ${loading && !firstLoad ? 'opacity-60' : ''}`}>
        {firstLoad && [0, 1, 2, 3].map(i => <SkeletonCard key={i} height={300} />)}
        {!firstLoad && error && <StateMessage text={t('home.tl.error')} />}
        {empty && <StateMessage text={t('home.tl.empty')} />}
        {!firstLoad && !error && items.map((f, i) => <TalentCard key={f.email} f={f} index={i} />)}
      </CardRail>

      <div className="mt-6 text-center md:mt-8">
        <Link to="/freelancers" className="ds-btn ds-btn-glass">
          {t('home.tl.view_all')} <Icon name="arrow_forward" size={16} flip />
        </Link>
      </div>
    </section>
  );
}

// ── Section: Open missions — the newest open projects, with a live count of how many
// are open in total. ──────────────────────────────────────────────────────────────
const MISSION_COUNT = 3;

function useOpenMissions() {
  const [state, setState] = useState({ items: [], loading: true, error: false });

  useEffect(() => {
    let cancelled = false;
    const url = `${API}/projects/browse/open?page=1&limit=${MISSION_COUNT * 2}&sort=newest&status=open`;
    const load = () => fetch(url).then(r => r.json());
    load()
      .then(d => (Array.isArray(d?.rows) ? d : new Promise(res => setTimeout(res, 2000)).then(load)))
      .then(d => {
        if (cancelled) return;
        const ok = Array.isArray(d?.rows);
        // The filter is repeated here: a backend that predates the status parameter
        // also returns projects that have already been taken.
        setState({ items: ok ? d.rows.filter(p => (p.status || 'open') === 'open').slice(0, MISSION_COUNT) : [], loading: false, error: !ok });
      })
      .catch(() => { if (!cancelled) setState({ items: [], loading: false, error: true }); });
    return () => { cancelled = true; };
  }, []);

  return state;
}

function MissionCard({ p, index, client }) {
  const { t } = useTranslation();
  const name = client?.company || firstWord(client?.name) || emailName(p.client_email) || '?';
  const place = [name, client?.region].filter(Boolean).join(' — ');
  // The client's own figure, whatever it is ("0 TND" included) — the same reading as every other project card.
  const budgetText = budgetLabel(p.budget);

  return (
    <Approach as="article" index={index} count={MISSION_COUNT} className={`ds-card ds-card-hover relative flex flex-col gap-3.5 p-5 ${RAIL_ITEM}`}>
      <div className="flex items-center justify-between gap-3">
        <span dir="auto" className="ds-tag min-w-0 max-w-[68%] font-mono"><span className="truncate">{place}</span></span>
        {p.period && <span dir="auto" className="flex-none text-sm text-ds-faint">{String(optionLabel(t, 'period', p.period)).replace(/^de\s+/i, '')}</span>}
      </div>

      <h3 dir="auto" className="m-0 line-clamp-2 text-[17px] font-medium leading-[1.3] tracking-[-0.01em] text-ds-ink">{p.title}</h3>
      {p.description && <p dir="auto" className="m-0 line-clamp-3 text-[16px] leading-[1.6] text-ds-mute">{p.description}</p>}

      <div className="mt-auto flex items-end justify-between gap-3 border-t border-ds-line pt-4">
        {budgetText ? (
          <div className="min-w-0">
            <span className="block text-[13px] font-medium text-ds-faint">{t('prp.budget')}</span>
            <bdi className="block truncate text-[18px] font-medium tabular-nums text-ds-accent">{budgetText}</bdi>
          </div>
        ) : <span className="min-w-0 text-[15px] font-medium text-ds-faint">{t('prp.budget_unset')}</span>}
        {/* The public project page carries the apply flow (it asks visitors to log in first). */}
        <Link to={`/project/${p.id}`} className="ds-btn ds-btn-accent ds-btn-sm after:absolute after:inset-0 after:content-['']">
          {t('home.tp.apply')}
        </Link>
      </div>
    </Approach>
  );
}

function MissionsSection({ users }) {
  const { t } = useTranslation();
  const { items, loading, error } = useOpenMissions();
  const { data: stats } = useLivePoll(loadProjectStats);
  const open = stats?.openProjects;
  const empty = !loading && !error && items.length === 0;
  const getClient = email => (users || []).find(u => u.email?.toLowerCase() === email?.toLowerCase());

  return (
    <section className="ds-wrap home-sec">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-1 md:mb-9">
        <h2 className="home-h2 text-ds-ink">{t('home.mi.title')}</h2>
        <Link to="/clients" className="inline-flex items-center gap-1.5 py-2 text-[16px] font-medium text-ds-ink underline decoration-1 underline-offset-[6px] hover:decoration-2">
          <span>{open > 0 ? t('home.mi.view_all', { count: open }) : t('home.tp.view_all')}</span>
          <Icon name="arrow_forward" size={16} flip />
        </Link>
      </div>
      <CardRail>
        {loading && [0, 1, 2].map(i => <SkeletonCard key={i} height={230} />)}
        {!loading && error && <StateMessage text={t('home.tp.error')} />}
        {empty && <StateMessage text={t('home.tp.empty')} />}
        {!loading && !error && items.map((p, i) => <MissionCard key={p.id} p={p} index={i} client={getClient(p.client_email)} />)}
      </CardRail>
    </section>
  );
}


// ── Data: top courses (most enrolled, then cheapest, then oldest) ────────────
function useTopCourses() {
  const [courses, setCourses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError]     = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(false);
    // Same retry-once-on-non-array-response fix as useTopProjects — a
    // transient 429/500 previously rendered as "no courses" permanently.
    const fetchCourses = () => fetch(`${API}/courses`).then(r => r.json());
    fetchCourses().then(rows => Array.isArray(rows) ? rows
      : new Promise(res => setTimeout(res, 2000)).then(fetchCourses)
    ).then(rows => {
      if (!cancelled) setCourses(Array.isArray(rows) ? rows : []);
    }).catch(() => { if (!cancelled) { setError(true); setCourses([]); } })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, []);

  const items = useMemo(() => {
    const priceOf = c => {
      const full = Number(c.full_price || 0);
      const pct  = Number(c.discount_pct || 0);
      return pct > 0 ? full * (1 - pct / 100) : full;
    };
    return [...courses].sort((a, b) => {
      const studentsDiff = Number(b.total_students || 0) - Number(a.total_students || 0);
      if (studentsDiff !== 0) return studentsDiff;
      const priceDiff = priceOf(a) - priceOf(b);
      if (priceDiff !== 0) return priceDiff;
      return new Date(a.created_at || 0) - new Date(b.created_at || 0);
    }).slice(0, 3);
  }, [courses]);

  return { items, loading, error };
}

// ── Section: Courses Preview ──────────────────────────────────────────────────
function CoursePreviewCard({ c, index }) {
  const { t } = useTranslation();
  const instructor = firstWord(c.instructor_name) || emailName(c.creator_email) || '';
  const rating   = Number(c.avg_rating || 0);
  const students = Number(c.total_students || 0);
  const full     = Number(c.full_price || 0);
  const pct      = Number(c.discount_pct || 0);
  const final    = pct > 0 ? full * (1 - pct / 100) : full;
  const isFree   = full === 0;
  const cover    = COURSE_GRADIENTS[c.category] || DEFAULT_COURSE_GRADIENT;

  return (
    <Approach as="article" index={index} count={3} className={`ds-card ds-card-hover relative flex flex-col overflow-hidden ${RAIL_ITEM}`}>
      <div className="relative flex h-32 items-center justify-center md:h-36" style={{ background: cover }}>
        {c.thumbnail_url && <img src={cldImg(c.thumbnail_url)} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover" />}
        {c.category && (
          <span className="absolute start-3 top-3 rounded-md bg-black/45 px-2.5 py-1 text-[13px] font-medium text-white backdrop-blur-sm">{t(c.category)}</span>
        )}
        {!c.thumbnail_url && <Icon name="school" size={32} className="text-white/90" />}
        {pct > 0 && !isFree && (
          <span className="absolute end-3 top-3 rounded-md bg-red-500 px-2 py-1 text-[13px] font-medium text-white">-{pct}%</span>
        )}
      </div>
      <div className="flex flex-1 flex-col p-4 md:p-5">
        <h3 dir="auto" className="line-clamp-2 min-h-[2.6em] text-[17px] font-medium leading-[1.35] text-ds-ink">{c.title}</h3>
        {instructor && <p dir="auto" className="mt-1.5 truncate text-[15px] text-ds-mute">{instructor}</p>}
        <div className="mt-auto flex items-center justify-between gap-3 pt-4">
          <span className="inline-flex items-center gap-1.5 text-[15px] text-ds-mute">
            {rating > 0 ? (
              <><Icon name="star" size={15} fill className="text-ds-warn" /><strong className="font-medium tabular-nums text-ds-ink">{rating.toFixed(1)}</strong></>
            ) : (
              <span className="font-medium">{t('home.ff.new')}</span>
            )}
            {students > 0 && <span className="tabular-nums">· {nf.format(students)}</span>}
          </span>
          <span className="inline-flex items-baseline gap-1.5 whitespace-nowrap">
            {pct > 0 && !isFree && <span className="text-sm tabular-nums text-ds-faint line-through">{full.toFixed(0)}</span>}
            <bdi className="text-[17px] font-medium tabular-nums text-ds-ink">{isFree ? t('cc.free') : `${final.toFixed(0)} TND`}</bdi>
          </span>
        </div>
      </div>
      <Link to={`/courses/${c.id}`} aria-label={c.title} className="absolute inset-0" />
    </Approach>
  );
}

function CoursesPreviewSection({ items, loading, error }) {
  const { t } = useTranslation();
  const empty = !loading && !error && items.length === 0;
  return (
    <section className="ds-wrap home-sec">
      <SectionHeader title={t('home.cp.title')} sub={t('home.cp.sub')} to="/courses" cta={t('home.cp.view_all')} />
      <CardRail>
        {loading && [0, 1, 2].map(i => <SkeletonCard key={i} height={260} />)}
        {!loading && error && <StateMessage text={t('home.cp.error')} />}
        {empty && <StateMessage text={t('home.cp.empty')} />}
        {!loading && !error && items.map((c, i) => <CoursePreviewCard key={c.id} c={c} index={i} />)}
      </CardRail>
    </section>
  );
}

// ── Section: Dual trust columns (Businesses / Freelancers). Each bullet is
// "Lead: sentence" — the lead is set in bold, as in the supplied design. Every line
// states something the platform does (ID checks, payment-proof review, in-app
// messaging, the 6% commission, withdrawal times). ──────────────────────────────
function splitLead(text) {
  const m = String(text).match(/^([^:：]{2,48}?)\s*[:：]\s*([\s\S]+)$/);
  return m ? { lead: m[1], rest: m[2] } : { lead: null, rest: String(text) };
}

function DualTrustSection() {
  const { t, i18n } = useTranslation();
  const [meetRef] = useScrollScene({ mode: 'enter' }); // the two sides come together (scrollScenes.css: MEET)
  const colon = i18n.language === 'fr' ? '\u00a0: ' : ': ';
  const columns = [
    {
      icon: 'apartment', title: t('home.dual.biz.title'), sub: t('home.dual.biz.sub'),
      bullets: [t('home.dual.biz.b1'), t('home.dual.biz.b2'), t('home.dual.biz.b3')],
    },
    {
      icon: 'verified_user', title: t('home.dual.fl.title'), sub: t('home.dual.fl.sub'),
      bullets: [t('home.dual.fl.b1'), t('home.dual.fl.b2'), t('home.dual.fl.b3')],
    },
  ];
  return (
    <section className="ds-wrap home-sec">
      <SectionHeader title={t('home.dual.title')} />
      <div ref={meetRef} className="fm-meet grid gap-10 md:grid-cols-2 md:gap-0">
        {columns.map(col => (
          <div key={col.title} className="home-col md:pe-8">
            <span className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl border border-ds-line bg-ds-high text-ds-accent">
              <Icon name={col.icon} size={24} />
            </span>
            <h3 className="home-h3 text-ds-ink">{col.title}</h3>
            <p className="mb-6 mt-2 text-[18px] leading-[1.55] text-ds-mute">{col.sub}</p>
            <ul className="m-0 flex list-none flex-col gap-3 p-0">
              {col.bullets.map(b => {
                const { lead, rest } = splitLead(b);
                return (
                  <li key={b} className="flex items-start gap-2.5 text-[16px] leading-[1.55] text-ds-mute">
                    <Icon name="check_circle" size={18} fill className="mt-px flex-none text-ds-accent" />
                    <span>{lead && <strong className="font-medium text-ds-ink">{lead}{colon}</strong>}{rest}</span>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}

// ── Section: FAQ ──────────────────────────────────────────────────────────────
// Seven questions, each answered from what the platform really does (see the help
// centre and the terms). The same keys feed the structured data in <Home/>.
const FAQ_COUNT = 7;

function FAQSection() {
  const [openIdx, setOpenIdx] = useState(null);
  const { t } = useTranslation();
  const faqItems = Array.from({ length: FAQ_COUNT }, (_, i) => ({ question: t(`home.faq.q${i + 1}`), answer: t(`home.faq.a${i + 1}`) }));

  return (
    <section className="ds-wrap home-sec max-w-[60rem]">
      <SectionHeader title={t('home.faq.title')} />
      <div className="flex flex-col">
        {faqItems.map((q, i) => {
          const isOpen = openIdx === i;
          return (
            <Approach key={q.question} index={i}
              className="home-row">
              <h3 className="m-0">
                <button type="button" onClick={() => setOpenIdx(isOpen ? null : i)}
                  aria-expanded={isOpen} aria-controls={`faq-answer-${i}`} id={`faq-q-${i}`}
                  className="flex w-full items-center justify-between gap-6 py-6 text-start">
                  <span className="text-[19px] font-medium leading-snug text-ds-ink md:text-[21px]">{q.question}</span>
                  <span className="flex h-7 w-7 flex-none items-center justify-center text-ds-accent">
                    <Icon name="expand_more" size={18} className={`transition-transform duration-[460ms] ease-[cubic-bezier(.2,.8,.2,1)] ${isOpen ? 'rotate-180' : ''}`} />
                  </span>
                </button>
              </h3>
              {/* grid-rows 0fr→1fr animates height without measuring it */}
              <div id={`faq-answer-${i}`} role="region" aria-labelledby={`faq-q-${i}`}
                className={`grid transition-[grid-template-rows] duration-[460ms] ease-[cubic-bezier(.2,.8,.2,1)] ${isOpen ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'}`}>
                <div className="overflow-hidden">
                  <p className="m-0 max-w-[46rem] pb-7 text-[17px] leading-[1.6] text-ds-mute">{q.answer}</p>
                </div>
              </div>
            </Approach>
          );
        })}
      </div>
    </section>
  );
}

// ── Section: Final CTA ────────────────────────────────────────────────────────
function CTASection() {
  const { t } = useTranslation();
  return (
    <section className="mt-20 md:mt-36">
      <Approach y={24} className="relative overflow-hidden"
        style={{ background: '#4338ca' }}>
        <div className="ds-wrap relative grid items-center gap-8 py-16 text-start md:py-28 lg:grid-cols-[1fr_auto] lg:gap-14 lg:text-start">
          <div>
            <h2 className="home-h2 text-white">{t('home.final.title')}</h2>
            <p className="home-lead mt-4 max-w-lg text-white/85">{t('home.final.sub')}</p>
          </div>
          <div className="flex flex-col gap-3 sm:flex-row">
            <Approach as={Link} to="/projects?post=1" index={0} count={2} className="ds-btn ds-btn-white ds-btn-lg">{t('home.final.post')}</Approach>
            <Approach as={Link} to="/freelancers" index={1} count={2} className="ds-btn ds-btn-outline-white ds-btn-lg">{t('home.final.explore')}</Approach>
          </div>
        </div>
      </Approach>
    </section>
  );
}

// ── Main Home page ────────────────────────────────────────────────────────────
export default function Home({ onLogin }) {
  const { user, users } = useAuth();
  const { i18n } = useTranslation();
  const courses = useTopCourses();

  // The structured data always speaks French (the site's search language) but is
  // built from the same keys as the visible FAQ, so the two can never drift apart.
  const tFr = i18n.getFixedT('fr');
  const faqs = Array.from({ length: FAQ_COUNT }, (_, i) => ({ question: tFr(`home.faq.q${i + 1}`), answer: tFr(`home.faq.a${i + 1}`) }));

  if (user?.isAdmin) {
    return <Navigate to="/admin/dashboard" replace />;
  }

  return (
    // pt-[66px] clears the fixed header. The brand strip above it (TopBar) lives in App.js.
    <div className="ds home-air fm-page relative isolate min-h-screen overflow-x-clip pt-[66px] text-ds-ink [clip-path:inset(0_0_1px_0)]">
      <SEOHead
        url="/"
        description="FamaMennou — La plateforme tunisienne de freelance. Trouvez des freelancers, publiez vos projets et suivez des formations en ligne."
        keywords="freelance tunisie, trouver freelancer, cours en ligne tunisie, projets freelance, développeur tunisie, designer tunisie, formation en ligne"
      />
      <OrganizationJsonLd />
      <WebSiteJsonLd />
      <LocalBusinessJsonLd />
      <FAQJsonLd faqs={faqs} />
      {/* "Allô ?" — the picture behind the page, told by the scroll (components/home/HomeBackground.js) */}
      <HomeBackground />
      {/* The promise leads the page; the add-project form comes right after it. */}
      <HeroSection />
      <HomeAddProject onLogin={onLogin} />
      <HomeCallBand />
      <DemoVideoSection />
      <TalentScene />
      <TrustStripSection />
      {/* From here a section that moves with the scroll is always followed by one that rests. */}
      <RoleStack />
      <TalentsSection />
      <SidewaysSteps />
      <MissionsSection users={users} />
      <PaymentStamp />
      <CoursesPreviewSection {...courses} />
      <DualTrustSection />
      <FAQSection />
      <CTASection />
    </div>
  );
}
