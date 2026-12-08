import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../context/AuthContext';
import Icon from '../ds/Icon';
import { SectionHead, Figure, FigureGrid } from '../ds/parts';
import { payoutFor } from '../../utils/missionProgress';
import { budgetLabel } from '../../utils/budget';
import { formatDate } from '../../utils/formatDate';
import { firstWord } from '../../utils/names';

const API = process.env.REACT_APP_API_URL || 'https://famamennou-server.onrender.com/api';
const asArray = v => (Array.isArray(v) ? v : []);
const getJSON = url => fetch(url).then(r => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))));

const PROJECT_PAY = { en_attente: 'proj_pending', en_cours: 'proj_in_progress', termine: 'proj_done', recu: 'proj_received' };
const COURSE_PAY  = { en_attente: 'course_pending', en_cours: 'course_in_progress', termine: 'course_done' };
const money = n => `${Number(n || 0).toFixed(2)} TND`;

// One line of a history list: what, with whom, when — the amount on the right and, under it, where the money stands.
function Line({ icon, title, sub, date, amount, amountTone = 'text-ds-ink', chip, chipTone, note }) {
  return (
    <li className="ds-tonal p-4">
      {/* A phone puts the amount under the text (so the title keeps its width); from small tablets it sits at the far end. */}
      <div className="flex flex-wrap items-start gap-x-3 gap-y-2.5">
        <span aria-hidden="true" className="flex h-9 w-9 flex-none items-center justify-center rounded-lg bg-ds-high text-ds-accent"><Icon name={icon} size={20} /></span>
        <div className="min-w-0 flex-1 basis-40">
          <p className="m-0 truncate text-[14px] font-semibold text-ds-ink">{title}</p>
          {sub && <p className="m-0 mt-0.5 text-[12px] text-ds-mute">{sub}</p>}
          {date && <p className="m-0 mt-0.5 text-[12px] text-ds-faint">{date}</p>}
        </div>
        <div className="w-full ps-12 sm:w-auto sm:flex-none sm:ps-0 sm:text-end">
          <p className={`m-0 text-[15px] font-extrabold tabular-nums ${amountTone}`} dir="ltr">{amount}</p>
          {chip && <span className={`mt-1.5 inline-flex text-[12px] font-semibold ${chipTone || 'text-ds-mute'}`}>{chip}</span>}
        </div>
      </div>
      {note && <p className="m-0 mt-3 border-t border-ds-line pt-3 text-[12px] leading-relaxed text-ds-mute">{note}</p>}
    </li>
  );
}

// What the freelancer has earned and been paid. Confirmed amounts come from the wallet's own transactions (one per project,
// "PROJ-<id>", already net of the 6 % commission); a mission not yet paid out shows the client's budget, labelled as such —
// never a figure the platform has not confirmed. Courses: what was sold and what was bought.
export default function EarningsTab({ user, overview }) {
  const { t, i18n } = useTranslation();
  const { users } = useAuth();
  const { missions, wallet, transactions, status } = overview;
  const [courseBought, setCourseBought] = useState([]);
  const [courseSold, setCourseSold] = useState([]);

  useEffect(() => {
    const key = encodeURIComponent(user.email);
    let cancelled = false;
    getJSON(`${API}/course-requests/mine?email=${key}`).then(asArray).catch(() => []).then(d => { if (!cancelled) setCourseBought(d); });
    getJSON(`${API}/course-requests/instructor-gains?email=${key}`).then(asArray).catch(() => []).then(d => { if (!cancelled) setCourseSold(d); });
    return () => { cancelled = true; };
  }, [user.email]);

  // First word of the person's name, or '' while their account has not loaded (a line then simply omits the name).
  const name = email => firstWord((users || []).find(u => u.email?.toLowerCase() === email?.toLowerCase())?.name) || '';
  const who = (key, email) => (name(email) ? t(key, { name: name(email) }) : '');
  const incoming = useMemo(() => transactions.filter(x => x.direction === 'incoming'), [transactions]);
  const totalEarned = incoming.reduce((s, x) => s + Number(x.amount || 0), 0);
  const balance = wallet && !Number.isNaN(Number(wallet.balance)) ? Number(wallet.balance).toFixed(2) : '—';
  const projectRows = missions.filter(m => m.status === 'in_progress' || m.status === 'completed');
  const totalCourseGains = courseSold.reduce((s, g) => s + Number(g.instructor_net || 0), 0);
  const d = (date, opts) => formatDate(date, i18n.language, opts || { day: 'numeric', month: 'long', year: 'numeric' });

  return (
    <div className="space-y-8">
      <FigureGrid label={t('nav.gains')}>
        <Figure value={0} text={<span dir="ltr">{status === 'loading' ? '…' : balance}</span>} unit={status !== 'loading' && balance !== '—' ? 'TND' : undefined} label={t('fd.available_balance')} />
        <Figure value={0} text={<span dir="ltr">{status === 'loading' ? '…' : totalEarned.toFixed(2)}</span>} unit={status !== 'loading' ? 'TND' : undefined} label={t('fd.total_earned')} />
        <Figure value={incoming.length} label={t('fd.transactions')} />
      </FigureGrid>

      <section className="ds-tonal p-4 md:p-5" aria-labelledby="earn-how">
        <h2 id="earn-how" className="m-0 mb-3 text-[14px] font-bold text-ds-ink">{t('fd.how_it_works')}</h2>
        <ol className="m-0 grid list-none gap-2.5 p-0">
          {['fd.how_step1', 'fd.how_step2', 'fd.how_step3'].map((k, i) => (
            <li key={k} className="flex items-start gap-3">
              <span aria-hidden="true" className="flex h-6 w-6 flex-none items-center justify-center rounded-md bg-ds-high text-[12px] font-bold text-ds-accent">{i + 1}</span>
              <p className="m-0 text-[13px] leading-relaxed text-ds-mute">{t(k)}</p>
            </li>
          ))}
        </ol>
      </section>

      <section>
        <SectionHead title={t('fd.earnings_history_projects')} />
        {projectRows.length === 0 ? (
          <p className="m-0 text-[14px] text-ds-mute">{t('fd.no_earnings')}</p>
        ) : (
          <ul className="m-0 grid list-none gap-2.5 p-0">
            {projectRows.map(m => {
              const paid = payoutFor(m.id, transactions);
              const key = paid !== null ? 'proj_done' : (PROJECT_PAY[m.payment_status] || 'proj_pending');
              const confirmed = key === 'proj_done' || key === 'proj_received';
              return (
                <Line key={m.id} icon="work" title={m.title}
                  sub={who('fd.client_label', m.client_email)} date={d(m.accepted_at || m.created_at)}
                  amount={paid !== null ? `+${money(paid)}` : (budgetLabel(m.budget) || t('fd.no_budget'))}
                  amountTone={paid !== null ? 'text-ds-ok' : 'text-ds-mute'}
                  chip={paid !== null ? t('fd.gain_confirmed') : `${t('fl.client_budget')} · ${t(`fd.pay.${key}`)}`}
                  chipTone={confirmed ? 'text-ds-ok' : 'text-ds-mute'}
                  note={t(`fd.pay.${key}_desc`)} />
              );
            })}
          </ul>
        )}
      </section>

      <section>
        <SectionHead title={t('fd.earnings_history_courses')} />
        {courseSold.length === 0 ? (
          <p className="m-0 text-[14px] text-ds-mute">{t('fd.no_course_earnings')}</p>
        ) : (
          <>
            <ul className="m-0 grid list-none gap-2.5 p-0">
              {courseSold.map(g => (
                <Line key={g.id} icon="school" title={g.course_title} sub={who('fd.buyer_label', g.buyer_email)}
                  date={d(g.processed_at || g.requested_at)} amount={`+${money(g.instructor_net)}`} amountTone="text-ds-ok"
                  chip={t('fd.gain_confirmed')} chipTone="text-ds-ok"
                  note={`${t('fd.gross', { amount: Number(g.gross_amount || 0).toFixed(2) })} · ${t('fd.commission_note', { amount: Number(g.commission || 0).toFixed(2) })}`} />
              ))}
            </ul>
            <p className="m-0 mt-4 flex items-center justify-between gap-3 border-t border-ds-line pt-4 text-[13px] font-semibold text-ds-mute">
              <span>{t('fd.total_earned_courses')}</span><span className="text-[16px] font-extrabold text-ds-ok" dir="ltr">{money(totalCourseGains)}</span>
            </p>
          </>
        )}
      </section>

      <section>
        <SectionHead title={t('fd.payments_history_courses')} />
        {courseBought.length === 0 ? (
          <p className="m-0 text-[14px] text-ds-mute">{t('fd.no_payments')}</p>
        ) : (
          <ul className="m-0 grid list-none gap-2.5 p-0">
            {courseBought.map(c => {
              const key = COURSE_PAY[c.payment_status] || 'course_pending';
              return (
                <Line key={c.id} icon="receipt_long" title={c.course_title} sub={who('fd.instructor_label', c.instructor_email)}
                  date={d(c.requested_at)} amount={money(c.amount)}
                  chip={t(`fd.pay.${key}`)} chipTone={key === 'course_done' ? 'text-ds-ok' : 'text-ds-mute'} note={t(`fd.pay.${key}_desc`)} />
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
