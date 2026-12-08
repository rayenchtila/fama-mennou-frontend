import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import Icon from '../ds/Icon';
import ProjectRail from './ProjectRail';
import { SectionHead, Figure, SECTION_LINK } from '../ds/parts';
import { projectProgress } from '../../utils/projectProgress';
import { budgetLabel } from '../../utils/budget';
import { timeAgo } from '../../utils/relativeTime';
import { firstWord, getInitials } from '../../utils/names';
import { cldImg } from '../../utils/cloudinary';

const projectLink = id => `/projects?project=${id}`;

function TodoItem({ item }) {
  return (
    <li>
      <Link to={item.to} className="ds-tonal ds-tonal-hover flex items-center gap-3 p-3.5">
        <span className={`flex h-9 w-9 flex-none items-center justify-center rounded-lg bg-ds-high ${item.tone === 'bad' ? 'text-ds-bad' : 'text-ds-accent'}`} aria-hidden="true">
          <Icon name={item.icon} size={20} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[14px] font-semibold leading-snug text-ds-ink">{item.title}</span>
          {item.sub && <span className="mt-0.5 block truncate text-[12px] text-ds-mute">{item.sub}</span>}
        </span>
        <Icon name="chevron_right" size={20} flip className="flex-none text-ds-faint" />
      </Link>
    </li>
  );
}

function Skeleton() {
  return (
    <div aria-busy="true" aria-live="polite">
      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-ds-line bg-ds-line md:grid-cols-4">
        {[0, 1, 2, 3].map(i => <div key={i} className="bg-ds-card p-5"><div className="ds-skeleton h-8 w-12 rounded" /><div className="ds-skeleton mt-3 h-3 w-24 rounded" /></div>)}
      </div>
      <div className="mt-6 space-y-3">
        {[0, 1].map(i => <div key={i} className="ds-skeleton h-36 rounded-2xl" />)}
      </div>
    </div>
  );
}

export default function ClientOverview({ overview, canPost }) {
  const { t, i18n } = useTranslation();
  const { status, projects, proposals, payments, conversations, capped, reload } = overview;

  const model = useMemo(() => {
    const active = projects.filter(p => p.status !== 'completed');
    const done = projects.filter(p => p.status === 'completed');
    const rows = active.map(p => {
      const tracked = Object.prototype.hasOwnProperty.call(proposals, p.id);
      return { project: p, tracked, progress: tracked ? projectProgress({ project: p, proposals: proposals[p.id], payments: payments[p.id] }) : null };
    });
    const unread = conversations.reduce((n, c) => n + (Number(c.unread_count) || 0), 0);
    const toReview = rows.reduce((n, r) => n + (r.progress?.pendingProposals || 0), 0);
    return {
      rows, done, unread, toReview,
      open: projects.filter(p => p.status === 'open').length,
      running: projects.filter(p => p.status === 'in_progress').length,
    };
  }, [projects, proposals, payments, conversations]);

  const todo = useMemo(() => {
    const items = [];
    for (const r of model.rows) {
      const stage = r.progress?.stage;
      const sub = r.project.title;
      if (stage === 'pay_rejected') items.push({ rank: 0, key: `pr${r.project.id}`, to: projectLink(r.project.id), icon: 'error', tone: 'bad', title: t('cdash.todo_pay_rejected'), sub });
      else if (stage === 'pay') items.push({ rank: 1, key: `p${r.project.id}`, to: projectLink(r.project.id), icon: 'payments', title: t('cdash.todo_pay'), sub });
      else if (stage === 'review') items.push({ rank: 2, key: `v${r.project.id}`, to: projectLink(r.project.id), icon: 'how_to_reg', title: t('cdash.todo_review', { count: r.progress.pendingProposals }), sub });
    }
    if (model.unread > 0) {
      const who = conversations.filter(c => Number(c.unread_count) > 0).map(c => firstWord(c.user_name)).filter(Boolean).slice(0, 3).join(', ');
      items.push({ rank: 3, key: 'unread', to: '/messages', icon: 'mark_chat_unread', title: t('cdash.todo_unread', { count: model.unread }), sub: who });
    }
    return items.sort((a, b) => a.rank - b.rank);
  }, [model, conversations, t]);

  if (status === 'loading') return <Skeleton />;

  if (status === 'error') {
    return (
      <div role="alert" className="ds-tonal flex flex-col items-start gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
        <p className="m-0 text-[14px] text-ds-ink-2">{t('cdash.load_error')}</p>
        <button type="button" onClick={reload} className="ds-btn ds-btn-tonal ds-btn-sm">{t('cdash.retry')}</button>
      </div>
    );
  }

  const statusChip = s => (s === 'in_progress' ? 'ds-chip ds-chip-accent' : 'ds-chip');

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-10">
      <div className="min-w-0 space-y-8">

        {/* The four numbers a client checks first */}
        <section aria-label={t('cdash.tab_overview')}>
          <div className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-ds-line bg-ds-line md:grid-cols-4">
            <Figure value={model.open} label={t('cdash.stat_open')} />
            <Figure value={model.toReview} label={t('cdash.stat_review')} attention />
            <Figure value={model.running} label={t('cdash.stat_running')} />
            <Figure value={model.unread} label={t('cdash.stat_unread')} attention />
          </div>
        </section>

        {/* What waits for the client */}
        <section>
          <SectionHead title={t('cdash.todo_title')} />
          {todo.length === 0 ? (
            <p className="m-0 text-[14px] text-ds-mute">{t('cdash.todo_empty')}</p>
          ) : (
            <ul className="m-0 grid list-none gap-2.5 p-0">{todo.map(i => <TodoItem key={i.key} item={i} />)}</ul>
          )}
        </section>

        {/* Projects, each with its rail */}
        <section>
          <SectionHead title={t('cdash.projects_title')}
            aside={projects.length > 0 && <Link to="/projects" className={SECTION_LINK}>{t('cdash.manage_projects')}</Link>} />
          {projects.length === 0 ? (
            <div className="ds-tonal px-5 py-10 text-center">
              <span className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-ds-high text-ds-accent" aria-hidden="true"><Icon name="folder_open" size={24} /></span>
              <p className="m-0 text-[15px] font-bold text-ds-ink">{t('cdash.projects_empty_title')}</p>
              <p className="mx-auto mb-5 mt-1.5 max-w-sm text-[13px] leading-relaxed text-ds-mute">{t('cdash.projects_empty_text')}</p>
              {canPost && <Link to="/projects?post=1" className="ds-btn ds-btn-primary">{t('nav.cta_project')}</Link>}
            </div>
          ) : (
            <ul className="m-0 grid list-none gap-3 p-0">
              {model.rows.map(({ project: p, progress }) => {
                const budget = budgetLabel(p.budget);
                return (
                  <li key={p.id} className="ds-card p-4 md:p-5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h3 className="m-0 truncate text-[15px] font-bold text-ds-ink">{p.title}</h3>
                        <p className="m-0 mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] text-ds-faint">
                          <span className={statusChip(p.status)}>{t(`fd.status.${p.status}`)}</span>
                          {/* A figure like "300 TND" keeps its left-to-right order inside Arabic text. */}
                          <span className="font-semibold text-ds-mute" dir={budget ? 'ltr' : undefined}>{budget || t('prp.budget_unset')}</span>
                          <span>{timeAgo(p.created_at, i18n.language)}</span>
                        </p>
                      </div>
                      <Link to={projectLink(p.id)} className="ds-btn ds-btn-tonal ds-btn-sm flex-none">{t('cdash.open')}</Link>
                    </div>
                    {progress && (
                      <>
                        <div className="mt-5"><ProjectRail steps={progress.steps} /></div>
                        <p className="m-0 mt-3 text-[13px] leading-relaxed text-ds-mute">
                          <span className="font-semibold text-ds-ink-2">{t('cdash.next_label')} : </span>{t(`cdash.next_${progress.stage}`)}
                        </p>
                      </>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
          {capped && <p className="m-0 mt-3 text-[12px] text-ds-faint">{t('cdash.capped')}</p>}

          {model.done.length > 0 && (
            <ul className="m-0 mt-4 grid list-none gap-2 p-0">
              {model.done.slice(0, 3).map(p => (
                <li key={p.id}>
                  <Link to={projectLink(p.id)} className="ds-tonal ds-tonal-hover flex items-center justify-between gap-3 px-4 py-3">
                    <span className="min-w-0 truncate text-[14px] font-semibold text-ds-ink-2">{p.title}</span>
                    <span className="ds-chip flex-none">{t('fd.status.completed')}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <aside className="min-w-0 space-y-8">
        <section>
          <SectionHead title={t('cdash.conv_title')}
            aside={<Link to="/messages" className={SECTION_LINK}>{t('cdash.conv_all')}</Link>} />
          {conversations.length === 0 ? (
            <p className="m-0 text-[14px] text-ds-mute">{t('cdash.conv_empty')}</p>
          ) : (
            <ul className="m-0 grid list-none gap-1 p-0">
              {conversations.slice(0, 4).map(c => {
                const unread = Number(c.unread_count) || 0;
                const name = firstWord(c.user_name) || 'FamaMennou';
                return (
                  <li key={c.other_email}>
                    <Link to={`/messages?with=${encodeURIComponent(c.other_email)}`}
                      className="flex items-center gap-3 rounded-xl p-2.5 hover:bg-ds-high">
                      <span className="flex h-10 w-10 flex-none items-center justify-center overflow-hidden rounded-full bg-ds-high text-[14px] font-bold text-ds-accent" aria-hidden="true">
                        {c.user_photo
                          ? <img src={c.user_photo.startsWith('data:') ? c.user_photo : cldImg(c.user_photo)} alt="" className="h-full w-full object-cover" />
                          : getInitials(c.user_name || 'F')}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-baseline justify-between gap-2">
                          <span className={`truncate text-[14px] ${unread ? 'font-bold text-ds-ink' : 'font-semibold text-ds-ink-2'}`}>{name}</span>
                          <span className="flex-none text-[11px] text-ds-faint">{timeAgo(c.created_at, i18n.language)}</span>
                        </span>
                        <span className="flex items-center justify-between gap-2">
                          <span className={`truncate text-[12.5px] ${unread ? 'text-ds-ink-2' : 'text-ds-mute'}`}>{c.last_message}</span>
                          {unread > 0 && (
                            <span className="flex h-5 min-w-5 flex-none items-center justify-center rounded-full bg-ds-accent px-1.5 text-[11px] font-bold text-ds-on-accent"
                              aria-label={t('cdash.todo_unread', { count: unread })}>{unread}</span>
                          )}
                        </span>
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section className="ds-tonal p-5">
          <span className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-ds-high text-ds-accent" aria-hidden="true"><Icon name="group" size={22} /></span>
          <h2 className="m-0 text-[15px] font-bold text-ds-ink">{t('cdash.find_title')}</h2>
          <p className="mb-4 mt-1.5 text-[13px] leading-relaxed text-ds-mute">{t('cdash.find_text')}</p>
          <Link to="/freelancers" className="ds-btn ds-btn-tonal ds-btn-sm">{t('cdash.find_cta')}</Link>
        </section>
      </aside>
    </div>
  );
}
