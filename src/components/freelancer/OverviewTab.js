import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../context/AuthContext';
import AvailabilityControl from './AvailabilityControl';
import MissionRow from './MissionRow';
import Icon from '../ds/Icon';
import { SectionHead, Figure, FigureGrid, SECTION_LINK } from '../ds/parts';
import { missionProgress, canStartWork, payoutFor } from '../../utils/missionProgress';
import { timeAgo } from '../../utils/relativeTime';
import { firstWord, getInitials } from '../../utils/names';
import { cldImg } from '../../utils/cloudinary';

const MISSIONS_SHOWN = 5;

export default function OverviewTab({ user, updateUser, overview, completeness }) {
  const { t, i18n } = useTranslation();
  const { users } = useAuth();
  const { status, missions, proposals, conversations, wallet, transactions, payments, capped, reload } = overview;

  // ── availability: saved the moment it is chosen; put back if the server refuses ──
  const [availability, setAvailability] = useState(user.availability || 'available');
  const [availState, setAvailState] = useState('idle');           // idle | saving | saved | error
  useEffect(() => { setAvailability(user.availability || 'available'); }, [user.availability]);
  useEffect(() => { if (availState !== 'saved') return undefined; const id = setTimeout(() => setAvailState('idle'), 2500); return () => clearTimeout(id); }, [availState]);

  async function chooseAvailability(next) {
    const before = availability;
    setAvailability(next); setAvailState('saving');
    const res = await updateUser(user.email, { availability: next });
    if (res?.error) { setAvailability(before); setAvailState('error'); return; }
    setAvailState('saved');
  }

  const clientName = email => firstWord((users || []).find(u => u.email?.toLowerCase() === email?.toLowerCase())?.name) || t('dash.role.client');

  const model = useMemo(() => {
    const running = missions.filter(m => m.status === 'in_progress');
    const rows = [...running, ...missions.filter(m => m.status !== 'in_progress')].map(m => ({
      mission: m,
      tracked: Object.prototype.hasOwnProperty.call(payments, m.id),
      stage: m.status === 'in_progress' ? missionProgress({ project: m, payments: payments[m.id] }).stage : null,
    }));
    return {
      rows,
      running: running.length,
      pending: proposals.filter(p => !p.status || p.status === 'pending').length,
      unread: conversations.reduce((n, c) => n + (Number(c.unread_count) || 0), 0),
    };
  }, [missions, proposals, conversations, payments]);

  const todo = useMemo(() => {
    const items = [];
    for (const r of model.rows) {
      if (canStartWork(r.stage)) items.push({ rank: 0, key: `w${r.mission.id}`, to: '/dashboard?tab=missions', icon: 'work', title: t('fl.todo_work', { title: r.mission.title }), sub: t('fl.todo_work_sub') });
    }
    if (model.unread > 0) {
      const who = conversations.filter(c => Number(c.unread_count) > 0).map(c => firstWord(c.user_name)).filter(Boolean).slice(0, 3).join(', ');
      items.push({ rank: 1, key: 'unread', to: '/messages', icon: 'mark_chat_unread', title: t('cdash.todo_unread', { count: model.unread }), sub: who });
    }
    if (!completeness.complete) {
      items.push({ rank: 2, key: 'profile', to: '/dashboard?tab=profile', icon: 'person', title: t('fl.todo_profile', { count: completeness.missing.length }), sub: completeness.missing.map(m => t(m.labelKey)).join(', ') });
    }
    return items.sort((a, b) => a.rank - b.rank);
  }, [model, conversations, completeness, t]);

  const hasBalance = wallet && wallet.balance !== undefined && wallet.balance !== null && !Number.isNaN(Number(wallet.balance));
  const balance = hasBalance ? Number(wallet.balance).toFixed(2) : '—';
  const cin = user.cinStatus;

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-10">
      <div className="min-w-0 space-y-8">

        {/* Status the client sees, and the identity check */}
        <section className="ds-tonal p-4 md:p-5">
          <div className="flex flex-wrap items-start justify-between gap-x-8 gap-y-4">
            <div>
              <AvailabilityControl value={availability} onChange={chooseAvailability} disabled={availState === 'saving'} />
              <p className="m-0 mt-2 text-[12px] text-ds-mute">{t('fl.avail_hint')}</p>
              <p role="status" className="m-0 mt-1 min-h-[1.25rem] text-[12px] font-semibold">
                {availState === 'saved' && <span className="text-ds-ok">{t('fl.saved')}</span>}
                {availState === 'error' && <span className="text-ds-bad">{t('fl.avail_error')}</span>}
              </p>
            </div>
            <div className="min-w-0 max-w-sm">
              <p className="m-0 mb-1 flex items-center gap-2 text-[13px] font-bold text-ds-ink">
                <Icon name={cin === 'approved' ? 'verified_user' : cin === 'pending' ? 'schedule' : 'error'} size={18} fill={cin === 'approved'}
                  className={cin === 'approved' ? 'text-ds-ok' : cin === 'pending' ? 'text-ds-warn' : 'text-ds-bad'} />
                {cin === 'approved' ? t('dash.identity.verified') : cin === 'pending' ? t('dash.identity.verifying') : t('dash.identity.not_verified')}
              </p>
              <p className="m-0 text-[12.5px] leading-relaxed text-ds-mute">
                {cin === 'approved' ? t('fd.identity.verified_desc') : cin === 'pending' ? t('fd.identity.pending_desc') : t('fd.identity.none_desc')}
              </p>
            </div>
          </div>
        </section>

        {status === 'loading' ? (
          <div aria-busy="true"><div className="ds-skeleton h-24 rounded-2xl" /><div className="ds-skeleton mt-6 h-40 rounded-2xl" /></div>
        ) : status === 'error' ? (
          <div role="alert" className="ds-tonal flex flex-col items-start gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
            <p className="m-0 text-[14px] text-ds-ink-2">{t('fl.load_error')}</p>
            <button type="button" onClick={reload} className="ds-btn ds-btn-tonal ds-btn-sm">{t('cdash.retry')}</button>
          </div>
        ) : (
          <>
            <FigureGrid label={t('fl.tab_overview')}>
              <Figure value={model.running} label={t('fd.stat.active_missions')} />
              <Figure value={model.pending} label={t('fl.stat_applications')} />
              <Figure value={model.unread} label={t('fd.stat.unread_messages')} attention />
              <Figure value={0} text={<span dir="ltr">{balance}</span>} unit={hasBalance ? 'TND' : undefined} label={t('fd.available_balance')} />
            </FigureGrid>

            <section>
              <SectionHead title={t('cdash.todo_title')} />
              {todo.length === 0 ? (
                <p className="m-0 text-[14px] text-ds-mute">{t('cdash.todo_empty')}</p>
              ) : (
                <ul className="m-0 grid list-none gap-2.5 p-0">
                  {todo.map(i => (
                    <li key={i.key}>
                      <Link to={i.to} className="ds-tonal ds-tonal-hover flex items-center gap-3 p-3.5">
                        <span className="flex h-9 w-9 flex-none items-center justify-center rounded-lg bg-ds-high text-ds-accent" aria-hidden="true"><Icon name={i.icon} size={20} /></span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-[14px] font-semibold leading-snug text-ds-ink">{i.title}</span>
                          {i.sub && <span className="mt-0.5 block truncate text-[12px] text-ds-mute">{i.sub}</span>}
                        </span>
                        <Icon name="chevron_right" size={20} flip className="flex-none text-ds-faint" />
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section>
              <SectionHead title={t('fl.missions_title')}
                aside={missions.length > 0 && <Link to="/dashboard?tab=missions" className={SECTION_LINK}>{t('fl.missions_all')}</Link>} />
              {model.rows.length === 0 ? (
                <div className="ds-tonal px-5 py-10 text-center">
                  <span aria-hidden="true" className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-ds-high text-ds-accent"><Icon name="work" size={24} /></span>
                  <p className="m-0 text-[15px] font-bold text-ds-ink">{t('fd.no_missions')}</p>
                  <p className="mx-auto mb-5 mt-1.5 max-w-sm text-[13px] leading-relaxed text-ds-mute">{t('fl.no_missions_text')}</p>
                  <Link to="/clients" className="ds-btn ds-btn-primary">{t('fl.browse_projects')}</Link>
                </div>
              ) : (
                <ul className="m-0 grid list-none gap-3 p-0">
                  {model.rows.slice(0, MISSIONS_SHOWN).map(r => (
                    <MissionRow key={r.mission.id} mission={r.mission} clientName={clientName(r.mission.client_email)}
                      tracked={r.tracked} payments={payments[r.mission.id]} payout={payoutFor(r.mission.id, transactions)} />
                  ))}
                </ul>
              )}
              {capped && <p className="m-0 mt-3 text-[12px] text-ds-faint">{t('fl.capped')}</p>}
            </section>
          </>
        )}
      </div>

      <aside className="min-w-0 space-y-8">
        <section>
          <SectionHead title={t('cdash.conv_title')} aside={<Link to="/messages" className={SECTION_LINK}>{t('cdash.conv_all')}</Link>} />
          {conversations.length === 0 ? (
            <p className="m-0 text-[14px] text-ds-mute">{t('cdash.conv_empty')}</p>
          ) : (
            <ul className="m-0 grid list-none gap-1 p-0">
              {conversations.slice(0, 4).map(c => {
                const unread = Number(c.unread_count) || 0;
                const name = firstWord(c.user_name) || 'FamaMennou';
                return (
                  <li key={c.other_email}>
                    <Link to={`/messages?with=${encodeURIComponent(c.other_email)}`} className="flex items-center gap-3 rounded-xl p-2.5 hover:bg-ds-high">
                      <span className="flex h-10 w-10 flex-none items-center justify-center overflow-hidden rounded-full bg-ds-high text-[14px] font-bold text-ds-accent" aria-hidden="true">
                        {c.user_photo ? <img src={c.user_photo.startsWith('data:') ? c.user_photo : cldImg(c.user_photo)} alt="" className="h-full w-full object-cover" /> : getInitials(c.user_name || 'F')}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-baseline justify-between gap-2">
                          <span className={`truncate text-[14px] ${unread ? 'font-bold text-ds-ink' : 'font-semibold text-ds-ink-2'}`}>{name}</span>
                          <span className="flex-none text-[11px] text-ds-faint">{timeAgo(c.created_at, i18n.language)}</span>
                        </span>
                        <span className="flex items-center justify-between gap-2">
                          <span className={`truncate text-[12.5px] ${unread ? 'text-ds-ink-2' : 'text-ds-mute'}`}>{c.last_message}</span>
                          {unread > 0 && <span className="flex h-5 min-w-5 flex-none items-center justify-center rounded-full bg-ds-accent px-1.5 text-[11px] font-bold text-ds-on-accent" aria-label={t('cdash.todo_unread', { count: unread })}>{unread}</span>}
                        </span>
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section>
          <SectionHead title={t('fd.my_proposals')} aside={proposals.length > 0 && <Link to="/dashboard?tab=missions" className={SECTION_LINK}>{t('fd.see_all')}</Link>} />
          {proposals.length === 0 ? (
            <p className="m-0 text-[14px] text-ds-mute">{t('fd.no_proposals_sent')}</p>
          ) : (
            <ul className="m-0 grid list-none gap-2 p-0">
              {proposals.slice(0, 3).map(p => {
                const st = ['accepted', 'rejected'].includes(p.status) ? p.status : 'pending';
                return (
                  <li key={p.id} className="flex items-center justify-between gap-3 rounded-xl bg-ds-low px-3.5 py-2.5">
                    <span className="min-w-0 truncate text-[13.5px] font-semibold text-ds-ink-2">{p.project_title}</span>
                    <span className={st === 'accepted' ? 'ds-chip ds-chip-accent flex-none' : 'ds-chip flex-none'}>{t(`fd.proposal.${st}`)}</span>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section className="ds-tonal p-5">
          <span aria-hidden="true" className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-ds-high text-ds-accent"><Icon name="search" size={22} /></span>
          <h2 className="m-0 text-[15px] font-bold text-ds-ink">{t('fd.find_projects')}</h2>
          <p className="mb-4 mt-1.5 text-[13px] leading-relaxed text-ds-mute">{t('fl.find_text')}</p>
          <Link to="/clients" className="ds-btn ds-btn-tonal ds-btn-sm">{t('fl.browse_projects')}</Link>
        </section>
      </aside>
    </div>
  );
}
