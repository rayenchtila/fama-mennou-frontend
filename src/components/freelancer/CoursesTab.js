import { useState, useEffect, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { uploadVideo, uploadImage, warmVideoUpload, uploadErrorKey } from '../../utils/upload';
import { cldImg } from '../../utils/cloudinary';
import useBodyScrollLock from '../../hooks/useBodyScrollLock';

const API = process.env.REACT_APP_API_URL || 'https://api.famamennou.tn/api';

// The freelancer's own courses: create one, manage lessons, discounts and live sessions. Moved out of the dashboard page
// unchanged in behaviour; its text now comes from the translation files (it was hard-coded French).
const COURSE_CATEGORIES = ['Design','Development','Marketing','Business','Music','Photography','Finance','Health','Other'];

export default function CoursesTab({ user }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [courses,      setCourses]      = useState([]);
  const [earnings,     setEarnings]     = useState(null);
  const [loading,      setLoading]      = useState(true);
  const [showCreate,   setShowCreate]   = useState(false);
  const [showLessons,  setShowLessons]  = useState(null);
  const [showSession,  setShowSession]  = useState(null);
  const [lessons,      setLessons]      = useState([]);

  const [form, setForm] = useState({ title:'', description:'', thumbnail_url:'', category:'', full_price:'', first_lesson_free: false, _videoFile: null, _photoFile: null });
  const [courseNameEdit,  setCourseNameEdit]  = useState('');
  const [savingCourseName, setSavingCourseName] = useState(false);
  const [lForm,           setLForm]           = useState({ title:'', description:'', video_url:'', duration_min:'', price:'0', is_free_preview: false });
  const [lVideoUploading, setLVideoUploading] = useState(false);
  const [lVideoProgress,  setLVideoProgress]  = useState(0);
  const [lVideoName,      setLVideoName]      = useState('');
  const lVideoRef = useRef();
  const [sForm, setSForm] = useState({ title:'', description:'', scheduled_at:'', price:'0', join_url:'' });
  const [createLoading, setCreateLoading] = useState(false);
  const [createError,   setCreateError]   = useState('');
  const [deleteConfirmId, setDeleteConfirmId] = useState(null);
  const [createdCourse, setCreatedCourse] = useState(null);
  const [discountCourseId, setDiscountCourseId] = useState(null);
  useBodyScrollLock(!!(showCreate || showLessons || showSession || deleteConfirmId));
  const [discountInput,    setDiscountInput]    = useState('');
  const [discountSaving,   setDiscountSaving]   = useState(false);

  const fetchCourses = useCallback(async () => {
    setLoading(true);
    try {
      const [cRes, eRes] = await Promise.all([
        fetch(`${API}/courses/instructor/${user.email}`),
        fetch(`${API}/course-purchases/instructor/${user.email}/earnings`),
      ]);
      const [c, e] = await Promise.all([cRes.json(), eRes.json()]);
      if (Array.isArray(c)) setCourses(c);
      if (e && !e.error)    setEarnings(e);
    } catch {}
    setLoading(false);
  }, [user.email]);

  useEffect(() => { fetchCourses(); }, [fetchCourses]);

  const fetchLessons = useCallback(async (courseId) => {
    try {
      const r = await fetch(`${API}/lessons/course/${courseId}`);
      const d = await r.json();
      if (Array.isArray(d)) setLessons(d);
    } catch {}
  }, []);

  useEffect(() => {
    if (showLessons) {
      fetchLessons(showLessons);
      const c = courses.find(c => c.id === showLessons);
      if (c) setCourseNameEdit(c.title || '');
    }
  // Runs when the lessons panel OPENS. `courses` is deliberately not a dependency: a reload of the list must not
  // overwrite the course name the freelancer is in the middle of editing.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showLessons, fetchLessons]);

  async function createCourse(e) {
    e.preventDefault();
    setCreateError('');

    // Validation
    if (!form.title.trim())                              { setCreateError(t('fd.err_title_required')); return; }
    if (!form.description.trim())                        { setCreateError(t('fd.err_desc_required')); return; }
    if (!form._videoFile)                                { setCreateError(t('fd.err_video_required')); return; }
    if (!form.category)                                  { setCreateError(t('fd.err_category_required')); return; }
    if (form.full_price === '' || Number(form.full_price) < 0) { setCreateError(t('fd.err_price_valid')); return; }

    setCreateLoading(true);

    let thumbnail_url = '';
    if (form._photoFile) {
      try {
        const r = await uploadImage(form._photoFile, 'famamennou/thumbnails');
        thumbnail_url = r.secure_url;
      } catch (err) {
        setCreateError(err.message || t('fl.err_thumb'));
        setCreateLoading(false);
        return;
      }
    }

    const payload = {
      title:            form.title.trim(),
      description:      form.description.trim(),
      thumbnail_url,
      category:         form.category,
      full_price:       Number(form.full_price),
      first_lesson_free: form.first_lesson_free,
      creator_email:    user.email,
    };

    try {
      const r = await fetch(`${API}/courses`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const text = await r.text();
      let d;
      try { d = JSON.parse(text); } catch { d = {}; }
      if (!r.ok) {
        setCreateError(t('fl.err_status', { status: r.status, msg: d.error || text.slice(0, 120) }));
      } else if (d.id) {
        setCreatedCourse(d);
        setForm({ title:'', description:'', thumbnail_url:'', category:'', full_price:'', first_lesson_free: false, _videoFile: null, _photoFile: null });
        setCreateError('');
        fetchCourses();
      } else {
        setCreateError(d.error || d.message || t('fd.err_unexpected'));
      }
    } catch (err) {
      setCreateError(t('fl.err_net_detail', { msg: err.message }));
    } finally {
      setCreateLoading(false);
    }
  }

  async function togglePublish(course) {
    await fetch(`${API}/courses/${course.id}/publish`, { method: 'PATCH' });
    fetchCourses();
  }

  async function deleteCourse(id) {
    await fetch(`${API}/courses/${id}`, { method: 'DELETE' });
    setDeleteConfirmId(null);
    fetchCourses();
  }

  async function saveCourseName() {
    if (!courseNameEdit.trim() || !showLessons) return;
    setSavingCourseName(true);
    try {
      await fetch(`${API}/courses/${showLessons}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: courseNameEdit.trim() }),
      });
      fetchCourses();
    } catch {}
    setSavingCourseName(false);
  }

  async function saveDiscount(courseId) {
    const pct = Math.max(0, Math.min(100, Math.round(Number(discountInput))));
    setDiscountSaving(true);
    try {
      await fetch(`${API}/courses/${courseId}/discount`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ discount_pct: pct, instructor_email: user.email }),
      });
      fetchCourses();
      setDiscountCourseId(null);
      setDiscountInput('');
    } catch {}
    setDiscountSaving(false);
  }

  async function addLesson(e) {
    e.preventDefault();
    if (lVideoUploading) return;
    if (!lForm.video_url) { alert(t('fd.err_upload_video_first')); return; }
    try {
      const r = await fetch(`${API}/lessons`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...lForm, course_id: showLessons, price: 0, duration_min: Number(lForm.duration_min) || 0 }),
      });
      const d = await r.json();
      if (d.id) {
        setLForm({ title:'', description:'', video_url:'', duration_min:'', price:'0', is_free_preview: false });
        setLVideoName(''); setLVideoProgress(0);
        fetchLessons(showLessons);
      }
    } catch {}
  }

  async function deleteLesson(id) {
    if (!window.confirm(t('fd.confirm_delete_lesson'))) return;
    await fetch(`${API}/lessons/${id}`, { method: 'DELETE' });
    fetchLessons(showLessons);
  }

  async function createSession(e) {
    e.preventDefault();
    try {
      const r = await fetch(`${API}/live-sessions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...sForm, course_id: showSession, instructor_email: user.email, price: Number(sForm.price) }),
      });
      const d = await r.json();
      if (d.id) { setSForm({ title:'', description:'', scheduled_at:'', price:'0', join_url:'' }); setShowSession(null); }
    } catch {}
  }

  const totalStudents = earnings?.total_students ?? courses.reduce((a, c) => a + (c.total_students || 0), 0);
  const totalEarnings = earnings?.instructor_total ?? 0;
  const avgRating     = courses.length ? (courses.reduce((a,c) => a + Number(c.avg_rating || 0), 0) / courses.length).toFixed(1) : '—';

  return (
    <div className="space-y-4">
      {/* Stats — 4 cols always, compact on mobile */}
      <div className="grid grid-cols-4 gap-2 sm:gap-4">
        {[
          { d: 'M2 3h6a4 4 0 014 4v14a3 3 0 00-3-3H2z M22 3h-6a4 4 0 00-4 4v14a3 3 0 013-3h7z', label:t('fd.courses'),     value: courses.length,                           bg:'bg-indigo-400' },
          { d: 'M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2 M9 11a4 4 0 100-8 4 4 0 000 8z M23 21v-2a4 4 0 00-3-3.87 M16 3.13a4 4 0 010 7.75', label:t('fd.students'), value: totalStudents,                              bg:'bg-sky-400' },
          { d: 'M12 1v22 M17 5H9.5a3.5 3.5 0 000 7h5a3.5 3.5 0 010 7H6',                                            label:t('fd.earnings'),     value:`${Number(totalEarnings).toFixed(0)} TND`, bg:'bg-emerald-400' },
          { d: 'M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z',   label:t('fd.avg_rating'), value: avgRating,                                  bg:'bg-amber-400' },
        ].map(s => (
          <div key={s.label} className={`relative overflow-hidden rounded-2xl ${s.bg} p-3 sm:p-4 text-white shadow-sm`}>
            <p className="text-lg sm:text-2xl font-medium leading-none truncate">{loading ? '…' : s.value}</p>
            <p className="text-[12px] sm:text-xs font-medium opacity-80 mt-1 truncate">{s.label}</p>
            <svg width="28" height="28" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" style={{ position: 'absolute', top: 8, right: 8, opacity: 0.2 }}>
              {s.d.split(' M').filter(Boolean).map((seg, i) => <path key={i} d={(i > 0 ? 'M' : '') + seg} />)}
            </svg>
          </div>
        ))}
      </div>

      {/* Course list */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100 dark:border-slate-800">
          <h2 style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 15, fontWeight: 500, color: 'var(--fm-text-2)' }}>
            <svg width="14" height="14" fill="none" viewBox="0 0 24 24" stroke="var(--fm-primary-light)" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round"><path d="M2 3h6a4 4 0 014 4v14a3 3 0 00-3-3H2z"/><path d="M22 3h-6a4 4 0 00-4 4v14a3 3 0 013-3h7z"/></svg>
            {t('fd.my_courses')}
          </h2>
          <button onClick={() => setShowCreate(true)}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 active:bg-indigo-800 text-white text-xs font-medium transition-colors">
            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}><path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4"/></svg>
            {t('fd.new')}
          </button>
        </div>

        {loading ? (
          <div className="p-4 space-y-3">{[1,2].map(i => <div key={i} className="h-20 bg-slate-100 dark:bg-slate-800 rounded-xl animate-pulse" />)}</div>
        ) : courses.length === 0 ? (
          <div className="text-center py-12 px-4">
            <div style={{ width: 48, height: 48, borderRadius: 14, background: 'var(--fm-primary-soft)', border: '1px solid var(--fm-primary-soft-strong)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 12px' }}>
              <svg width="20" height="20" fill="none" viewBox="0 0 24 24" stroke="var(--fm-primary-light)" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round"><path d="M2 3h6a4 4 0 014 4v14a3 3 0 00-3-3H2z"/><path d="M22 3h-6a4 4 0 00-4 4v14a3 3 0 013-3h7z"/></svg>
            </div>
            <p className="text-sm font-medium text-slate-900 dark:text-white mb-1">{t('fd.no_courses')}</p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">{t('fd.no_courses_sub')}</p>
            <button onClick={() => setShowCreate(true)} className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium transition-colors">
              {t('fd.create_course')}
            </button>
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {courses.map(course => (
              <div key={course.id} className="p-4 space-y-3">
                {/* Top row: thumbnail + info */}
                <div className="flex items-start gap-3">
                  <div style={{ width: 48, height: 48, borderRadius: 12, overflow: 'hidden', background: 'var(--fm-primary-soft)', flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    {course.thumbnail_url ? <img src={cldImg(course.thumbnail_url)} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : <svg width="20" height="20" fill="none" viewBox="0 0 24 24" stroke="var(--fm-primary-light)" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round"><path d="M2 3h6a4 4 0 014 4v14a3 3 0 00-3-3H2z"/><path d="M22 3h-6a4 4 0 00-4 4v14a3 3 0 013-3h7z"/></svg>}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-slate-900 dark:text-white leading-tight break-words">{course.title}</p>
                    <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                      {/* Status badge */}
                      {course.status === 'pending' && (
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 12, fontWeight: 500, padding: '3px 8px', borderRadius: 20, background: 'var(--fm-warning-bg)', color: 'var(--fm-warning)' }}>
                          <span style={{ width: 5, height: 5, borderRadius: '50%', background: 'var(--fm-warning)', display: 'inline-block' }} />{t('fd.course.pending')}
                        </span>
                      )}
                      {course.status === 'approved' && (
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 12, fontWeight: 500, padding: '3px 8px', borderRadius: 20, background: 'var(--fm-success-bg)', color: 'var(--fm-success)' }}>
                          <svg width="9" height="9" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"/></svg>{t('fd.course.approved')}
                        </span>
                      )}
                      {course.status === 'rejected' && (
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 12, fontWeight: 500, padding: '3px 8px', borderRadius: 20, background: 'var(--fm-danger-bg)', color: 'var(--fm-danger)' }}>
                          <svg width="9" height="9" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>{t('fd.course.rejected')}
                        </span>
                      )}
                      <span className="text-[12px] text-slate-500 dark:text-slate-400">{t('fd.students_count', { count: Number(course.total_students) || 0 })}</span>
                      <span className="text-[12px] text-slate-400">·</span>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3, fontSize: 12, color: 'var(--fm-warning)' }}>
                        <svg width="9" height="9" fill="var(--fm-warning)" viewBox="0 0 24 24"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/></svg>
                        {Number(course.avg_rating).toFixed(1)}
                      </span>
                    </div>
                    {course.status === 'rejected' && course.admin_note && (
                      <p style={{ fontSize: 12, color: 'var(--fm-danger)', marginTop: 4, lineHeight: 1.5, display: 'flex', alignItems: 'flex-start', gap: 4 }}>
                        <svg width="10" height="10" style={{ marginTop: 1, flexShrink: 0 }} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d="M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z"/></svg>
                        {course.admin_note}
                      </p>
                    )}
                    {course.status === 'pending' && (
                      <p className="text-[12px] text-amber-600 dark:text-amber-400 mt-1">{t('fd.awaiting_admin')}</p>
                    )}
                  </div>
                </div>
                {/* Discount badge */}
                {course.discount_pct > 0 && (
                  <div className="flex items-center gap-2">
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 13, fontWeight: 500, padding: '4px 10px', borderRadius: 20, background: 'var(--fm-danger-bg)', border: '1px solid rgba(248,113,113,0.25)', color: 'var(--fm-danger)' }}>
                      <svg width="11" height="11" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d="M20.59 13.41l-7.17 7.17a2 2 0 01-2.83 0L2 12V2h10l8.59 8.59a2 2 0 010 2.82z"/><line x1="7" y1="7" x2="7.01" y2="7"/></svg>
                      {t('fd.discount_active', { pct: course.discount_pct })}
                    </span>
                    <span className="text-[13px] text-slate-500">
                      {t('fd.final_price', { amount: (Number(course.full_price) * (1 - course.discount_pct / 100)).toFixed(2) })}
                    </span>
                  </div>
                )}

                {/* Inline discount form */}
                {discountCourseId === course.id && (
                  <div className="flex items-center gap-2 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                    <span className="text-xs font-medium text-slate-500 shrink-0">{t('fd.discount_pct')}</span>
                    <input
                      type="number" min="0" max="100" step="1"
                      value={discountInput}
                      onChange={e => setDiscountInput(e.target.value)}
                      placeholder={t('fd.discount_placeholder')}
                      className="w-20 text-sm font-medium text-center bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1.5 focus:outline-none focus:ring-2 focus:ring-rose-500 text-slate-900 dark:text-white"
                    />
                    <span className="text-xs text-slate-400">%</span>
                    {discountInput !== '' && Number(discountInput) > 0 && Number(course.full_price) > 0 && (
                      <span className="text-xs text-emerald-500 font-medium">
                        → {(Number(course.full_price) * (1 - Number(discountInput) / 100)).toFixed(2)} TND
                      </span>
                    )}
                    <button onClick={() => saveDiscount(course.id)} disabled={discountSaving}
                      className="ml-auto px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-medium transition-colors disabled:opacity-50">
                      {discountSaving ? '…' : t('fd.apply')}
                    </button>
                    <button onClick={() => { setDiscountCourseId(null); setDiscountInput(''); }}
                      className="text-xs text-slate-400 hover:text-slate-300 transition-colors">
                      {t('fd.cancel')}
                    </button>
                  </div>
                )}

                {/* Action buttons */}
                <div className="grid grid-cols-5 gap-1.5">
                  <button onClick={() => setShowLessons(course.id)}
                    className="py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-[12px] font-medium hover:bg-indigo-100 dark:hover:bg-indigo-900/40 active:scale-95 transition-all">
                    {t('fd.lessons')}
                  </button>
                  <button onClick={() => setShowSession(course.id)}
                    className="py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-[12px] font-medium hover:bg-violet-100 dark:hover:bg-violet-900/40 active:scale-95 transition-all">
                    {t('fd.live')}
                  </button>
                  <button onClick={() => navigate(`/courses/${course.id}`)}
                    className="py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-[12px] font-medium hover:bg-sky-100 dark:hover:bg-sky-900/40 active:scale-95 transition-all">
                    {t('fd.view')}
                  </button>
                  <button
                    onClick={() => {
                      setDiscountCourseId(discountCourseId === course.id ? null : course.id);
                      setDiscountInput(course.discount_pct > 0 ? String(course.discount_pct) : '');
                    }}
                    className={`py-2 rounded-xl text-[12px] font-medium active:scale-95 transition-all ${
                      course.discount_pct > 0
                        ? 'bg-rose-100 dark:bg-rose-900/30 text-rose-600 dark:text-rose-400 hover:bg-rose-200'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-rose-100 dark:hover:bg-rose-900/30 hover:text-rose-600 dark:hover:text-rose-400'
                    }`}>
                    {t('fd.discount')}
                  </button>
                  <button onClick={() => setDeleteConfirmId(course.id)}
                    className="py-2 rounded-xl bg-rose-100 dark:bg-rose-900/30 text-rose-600 dark:text-rose-400 text-[12px] font-medium hover:bg-rose-200 active:scale-95 transition-all">
                    {t('fd.delete_short')}
                  </button>
                </div>
                <button onClick={() => togglePublish(course)}
                  className={`w-full py-2 rounded-xl text-[12px] font-medium transition-all active:scale-95 ${
                    course.is_published
                      ? 'bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400 hover:bg-amber-200'
                      : 'bg-emerald-100 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-200'
                  }`}>
                  {course.is_published
                    ? <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}><svg width="11" height="11" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round"><rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/></svg>{t('fd.unpublish')}</span>
                    : <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}><svg width="11" height="11" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d="M5 3l14 9-14 9V3z"/></svg>{t('fd.publish')}</span>
                  }
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Delete Confirmation Modal */}
      {deleteConfirmId && (
        <div className="fixed inset-0 z-[300] flex items-end sm:items-center justify-center p-4 bg-black/50 fm-backdrop-blur-in">
          <div className="bg-white dark:bg-slate-900 rounded-3xl sm:rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl w-full sm:max-w-sm p-6 flex flex-col items-center text-center gap-4">
            <div className="w-full flex justify-end">
              <button onClick={() => setDeleteConfirmId(null)} aria-label={t('Close')} className="w-11 h-11 flex items-center justify-center rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors">
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}><path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12"/></svg>
              </button>
            </div>
            <div className="w-14 h-14 rounded-2xl bg-rose-100 dark:bg-rose-900/30 flex items-center justify-center">
              <svg className="w-7 h-7 text-rose-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/>
              </svg>
            </div>
            <div>
              <p className="text-base font-medium text-slate-900 dark:text-white">{t('fd.confirm_delete_course')}</p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{t('fd.delete_course_sub')}</p>
            </div>
            <div className="flex gap-3 w-full">
              <button onClick={() => setDeleteConfirmId(null)}
                className="flex-1 py-3 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 active:scale-95 transition-all">
                {t('fd.no_cancel')}
              </button>
              <button onClick={() => deleteCourse(deleteConfirmId)}
                className="flex-1 py-3 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-medium active:scale-95 transition-all">
                {t('fd.yes_delete')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Create Course Modal */}
      {showCreate && (
        <div className="fixed inset-0 z-[200] flex items-end sm:items-center justify-center sm:p-4 bg-black/50 fm-backdrop-blur-in">
          <div className="bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl w-full sm:max-w-lg max-h-[92vh] overflow-y-auto">

            {/* Header */}
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 dark:border-slate-800 sticky top-0 bg-white dark:bg-slate-900 z-10 rounded-t-3xl sm:rounded-t-2xl">
              <div className="flex items-center gap-2">
                <div style={{ width: 28, height: 28, borderRadius: 8, background: createdCourse ? 'var(--fm-success-bg)' : 'var(--fm-primary-soft-strong)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  {createdCourse
                    ? <svg width="13" height="13" fill="none" viewBox="0 0 24 24" stroke="var(--fm-success)" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
                    : <svg width="13" height="13" fill="none" viewBox="0 0 24 24" stroke="var(--fm-primary-light)" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round"><path d="M2 3h6a4 4 0 014 4v14a3 3 0 00-3-3H2z"/><path d="M22 3h-6a4 4 0 00-4 4v14a3 3 0 013-3h7z"/></svg>
                  }
                </div>
                <h3 className="text-base font-medium text-slate-900 dark:text-white">{createdCourse ? t('fd.course_created') : t('fd.create_a_course')}</h3>
              </div>
              <button onClick={() => { setShowCreate(false); setCreatedCourse(null); }} aria-label={t('Close')} className="w-11 h-11 flex items-center justify-center rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors">
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}><path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12"/></svg>
              </button>
            </div>

            {/* Success screen */}
            {createdCourse ? (
              <div className="p-5 flex flex-col items-center text-center gap-4">
                <div className="w-16 h-16 rounded-2xl bg-emerald-100 dark:bg-emerald-900/30 flex items-center justify-center">
                  <svg className="w-8 h-8 text-emerald-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/>
                  </svg>
                </div>
                <div>
                  <p className="text-base font-medium text-slate-900 dark:text-white">{t('fd.course_submitted')}</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{t('fd.awaiting_notified')}</p>
                </div>
                <div className="w-full bg-slate-50 dark:bg-slate-800 rounded-2xl p-4 text-left space-y-2 border border-slate-100 dark:border-slate-700">
                  <p className="text-sm font-medium text-slate-900 dark:text-white break-words">{createdCourse.title}</p>
                  {createdCourse.description && <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2">{createdCourse.description}</p>}
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <span className="text-[13px] font-medium px-2.5 py-1 rounded-full bg-indigo-100 dark:bg-indigo-900/40 text-indigo-600 dark:text-indigo-400">{createdCourse.category}</span>
                    <span className="text-[13px] font-medium px-2.5 py-1 rounded-full bg-emerald-100 dark:bg-emerald-900/40 text-emerald-600 dark:text-emerald-400">
                      {Number(createdCourse.full_price) === 0 ? t('fd.free') : `${Number(createdCourse.full_price).toFixed(2)} TND`}
                    </span>
                    <span className="flex items-center gap-1 text-[13px] font-medium px-2.5 py-1 rounded-full bg-amber-100 dark:bg-amber-900/40 text-amber-600 dark:text-amber-400"><svg width="10" height="10" fill="none" viewBox="0 0 24 24" stroke="#d97706" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>{t('fd.course.pending')}</span>
                  </div>
                </div>
                <div className="flex flex-col sm:flex-row gap-3 w-full pb-2">
                  <button onClick={() => setCreatedCourse(null)} className="flex-1 py-3 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors">
                    {t('fd.create_another')}
                  </button>
                  <button onClick={() => { setShowCreate(false); setCreatedCourse(null); }} className="flex-1 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium transition-colors">
                    {t('fd.see_my_courses')}
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={createCourse} className="p-5 space-y-4 pb-6">
                {/* Titre */}
                <div>
                  <label className="text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5 block">{t('fd.lbl.title')} <span className="text-rose-500">*</span></label>
                  <input
                    value={form.title}
                    onChange={e => { setForm(f => ({ ...f, title: e.target.value })); setCreateError(''); }}
                    placeholder={t('fd.title_course_placeholder')}
                    className={`w-full px-4 py-3 rounded-xl border bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-colors ${!form.title.trim() && createError ? 'border-rose-400' : 'border-slate-200 dark:border-slate-700'}`}
                  />
                </div>

                {/* Photo du cours */}
                <div>
                  <label className="text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5 block">{t('fd.course_photo')} <span className="text-slate-400 font-normal">{t('cd.optional')}</span></label>
                  <label className={`relative flex items-center justify-center w-full h-32 rounded-xl border-2 border-dashed cursor-pointer transition-all overflow-hidden group hover:border-indigo-400 dark:hover:border-indigo-500 ${form._photoFile ? 'border-emerald-400 dark:border-emerald-600' : 'border-slate-200 dark:border-slate-700'}`}>
                    {form._photoFile ? (
                      <>
                        <img src={URL.createObjectURL(form._photoFile)} alt="preview" className="absolute inset-0 w-full h-full object-cover rounded-xl" />
                        <div className="absolute inset-0 bg-black/40 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity rounded-xl">
                          <span className="text-white text-xs font-medium">{t('fd.change_photo')}</span>
                        </div>
                      </>
                    ) : (
                      <div className="flex flex-col items-center gap-2 text-slate-400 dark:text-slate-500">
                        <svg className="w-8 h-8" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                          <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 15.75l5.159-5.159a2.25 2.25 0 013.182 0l5.159 5.159m-1.5-1.5l1.409-1.409a2.25 2.25 0 013.182 0l2.909 2.909m-18 3.75h16.5a1.5 1.5 0 001.5-1.5V6a1.5 1.5 0 00-1.5-1.5H3.75A1.5 1.5 0 002.25 6v12a1.5 1.5 0 001.5 1.5zm10.5-11.25h.008v.008h-.008V8.25zm.375 0a.375.375 0 11-.75 0 .375.375 0 01.75 0z"/>
                        </svg>
                        <span className="text-xs font-medium">{t('fd.add_photo')}</span>
                        <span className="text-[12px]">{t('fd.photo_hint')}</span>
                      </div>
                    )}
                    <input type="file" accept="image/*" className="hidden"
                      onChange={e => {
                        const file = e.target.files?.[0];
                        if (file) { setForm(f => ({ ...f, _photoFile: file })); setCreateError(''); }
                      }}
                    />
                  </label>
                </div>

              {/* Description */}
                <div>
                  <label className="text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5 block">{t('fd.description')} <span className="text-rose-500">*</span></label>
                  <textarea
                    rows={3}
                    value={form.description}
                    onChange={e => { setForm(f => ({ ...f, description: e.target.value })); setCreateError(''); }}
                    placeholder={t('fd.description_placeholder')}
                    className={`w-full px-4 py-3 rounded-xl border bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 resize-none transition-colors ${!form.description.trim() && createError ? 'border-rose-400' : 'border-slate-200 dark:border-slate-700'}`}
                  />
                </div>

                {/* Upload vidéo */}
                <div>
                  <label className="text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5 block">{t('fd.upload_video')} <span className="text-rose-500">*</span></label>
                  <label className={`flex items-center gap-3 w-full px-4 py-3 rounded-xl border bg-white dark:bg-slate-800 cursor-pointer hover:border-indigo-400 dark:hover:border-indigo-500 transition-colors group ${!form._videoFile && createError ? 'border-rose-400' : 'border-slate-200 dark:border-slate-700'}`}>
                    <span className="flex items-center justify-center w-9 h-9 rounded-xl bg-indigo-50 dark:bg-indigo-900/30 group-hover:bg-indigo-100 dark:group-hover:bg-indigo-900/50 transition-colors shrink-0">
                      <svg className="w-4 h-4 text-indigo-600 dark:text-indigo-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M15 10l4.553-2.069A1 1 0 0121 8.87v6.26a1 1 0 01-1.447.894L15 14M3 8a2 2 0 012-2h8a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2V8z"/>
                      </svg>
                    </span>
                    <span className={`text-sm truncate flex-1 ${form._videoFile ? 'text-emerald-600 dark:text-emerald-400 font-medium' : 'text-slate-400 dark:text-slate-500'}`}>
                      {form._videoFile ? `✓ ${form._videoFile.name}` : t('fd.choose_video')}
                    </span>
                    <input type="file" accept="video/mp4,video/*" className="hidden"
                      onChange={e => {
                        const file = e.target.files?.[0];
                        if (file) { setForm(f => ({ ...f, thumbnail_url: URL.createObjectURL(file), _videoFile: file })); setCreateError(''); }
                      }}
                    />
                  </label>
                </div>

                {/* Catégorie + Prix — stack on mobile */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5 block">{t('fd.category')} <span className="text-rose-500">*</span></label>
                    <select
                      value={form.category}
                      onChange={e => { setForm(f => ({ ...f, category: e.target.value })); setCreateError(''); }}
                      className={`w-full px-4 py-3 rounded-xl border bg-white dark:bg-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-colors appearance-none ${!form.category && createError ? 'border-rose-400 text-slate-400 dark:text-slate-500' : 'border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white'}`}>
                      <option value="">{t('fd.choose_category')}</option>
                      {COURSE_CATEGORIES.map(c => <option key={c} value={c}>{t(c)}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5 block">{t('fd.price_tnd')} <span className="text-rose-500">*</span></label>
                    <input
                      type="number" min="0" step="0.01"
                      value={form.full_price}
                      onChange={e => { setForm(f => ({ ...f, full_price: e.target.value })); setCreateError(''); }}
                      placeholder="0.00"
                      className={`w-full px-4 py-3 rounded-xl border bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-colors ${form.full_price === '' && createError ? 'border-rose-400' : 'border-slate-200 dark:border-slate-700'}`}
                    />
                  </div>
                </div>


                {/* Error */}
                {createError && (
                  <div className="flex items-center gap-2 px-4 py-3 bg-rose-50 dark:bg-rose-900/20 border border-rose-200 dark:border-rose-800 rounded-xl">
                    <svg className="w-4 h-4 text-rose-500 shrink-0" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z" clipRule="evenodd"/></svg>
                    <p className="text-xs text-rose-600 dark:text-rose-400 font-medium">{createError}</p>
                  </div>
                )}

                {/* Submit */}
                <button type="submit" disabled={createLoading} className="w-full py-3.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 active:bg-indigo-800 disabled:opacity-60 text-white text-sm font-medium transition-colors flex items-center justify-center gap-2 shadow-lg shadow-indigo-500/20">
                  {createLoading && <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z"/></svg>}
                  {createLoading ? t('fd.creating') : <><svg width="14" height="14" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d="M5 3l14 9-14 9V3z"/></svg> {t('fd.create_the_course')}</>}
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Manage Lessons Modal */}
      {showLessons && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-black/50 fm-backdrop-blur-in">
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 dark:border-slate-800 sticky top-0 bg-white dark:bg-slate-900">
              <h3 className="text-base font-medium text-slate-900 dark:text-white">{t('fd.manage_lessons')}</h3>
              <div className="flex items-center gap-2">
                <button onClick={() => { setShowLessons(null); navigate(`/courses/${showLessons}`); }}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium active:scale-95 transition-all">
                  <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"/>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"/>
                  </svg>
                  {t('fd.view_course')}
                </button>
                <button onClick={() => setShowLessons(null)} aria-label={t('Close')} className="w-11 h-11 flex items-center justify-center rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-700">
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}><path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12"/></svg>
                </button>
              </div>
            </div>
            <div className="p-6 space-y-4">
              {/* Nom du cours */}
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  {t('fd.course_name')}
                </label>
                <div className="flex gap-2">
                  <input
                    value={courseNameEdit}
                    onChange={e => setCourseNameEdit(e.target.value)}
                    onKeyDown={e => { if (e.key === 'Enter') saveCourseName(); }}
                    placeholder={t('fd.course_name_placeholder')}
                    className="flex-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent transition-all"
                  />
                  <button onClick={saveCourseName} disabled={savingCourseName || !courseNameEdit.trim()}
                    className="px-3 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium disabled:opacity-40 active:scale-95 transition-all">
                    {savingCourseName ? '…' : t('fd.save')}
                  </button>
                </div>
              </div>
              {/* Existing lessons */}
              {lessons.length > 0 && (
                <div className="space-y-2">
                  {lessons.map((l, i) => (
                    <div key={l.id} className="flex items-center gap-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-700">
                      <span className="w-6 h-6 rounded-full bg-indigo-100 dark:bg-indigo-900/40 text-indigo-600 dark:text-indigo-400 text-[12px] font-medium flex items-center justify-center shrink-0">{i+1}</span>
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-medium text-slate-900 dark:text-white truncate">{l.title}</p>
                        <p className="text-[12px] text-slate-400">{l.duration_min > 0 ? `${l.duration_min} min` : ''} {l.is_free_preview ? '· ' + t('fd.free_preview') : ''} {Number(l.price) > 0 ? `· ${Number(l.price).toFixed(2)} TND` : ''}</p>
                      </div>
                      <button onClick={() => deleteLesson(l.id)} className="px-2 py-1 rounded-lg bg-rose-100 dark:bg-rose-900/30 text-rose-600 dark:text-rose-400 text-[12px] font-medium hover:bg-rose-200 transition-colors">
                        {t('fd.delete')}
                      </button>
                    </div>
                  ))}
                </div>
              )}
              {/* Add lesson form */}
              <form onSubmit={addLesson} className="space-y-3 border-t border-slate-100 dark:border-slate-800 pt-4">
                <p className="text-xs font-medium text-slate-700 dark:text-slate-300">{t('fd.add_new_lesson')}</p>
                {/* FREE / PAID toggle */}
                <div>
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5">{t('fd.lesson_type')}</p>
                  <div className="flex gap-2">
                    <button type="button" onClick={() => setLForm(f => ({ ...f, is_free_preview: true, price: '0' }))}
                      className={`flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl border-2 text-sm font-medium transition-all ${lForm.is_free_preview ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-900/20 text-emerald-700 dark:text-emerald-400' : 'border-slate-200 dark:border-slate-700 text-slate-400 hover:border-emerald-300'}`}>
                      <svg width="13" height="13" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><polyline points="20 12 20 22 4 22 4 12"/><rect x="2" y="7" width="20" height="5"/><line x1="12" y1="22" x2="12" y2="7"/><path d="M12 7H7.5a2.5 2.5 0 010-5C11 2 12 7 12 7z"/><path d="M12 7h4.5a2.5 2.5 0 000-5C13 2 12 7 12 7z"/></svg>{t('fd.lesson.free')}
                    </button>
                    <button type="button" onClick={() => setLForm(f => ({ ...f, is_free_preview: false, price: f.price === '0' ? '' : f.price }))}
                      className={`flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl border-2 text-sm font-medium transition-all ${!lForm.is_free_preview ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-900/20 text-indigo-700 dark:text-indigo-400' : 'border-slate-200 dark:border-slate-700 text-slate-400 hover:border-indigo-300'}`}>
                      <svg width="12" height="12" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><line x1="12" y1="1" x2="12" y2="23"/><path d="M17 5H9.5a3.5 3.5 0 000 7h5a3.5 3.5 0 010 7H6"/></svg>{t('fd.lesson.paid')}
                    </button>
                  </div>
                </div>
                <input required placeholder={t('fd.lesson_title')} value={lForm.title} onChange={e => setLForm(f => ({ ...f, title: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500" />
                <textarea rows={2} placeholder={t('fd.lesson_desc')} value={lForm.description} onChange={e => setLForm(f => ({ ...f, description: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500 resize-none" />
                {/* Video upload */}
                <input ref={lVideoRef} type="file" accept="video/mp4,video/*" className="hidden"
                  onChange={async e => {
                    const file = e.target.files?.[0]; if (!file) return;
                    setLVideoName(file.name); setLVideoUploading(true); setLVideoProgress(0);
                    try {
                      const res = await uploadVideo(file, 'famamennou/videos', p => setLVideoProgress(p));
                      setLForm(f => ({ ...f, video_url: res.secure_url }));
                    } catch (err) { alert(t('fd.err_upload_failed', { msg: t(uploadErrorKey(err)) })); setLVideoName(''); }
                    finally { setLVideoUploading(false); }
                  }} />
                <button type="button" onClick={() => { if (!lVideoUploading) { warmVideoUpload(); lVideoRef.current?.click(); } }} disabled={lVideoUploading}
                  className={`w-full flex items-center gap-2 px-3 py-2.5 rounded-xl border-2 border-dashed text-sm transition-all ${lVideoUploading ? 'border-indigo-300 text-indigo-500' : lForm.video_url ? 'border-emerald-400 text-emerald-600 dark:text-emerald-400' : 'border-slate-200 dark:border-slate-700 text-slate-400 hover:border-indigo-400'}`}>
                  <svg className="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M15 10l4.553-2.276A1 1 0 0121 8.723v6.554a1 1 0 01-1.447.894L15 14M3 8a2 2 0 012-2h8a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2V8z"/>
                  </svg>
                  {lVideoUploading ? t('fd.uploading', { pct: lVideoProgress }) : lForm.video_url ? `✓ ${lVideoName}` : t('fd.choose_mp4')}
                </button>
                {lVideoUploading && <div className="w-full bg-slate-100 dark:bg-slate-700 rounded-full h-1.5 overflow-hidden"><div className="h-1.5 bg-indigo-500 rounded-full transition-all" style={{ width: `${lVideoProgress}%` }} /></div>}
                <input type="number" min="0" placeholder={t('fd.duration_min')} value={lForm.duration_min} onChange={e => setLForm(f => ({ ...f, duration_min: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500" />
                <button type="submit" className="w-full py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium transition-colors">
                  {t('fd.add_lesson')}
                </button>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* Create Live Session Modal */}
      {showSession && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-black/50 fm-backdrop-blur-in">
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 dark:border-slate-800">
              <h3 className="text-base font-medium text-slate-900 dark:text-white">{t('fd.schedule_live')}</h3>
              <button onClick={() => setShowSession(null)} aria-label={t('Close')} className="w-11 h-11 flex items-center justify-center rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-700">
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}><path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12"/></svg>
              </button>
            </div>
            <form onSubmit={createSession} className="p-6 space-y-4">
              <input required placeholder={t('fd.session_title')} value={sForm.title} onChange={e => setSForm(f => ({ ...f, title: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500" />
              <textarea rows={2} placeholder={t('fd.lesson_desc')} value={sForm.description} onChange={e => setSForm(f => ({ ...f, description: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500 resize-none" />
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="text-xs font-medium text-slate-700 dark:text-slate-300 mb-1 block">{t('fd.date_time')}</label>
                  <input type="datetime-local" value={sForm.scheduled_at} onChange={e => setSForm(f => ({ ...f, scheduled_at: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500" />
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-700 dark:text-slate-300 mb-1 block">{t('fd.price_tnd')}</label>
                  <input type="number" min="0" step="0.01" value={sForm.price} onChange={e => setSForm(f => ({ ...f, price: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500" />
                </div>
              </div>
              <input placeholder={t('fd.join_url')} value={sForm.join_url} onChange={e => setSForm(f => ({ ...f, join_url: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500" />
              <button type="submit" className="w-full py-2.5 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-sm font-medium transition-colors">
                {t('fd.schedule_session')}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
