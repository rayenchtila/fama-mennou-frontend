import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import ProjectRail from '../client/ProjectRail';
import Icon from '../ds/Icon';
import { missionProgress } from '../../utils/missionProgress';
import { budgetLabel } from '../../utils/budget';
import { formatDate } from '../../utils/formatDate';

// One mission (a project this freelancer was accepted on). While it is running the row says where it stands from the
// freelancer's side — above all whether the client's payment is verified, i.e. whether work can start — and, once it is
// completed and the money was credited, how much reached the balance (the net figure the wallet returns).
//   payments: the project's payment rows (running missions only), payout: net credited amount or null
export default function MissionRow({ mission: m, clientName, payments, payout, showActions = false, tracked = true }) {
  const { t, i18n } = useTranslation();
  const progress = tracked && m.status !== 'completed' ? missionProgress({ project: m, payments }) : null;
  const budget = budgetLabel(m.budget);
  const status = ['open', 'in_progress', 'completed'].includes(m.status) ? m.status : 'in_progress';

  return (
    <li className="ds-card p-4 md:p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="m-0 truncate text-[15px] font-bold text-ds-ink">{m.title}</h3>
          <p className="m-0 mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] text-ds-faint">
            <span className={status === 'in_progress' ? 'ds-chip ds-chip-accent' : 'ds-chip'}>{t(`fd.status.${status}`)}</span>
            <span>{clientName}</span>
            <span className="font-semibold text-ds-mute" dir={budget ? 'ltr' : undefined}>{budget || t('fd.no_budget')}</span>
            <span>{formatDate(m.accepted_at || m.created_at, i18n.language)}</span>
          </p>
        </div>
        {showActions && (
          <div className="flex flex-none flex-wrap justify-end gap-2">
            <Link to={`/messages?with=${encodeURIComponent(m.client_email)}`} className="ds-btn ds-btn-tonal ds-btn-sm"><Icon name="chat" size={16} />{t('fd.message')}</Link>
            <Link to={`/project/${m.id}`} className="ds-btn ds-btn-ghost ds-btn-sm">{t('fl.view_project')}</Link>
          </div>
        )}
      </div>

      {progress && (
        <>
          <div className="mt-5"><ProjectRail steps={progress.steps} labelPrefix="fl.step_" ariaLabelKey="fl.rail_label" /></div>
          <p className="m-0 mt-3 text-[13px] leading-relaxed text-ds-mute">
            <span className="font-semibold text-ds-ink-2">{t('cdash.next_label')} : </span>{t(`fl.next_${progress.stage}`)}
          </p>
        </>
      )}

      {m.status === 'completed' && payout !== null && payout !== undefined && (
        <p className="m-0 mt-3 flex items-center gap-2 text-[13px] font-semibold text-ds-ok">
          <Icon name="check_circle" size={18} fill />
          <span>{t('fd.gain_confirmed')} · <span dir="ltr">+{Number(payout).toFixed(2)} TND</span></span>
        </p>
      )}
    </li>
  );
}
