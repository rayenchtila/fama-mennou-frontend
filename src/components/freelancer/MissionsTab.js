import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../context/AuthContext';
import MissionRow from './MissionRow';
import Icon from '../ds/Icon';
import { SectionHead, Figure, FigureGrid } from '../ds/parts';
import { payoutFor } from '../../utils/missionProgress';
import { budgetLabel } from '../../utils/budget';
import { formatDate } from '../../utils/formatDate';
import { firstWord } from '../../utils/names';

const FILTERS = [['all', 'fd.filter.all'], ['in_progress', 'fd.in_progress'], ['completed', 'fd.completed']];

// Every mission and every application of this freelancer.
//   Missions: projects they were accepted on, each with where it stands (is the client's payment verified yet?).
//   Applications: what they sent. A proposal's own "price" is a fixed placeholder (the apply form sends 1), so the number
//   shown is the project's budget — the client's real figure, which /proposals/mine already returns.
export default function MissionsTab({ overview }) {
  const { t, i18n } = useTranslation();
  const { users } = useAuth();
  const { status, missions, proposals, transactions, payments, capped, reload } = overview;
  const [filter, setFilter] = useState('all');

  const clientName = email => firstWord((users || []).find(u => u.email?.toLowerCase() === email?.toLowerCase())?.name) || t('dash.role.client');
  const shown = useMemo(() => (filter === 'all' ? missions : missions.filter(m => m.status === filter)), [missions, filter]);
  const count = s => missions.filter(m => m.status === s).length;

  if (status === 'loading') return <div aria-busy="true"><div className="ds-skeleton h-24 rounded-2xl" /><div className="ds-skeleton mt-6 h-40 rounded-2xl" /></div>;
  if (status === 'error') {
    return (
      <div role="alert" className="ds-tonal flex flex-col items-start gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
        <p className="m-0 text-[14px] text-ds-ink-2">{t('fl.load_error')}</p>
        <button type="button" onClick={reload} className="ds-btn ds-btn-tonal ds-btn-sm">{t('cdash.retry')}</button>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <FigureGrid label={t('fd.my_missions')}>
        <Figure value={count('in_progress')} label={t('fd.in_progress')} />
        <Figure value={count('completed')} label={t('fd.completed')} />
        <Figure value={missions.length} label={t('fd.total')} />
        <Figure value={proposals.filter(p => !p.status || p.status === 'pending').length} label={t('fl.stat_applications')} />
      </FigureGrid>

      <section>
        <SectionHead title={t('fd.my_missions')} />
        <div role="group" aria-label={t('fd.my_missions')} className="mb-4 flex flex-wrap gap-2">
          {FILTERS.map(([value, key]) => (
            <button key={value} type="button" aria-pressed={filter === value} onClick={() => setFilter(value)} className="ds-pill">{t(key)}</button>
          ))}
        </div>
        {shown.length === 0 ? (
          <div className="ds-tonal px-5 py-10 text-center">
            <span aria-hidden="true" className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-ds-high text-ds-accent"><Icon name="work" size={24} /></span>
            <p className="m-0 text-[15px] font-bold text-ds-ink">{filter === 'all' ? t('fd.no_missions') : t('fd.no_missions_category')}</p>
            {filter === 'all' && <Link to="/clients" className="ds-btn ds-btn-primary mt-5">{t('fl.browse_projects')}</Link>}
          </div>
        ) : (
          <ul className="m-0 grid list-none gap-3 p-0">
            {shown.map(m => (
              <MissionRow key={m.id} mission={m} clientName={clientName(m.client_email)} showActions
                tracked={Object.prototype.hasOwnProperty.call(payments, m.id)} payments={payments[m.id]} payout={payoutFor(m.id, transactions)} />
            ))}
          </ul>
        )}
        {capped && <p className="m-0 mt-3 text-[12px] text-ds-faint">{t('fl.capped')}</p>}
      </section>

      <section>
        <SectionHead title={t('fd.my_proposals')} />
        {proposals.length === 0 ? (
          <p className="m-0 text-[14px] text-ds-mute">{t('fd.no_proposals_sent')}</p>
        ) : (
          <ul className="m-0 grid list-none gap-2.5 p-0">
            {proposals.map(p => {
              const st = ['accepted', 'rejected'].includes(p.status) ? p.status : 'pending';
              const budget = budgetLabel(p.project_budget);
              return (
                <li key={p.id} className="ds-tonal flex items-center justify-between gap-3 p-3.5">
                  <div className="min-w-0">
                    <p className="m-0 truncate text-[14px] font-semibold text-ds-ink">{p.project_title}</p>
                    <p className="m-0 mt-1 flex flex-wrap items-center gap-x-2 text-[12px] text-ds-faint">
                      <span className="font-semibold text-ds-mute" dir={budget ? 'ltr' : undefined}>{budget || t('fd.no_budget')}</span>
                      <span>{t('fd.days_delivery', { count: Number(p.delivery_days) || 0 })}</span>
                      <span>{formatDate(p.created_at, i18n.language, { day: 'numeric', month: 'short' })}</span>
                    </p>
                  </div>
                  <span className={st === 'accepted' ? 'ds-chip ds-chip-accent flex-none' : 'ds-chip flex-none'}>{t(`fd.proposal.${st}`)}</span>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
