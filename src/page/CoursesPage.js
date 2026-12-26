import { useState, useEffect, useCallback, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useSearchParams } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { useTranslation, Trans } from 'react-i18next';
import { useAuth } from '../context/AuthContext';
import CreateCourseModal from '../components/CreateCourseModal';
import CourseTile from '../components/CourseTile';
import MarketHero from '../components/ds/MarketHero';
import StatCard from '../components/ds/StatCard';
import SortSelect from '../components/ds/SortSelect';
import CategoryPills from '../components/ds/CategoryPills';
import TrustBand from '../components/ds/TrustBand';
import { CATEGORIES } from '../components/ds/categories';
import Icon from '../components/ds/Icon';
import ModalShell, { FieldLabel } from '../components/ds/ModalShell';
import useLivePoll from '../hooks/useLivePoll';
import { loadCourseStats } from '../utils/liveStats';
import SEOHead from '../components/Seohead';
import useBodyScrollLock from '../hooks/useBodyScrollLock';

const API = process.env.REACT_APP_API_URL || 'https://api.famamennou.tn/api';

// Direction: a course catalogue you scan with your eyes. Search first, then plain white cards, four in a row: picture,
// teacher, title, one line of facts, price (CourseTile). On a phone each course is a compact row. "Show more" adds the
// next courses under the ones already there. The owner tools (edit once, delete) stay in the card's menu.

/* ══════════════════════════════════════════════════════════════════
   Course Card
   ══════════════════════════════════════════════════════════════════ */
function CourseCard({ course, onDeleted }) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const [menuOpen, setMenuOpen]     = useState(false);
  const [confirmDel, setConfirmDel] = useState(false);
  const [deleting, setDeleting]     = useState(false);
  const [editOpen, setEditOpen]     = useState(false);
  const [editForm, setEditForm]     = useState({ title: course.title||'', description: course.description||'', category: course.category||'', full_price: course.full_price||'', discount_pct: course.discount_pct||'' });
  const [editSaving, setEditSaving] = useState(false);
  const [editError, setEditError]   = useState('');
  useBodyScrollLock(confirmDel || editOpen);
  const EDIT_KEY = `fm_edited_course_${course.id}`;
  const alreadyEdited = !!localStorage.getItem(EDIT_KEY);
  const isOwner = user && course.creator_email && user.email === course.creator_email;

  async function handleEdit() {
    if (!editForm.title.trim()) { setEditError(t('Title is required')); return; }
    setEditSaving(true); setEditError('');
    try {
      const r = await fetch(`${API}/courses/${course.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: editForm.title.trim(), description: editForm.description.trim(), category: editForm.category, full_price: Number(editForm.full_price)||0, discount_pct: Number(editForm.discount_pct)||0 }),
      });
      if (!r.ok) throw new Error();
      localStorage.setItem(EDIT_KEY, '1');
      setEditOpen(false);
      window.location.reload();
    } catch { setEditError(t('Failed to save. Try again.')); }
    setEditSaving(false);
  }

  async function handleDelete() {
    setDeleting(true);
    await fetch(`${API}/courses/${course.id}`, { method: 'DELETE' });
    setDeleting(false);
    setConfirmDel(false);
    onDeleted?.(course.id);
  }

  return (
    <article className="ds-card ds-card-hover relative p-2.5 sm:p-2">
      <CourseTile course={course} row />

        {isOwner && (
          <div className="absolute end-3 top-3 z-[3]">
            <button type="button" onClick={() => setMenuOpen(v => !v)} aria-haspopup="menu" aria-expanded={menuOpen}
              aria-label={t('Edit course')} className="ds-iconbtn ds-iconbtn-boxed !h-9 !w-9 !bg-ds-card">
              <Icon name="more_vert" size={18} />
            </button>
            {menuOpen && (
              <div role="menu" className="ds-pop absolute end-0 top-9 z-50 min-w-[11rem] overflow-hidden">
                <button type="button" role="menuitem" disabled={alreadyEdited}
                  onClick={() => { if (!alreadyEdited) { setMenuOpen(false); setEditOpen(true); } }}
                  className={`ds-menuitem !py-2.5 !text-[15px] font-medium ${alreadyEdited ? 'cursor-not-allowed opacity-60' : '!text-ds-accent'}`}>
                  <Icon name="edit" size={16} />
                  <span className="flex-1">{alreadyEdited ? t('Already edited') : t('Edit course')}</span>
                  {alreadyEdited && <span className="rounded bg-ds-high px-1.5 py-px text-[12px] font-medium text-ds-mute">1×</span>}
                </button>
                {!alreadyEdited && <p className="m-0 px-3.5 pb-2 text-[12px] leading-[1.4] text-ds-faint">{t('One-time edit only')}</p>}
                <div className="mx-2.5 h-px bg-ds-line" />
                <button type="button" role="menuitem" onClick={() => { setMenuOpen(false); setConfirmDel(true); }}
                  className="ds-menuitem !py-2.5 !text-[15px] font-medium !text-ds-bad">
                  <Icon name="delete" size={16} />{t('Delete course')}
                </button>
              </div>
            )}
          </div>
        )}

      {/* ── Delete confirmation ── */}
      {confirmDel && createPortal(
        <ModalShell onClose={() => setConfirmDel(false)} maxWidth={380} labelledBy={`del-${course.id}`}>
          <h3 id={`del-${course.id}`} className="m-0 mb-2 pe-8 text-[18px] font-medium text-ds-ink">{t('Delete this course?')}</h3>
          <p className="mb-6 mt-0 text-[15px] text-ds-mute">{t('This action cannot be undone.')}</p>
          <div className="flex gap-2.5">
            <button type="button" onClick={() => setConfirmDel(false)} className="ds-btn ds-btn-glass flex-1">{t('Cancel')}</button>
            <button type="button" onClick={handleDelete} disabled={deleting} className="ds-btn flex-1 bg-red-500 text-white hover:bg-red-600"
              style={{ boxShadow: '0 8px 20px -8px rgba(239,68,68,.6)' }}>
              {deleting ? t('Deleting…') : t('Delete')}
            </button>
          </div>
        </ModalShell>,
        document.body
      )}

      {/* ── Edit modal ── */}
      {editOpen && createPortal(
        <ModalShell onClose={() => setEditOpen(false)} labelledBy={`edit-${course.id}`}>
          <div className="mb-4 flex items-start justify-between gap-3">
            <h3 id={`edit-${course.id}`} className="m-0 text-[19px] font-medium text-ds-ink">{t('Edit course')}</h3>
            <button type="button" onClick={() => setEditOpen(false)} aria-label={t('Cancel')} className="ds-iconbtn ds-iconbtn-boxed"><Icon name="close" size={20} /></button>
          </div>

          <p className="mb-5 flex items-start gap-2 rounded-xl border border-ds-warn/30 bg-ds-warn/10 px-3 py-2.5 text-xs font-medium leading-[1.4] text-ds-warn">
            <Icon name="warning" size={17} className="flex-none" />
            <span>{t('You can only edit this course once. This action cannot be repeated.')}</span>
          </p>

          <div className="flex flex-col gap-3.5">
            <div>
              <FieldLabel required>{t('Title')}</FieldLabel>
              <input value={editForm.title} onChange={e => setEditForm(p => ({ ...p, title: e.target.value }))} maxLength={120} className="ds-input text-[16px]" />
            </div>
            <div>
              <FieldLabel>{t('Description')}</FieldLabel>
              <textarea value={editForm.description} onChange={e => setEditForm(p => ({ ...p, description: e.target.value }))} rows={3} maxLength={800}
                className="ds-input min-h-[80px] resize-y text-[16px]" />
            </div>
            <div>
              <FieldLabel>{t('Category')}</FieldLabel>
              <div className="relative">
                <select value={editForm.category} onChange={e => setEditForm(p => ({ ...p, category: e.target.value }))} className="ds-input pe-10 text-[16px]">
                  {CATEGORIES.filter(c => c !== 'All').map(c => <option key={c} value={c}>{t(c)}</option>)}
                </select>
                <Icon name="expand_more" size={20} className="pointer-events-none absolute end-3 top-1/2 -translate-y-1/2 text-ds-faint" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <FieldLabel>{t('Price')} (TND)</FieldLabel>
                <input type="number" min="0" step="0.01" value={editForm.full_price} onChange={e => setEditForm(p => ({ ...p, full_price: e.target.value }))} className="ds-input text-[16px]" />
              </div>
              <div>
                <FieldLabel>{t('Discount')} (%)</FieldLabel>
                <input type="number" min="0" max="100" step="1" value={editForm.discount_pct} onChange={e => setEditForm(p => ({ ...p, discount_pct: e.target.value }))} className="ds-input text-[16px]" />
              </div>
            </div>
          </div>

          {editError && <p role="alert" className="mb-0 mt-3 text-[14px] font-medium text-ds-bad">{editError}</p>}

          <div className="mt-5 flex gap-2.5">
            <button type="button" onClick={() => setEditOpen(false)} className="ds-btn ds-btn-glass flex-1">{t('Cancel')}</button>
            <button type="button" onClick={handleEdit} disabled={editSaving} className="ds-btn ds-btn-primary flex-[2]">
              {editSaving ? t('Saving…') : t('Save changes')}
            </button>
          </div>
        </ModalShell>,
        document.body
      )}
    </article>
  );
}

const GRID = 'grid gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3 xl:grid-cols-4 xl:gap-5';

/* ── Skeleton card ── */
function SkeletonCard() {
  return (
    <div className="ds-card flex gap-3 p-2.5 sm:flex-col sm:p-2" aria-hidden="true">
      <div className="ds-skeleton h-24 w-24 flex-none rounded-[10px] sm:aspect-video sm:h-auto sm:w-full" />
      <div className="flex flex-1 flex-col gap-3 sm:px-2 sm:pb-3">
        <div className="ds-skeleton h-4 w-1/2 rounded-md" />
        <div className="ds-skeleton h-5 w-11/12 rounded-md" />
        <div className="ds-skeleton h-3 w-2/3 rounded-md" />
      </div>
    </div>
  );
}

/* ══════════════════════════════════════════════════════════════════
   PAGE
   ══════════════════════════════════════════════════════════════════ */
export default function CoursesPage() {
  const { t, i18n } = useTranslation();
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  const [courses,         setCourses]         = useState([]);
  const [total,           setTotal]           = useState(null);
  const [totalPages,      setTotalPages]      = useState(1);
  const [page,            setPage]            = useState(1);
  const [loading,         setLoading]         = useState(true);
  const [search,          setSearch]          = useState(searchParams.get('q') || '');
  const [debSearch,       setDebSearch]       = useState(searchParams.get('q') || '');
  const [category,        setCategory]        = useState('All');
  const [sort,            setSort]            = useState('rating');
  const [priceFilter,     setPriceFilter]     = useState('all');
  const [showCreateModal, setShowCreateModal] = useState(false);
  const PAGE_SIZE = 12;
  const lastRequest = useRef(0); // only the newest request may change the list

  // Catalog-wide figures (courses, categories, instructors, enrollments) come from the
  // public stats endpoint — not from the filtered list, so they no longer change when a
  // category is picked — and refresh while the page stays open.
  const { data: stats, loading: statsLoading } = useLivePoll(loadCourseStats);

  useEffect(() => {
    const tmr = setTimeout(() => setDebSearch(search), 320);
    return () => clearTimeout(tmr);
  }, [search]);

  // Any filter change invalidates the current page — start back at page 1.
  useEffect(() => { setPage(1); }, [debSearch, category, sort, priceFilter]);

  const fetchCourses = useCallback(async () => {
    const mine = ++lastRequest.current;
    setLoading(true);
    try {
      const p = new URLSearchParams({ sort, page: String(page), limit: String(PAGE_SIZE) });
      if (debSearch)            p.set('search', debSearch.trim());
      if (category !== 'All')   p.set('category', category);
      if (priceFilter==='free') p.set('max_price','0');
      if (priceFilter==='paid') p.set('min_price','0.01');
      const url = `${API}/courses?${p}`;
      let d = await fetch(url).then(r => r.json());
      // A transient 429/500 (e.g. right as Neon wakes from an idle suspend)
      // returns a non-array error body — retry once instead of silently
      // showing "no courses" for a request that never actually succeeded.
      if (!d || !Array.isArray(d.rows)) {
        await new Promise(res => setTimeout(res, 2000));
        d = await fetch(url).then(r => r.json());
      }
      if (mine !== lastRequest.current) return;
      if (d && Array.isArray(d.rows)) {
        // page 1 starts the list again; the next pages are added under it, never twice the same course
        setCourses(prev => (page === 1 ? d.rows : [...prev, ...d.rows.filter(r => !prev.some(x => x.id === r.id))]));
        setTotal(d.total || 0);
        setTotalPages(d.totalPages || 1);
      }
    } catch { /* leave existing courses in place rather than wiping to empty */ }
    finally  { if (mine === lastRequest.current) setLoading(false); }
  }, [debSearch, category, sort, priceFilter, page]);

  useEffect(() => { fetchCourses(); }, [fetchCourses]);

  useBodyScrollLock(showCreateModal);

  const isFreelancer = user?.role === 'freelancer';

  // The header's "Proposer un cours" button arrives here as ?create=1: open the form
  // (freelancers only) and tidy the address bar.
  useEffect(() => {
    if (searchParams.get('create') !== '1') return;
    if (isFreelancer) setShowCreateModal(true);
    const next = new URLSearchParams(searchParams);
    next.delete('create');
    setSearchParams(next, { replace: true });
  }, [searchParams, setSearchParams, isFreelancer]);

  const colon = i18n.language === 'fr' ? ' : ' : ': ';
  // The supplied screen words the options "Trier par : Mieux notés … Prix : Croissant".
  const by = label => `${t('ds.sort_by')}${colon}${label}`;
  const sortOptions = [
    { value: 'rating',     label: by(t('Top rated')) },
    { value: 'newest',     label: by(t('Newest')) },
    { value: 'price_asc',  label: t('csp.sort_price_asc') },
    { value: 'price_desc', label: t('csp.sort_price_desc') },
    { value: 'popular',    label: by(t('Most popular')) },
    { value: 'free_first', label: by(t('Free first')) },
  ];
  const sortLabel = t('ds.sort_by');
  const categoryOptions = [
    { value: 'All', label: t('csp.all_categories') },
    ...CATEGORIES.filter(c => c !== 'All').map(c => ({ value: c, label: t(c) })),
  ];
  const priceTabs = [['all', t('All')], ['free', t('cc.free')], ['paid', t('csp.paid')]];
  // Price filter as a segmented control: full width (three equal segments) on a
  // phone, a compact pill inside the sticky bar from tablet up.
  const priceSegment = (className = '') => (
    <div role="group" aria-label={t('Price')} className={`flex flex-none rounded-full border border-ds-line bg-ds-high p-0.5 ${className}`}>
      {priceTabs.map(([v, l]) => (
        <button key={v} type="button" onClick={() => setPriceFilter(v)} aria-pressed={priceFilter === v}
          className={`flex-1 rounded-full px-3.5 py-2 text-[14px] font-medium transition-colors md:py-1.5 ${priceFilter === v ? 'bg-ds-fill text-white shadow-ds-btn' : 'text-ds-mute hover:text-ds-ink'}`}>
          {l}
        </button>
      ))}
    </div>
  );
  // "Affichage de 1 à 10 sur 28 cours" — the caption the supplied screen puts at the
  // end of the section header.
  const from = total ? 1 : 0;
  const to   = Math.min(courses.length, total || 0);
  const left = Math.max(0, (total || 0) - courses.length);
  const starting = loading && page === 1;
  const caption = total > 0 && (
    <p className="m-0 text-[15px] text-ds-mute">
      <Trans i18nKey="ds.showing" values={{ from, to, total }} components={{ b: <strong className="font-medium text-ds-ink" /> }} /> {t('csp.courses_lower')}
    </p>
  );

  return (
    <div className="ds relative min-h-screen bg-ds-canvas pt-[66px] text-ds-ink">
      <SEOHead
        title="Cours en ligne en Tunisie"
        url="/courses"
        description="Apprenez de nouvelles compétences avec les meilleurs formateurs tunisiens. Cours de développement, design, marketing et plus sur FamaMennou."
        keywords="cours en ligne tunisie, formation freelance, apprendre développement, cours design, cours marketing tunisie, e-learning tunisie"
      />

      <MarketHero
        title={<>{t('csp.hero_title_1')}<br className="hidden md:block" />{' '}<span className="text-ds-accent">{t('csp.hero_title_2')}</span></>}
        subtitle={t('csp.hero_subtitle')}
        search={search} onSearch={setSearch} onSubmit={() => setDebSearch(search)}
        placeholder={t('csp.search_ph')}
        select={{ value: category, onChange: setCategory, options: categoryOptions, label: t('Category') }}
        submitLabel={t('csp.search_btn')}
        stats={[
          <StatCard key="c" value={stats?.courses}     label={t('csp.stat_courses')}     loading={statsLoading} accent compact />,
          <StatCard key="k" value={stats?.categories}  label={t('csp.stat_categories')}  loading={statsLoading} compact />,
          <StatCard key="i" value={stats?.instructors} label={t('csp.stat_instructors')} loading={statsLoading} compact />,
          <StatCard key="e" value={stats?.enrollments} label={t('csp.stat_enrollments')} loading={statsLoading} compact />,
        ]}
      >
        {/* Offer a course — freelancers only */}
        {isFreelancer && (
          <div className="mt-5">
            <button type="button" onClick={() => setShowCreateModal(true)} className="ds-btn ds-btn-primary ds-btn-lg">
              <Icon name="add" size={20} />{t('nav.cta_course')}
            </button>
          </div>
        )}
      </MarketHero>

      {/* ── Filters: chips · price · sort. On a phone the chips scroll sideways and the bar stays
          pinned under the header; from tablet up the chips wrap onto a second line instead of hiding
          behind a scroll bar, and the bar scrolls with the page. ── */}
      <div className="sticky top-[calc(66px+var(--fm-announcement-h,0px))] z-20 border-b border-ds-line bg-ds-canvas/90 backdrop-blur-lg md:static">
        <div className="ds-wrap flex items-center gap-4 py-2.5 md:py-3.5">
          <CategoryPills value={category} onChange={setCategory} label={t('Category')} allCount={stats?.courses}
            className="-mx-5 min-w-0 flex-1 px-5 md:mx-0 md:flex-wrap md:px-0" />
          <div className="hidden flex-none items-center gap-3 border-s border-ds-line ps-4 md:flex">
            {priceSegment()}
            <SortSelect value={sort} onChange={setSort} options={sortOptions} label={sortLabel} className="w-[15.5rem]" />
          </div>
        </div>
      </div>

      {/* ── Section header + course grid ── */}
      <div className="ds-wrap pt-4 md:pt-8">
        {/* Phone: price filter and sort on their own full-width rows */}
        <div className="mb-4 flex flex-col gap-3 md:hidden">
          {priceSegment('w-full')}
          <SortSelect value={sort} onChange={setSort} options={sortOptions} label={sortLabel} className="w-full" />
        </div>

        <div className="mb-4 flex flex-wrap items-end justify-between gap-x-4 gap-y-1 md:mb-5 md:items-center">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="h-[18px] w-[3px] flex-none rounded-full bg-ds-accent" aria-hidden="true" />
            <h2 className="m-0 text-[20px] font-medium text-ds-ink-2">
              {category === 'All' ? t('csp.all_courses') : t(category)}
            </h2>
          </div>
          {caption}
        </div>

        <AnimatePresence mode="wait">
          <motion.div key={String(starting)}
            initial={{ opacity:0, y:10 }} animate={{ opacity:1, y:0 }} exit={{ opacity:0, y:-10 }}
            transition={{ duration:0.25, ease:'easeOut' }}>
            {starting ? (
              <div className={GRID}>
                {[...Array(8)].map((_, i) => <SkeletonCard key={i} />)}
              </div>
            ) : courses.length === 0 ? (
              <div className="ds-card px-5 py-16 text-center">
                <span className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-[20px] border border-ds-accent-line bg-ds-accent-soft text-ds-accent">
                  <Icon name="menu_book" size={30} />
                </span>
                <p className="m-0 text-lg font-medium text-ds-ink">{t('csp.no_courses_found')}</p>
                <p className="mb-5 mt-2 text-[15px] leading-[1.6] text-ds-mute">
                  {search ? t('csp.no_results_for', { query: search }) : (category === 'All' && priceFilter === 'all') ? t('csp.catalog_empty') : t('csp.adjust_filters')}
                </p>
                {(search || category !== 'All' || priceFilter !== 'all') && (
                  <button type="button" className="ds-btn ds-btn-glass ds-btn-sm"
                    onClick={() => { setSearch(''); setCategory('All'); setPriceFilter('all'); }}>
                    {t('csp.clear_filters')}
                  </button>
                )}
              </div>
            ) : (
              <div className={GRID}>
                {courses.map(c => (
                  <CourseCard key={c.id} course={c} onDeleted={id => setCourses(prev => prev.filter(x => x.id !== id))} />
                ))}
              </div>
            )}
          </motion.div>
        </AnimatePresence>

        {!starting && page < totalPages && left > 0 && (
          <button type="button" onClick={() => setPage(p => p + 1)} disabled={loading} className="ds-btn ds-btn-glass mt-5 w-full !rounded-lg sm:w-auto">
            {t('csp.show_more', { n: Math.min(PAGE_SIZE, left) })}
          </button>
        )}
      </div>

      <TrustBand
        eyebrow={t('csp.why_eyebrow')}
        heading={t('csp.why_heading')}
        items={[
          { icon: 'school',           title: t('csp.why1.title'), text: t('csp.why1.text') },
          { icon: 'fact_check',       title: t('csp.why2.title'), text: t('csp.why2.text') },
        ]}
      />

      {/* ══ Create Course Modal ══ */}
      {showCreateModal && user && (
        <CreateCourseModal
          user={user}
          initialType="paid"
          onClose={() => setShowCreateModal(false)}
          onBack={null}
          onCreated={fetchCourses}
        />
      )}
    </div>
  );
}
