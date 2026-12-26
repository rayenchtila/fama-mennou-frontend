import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import Icon from '../ds/Icon';
import useScrollScene from './useScrollScene';
import './scrollScenes.css';

/* Three sections of the Home page, each with a movement of its own that says what the section says:
     RoleStack      three coloured sheets laid on top of each other (choose your side)
     SidewaysSteps  the road to the first project, walked from side to side
     PaymentStamp   a receipt that is sent, checked line by line, then stamped */

export function RoleStack() {
  const { t } = useTranslation();
  const [ref] = useScrollScene();
  const roles = [
    { to: '/freelancers', key: 'hire', sec: 'hire' },
    { to: '/clients', key: 'client', sec: 'client' },
    { to: '/courses', key: 'learn', sec: 'learn' },
  ];
  return (
    <section ref={ref} className="fm-stack ds-wrap">
      {roles.map((r, i) => (
        <article key={r.key} className="fm-sheet" data-sec={r.sec} style={{ '--i': i }}>
          <div className="fm-sheet-in">
            <h2 className="home-h1 m-0">{t(`home.ac.${r.key}.title`)}</h2>
            <div className="fm-sheet-foot">
              <p className="m-0">{t(`home.ac.${r.key}.desc`)}</p>
              <Link to={r.to} className="fm-sheet-link">{t(`home.ac.${r.key}.cta`)} <Icon name="arrow_forward" size={20} flip /></Link>
            </div>
          </div>
        </article>
      ))}
    </section>
  );
}

const STEP_BEATS = [0.33, 0.67];
export function SidewaysSteps() {
  const { t } = useTranslation();
  const [ref, beat] = useScrollScene({ at: STEP_BEATS });
  return (
    <section ref={ref} className="fm-side" style={{ '--b': beat }}>
      <div className="fm-side-stage">
        <div className="ds-wrap w-full">
          <h2 className="home-h2 m-0 text-ds-ink">{t('home.hiw.title')}</h2>
        </div>
        <ol className="fm-side-track">
          {[1, 2, 3].map(n => (
            <li key={n} data-on={beat === n - 1 || undefined}>
              <span className="fm-side-num" aria-hidden="true">{n}</span>
              <div>
                <h3 className="home-h2 m-0 text-ds-ink">{t(`home.hiw.s${n}t`)}</h3>
                <p className="home-lead mb-0 mt-3 text-ds-mute">{t(`home.hiw.s${n}d`)}</p>
              </div>
            </li>
          ))}
        </ol>
        <div className="ds-wrap w-full"><span className="fm-side-line" aria-hidden="true"><i /></span></div>
      </div>
    </section>
  );
}

const STAMP_BEATS = [0.3, 0.66];
export function PaymentStamp() {
  const { t } = useTranslation();
  const [ref, beat] = useScrollScene({ at: STAMP_BEATS });
  return (
    <section ref={ref} className="fm-pay" data-beat={beat}>
      <div className="fm-pay-stage ds-wrap">
        <div className="fm-pay-text">
          <h2 className="home-h2 m-0 text-ds-ink">{t('home.trust2.title')}</h2>
          <p className="fm-pay-sub home-lead mb-0 mt-4 text-ds-mute">{t('home.trust2.sub')}</p>
          <ol>
            {[1, 2, 3].map((n, i) => (
              <li key={n} data-on={beat === i || undefined}>
                <h3 className="home-h3 m-0">{t(`home.trust2.s${n}t`)}</h3>
                <div><p className="m-0">{t(`home.trust2.s${n}d`)}</p></div>
              </li>
            ))}
          </ol>
        </div>

        {/* An illustration: no amount, no date, no reference number. */}
        <div className="fm-slip-place">
          <div className="fm-slip">
            <p className="fm-slip-kind">{t('home.trust2.example')}</p>
            <p className="fm-slip-title">{t('home.trust2.card_title')}</p>
            <ul>
              {['D17', 'Flouci', t('footer.bank_transfer')].map((m, i) => (
                <li key={m} style={{ '--i': i }}>
                  <span>{m}</span>
                  <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M4 13l5 5L20 6" pathLength="1" /></svg>
                </li>
              ))}
            </ul>
            <p className="fm-slip-note">{t('home.trust2.reviewed')}</p>
            <span className="fm-stamp" aria-hidden="true">{t('home.trust2.verified')}</span>
          </div>
        </div>
      </div>
    </section>
  );
}
