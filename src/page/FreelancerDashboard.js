import { useCallback, useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../context/AuthContext';
import { useRealtimeChannel } from '../lib/useRealtimeChannel';
import useFreelancerOverview from '../hooks/useFreelancerOverview';
import { profileCompleteness } from '../utils/profileCompleteness';
import { firstWord } from '../utils/names';
import SEOHead from '../components/Seohead';
import Icon from '../components/ds/Icon';
import OverviewTab from '../components/freelancer/OverviewTab';
import MissionsTab from '../components/freelancer/MissionsTab';
import EarningsTab from '../components/freelancer/EarningsTab';
import ProfileTab from '../components/freelancer/ProfileTab';
import CoursesTab from '../components/freelancer/CoursesTab';
import OffersTab from '../components/freelancer/OffersTab';
import SettingsTab from '../components/freelancer/SettingsTab';

// The freelancer's workspace. Tabs are real links in the address (?tab=…) so a notification, an e-mail or the header menu
// can open any of them; the old names still work (dashboard → overview, find-projects → offers, gains → earnings).
const TABS = ['overview', 'missions', 'earnings', 'courses', 'offers', 'profile', 'settings'];
const ALIAS = { dashboard: 'overview', 'find-projects': 'offers', gains: 'earnings' };
const LABEL = {
  overview: 'fl.tab_overview', missions: 'fd.my_missions', earnings: 'nav.gains', courses: 'fd.my_courses',
  offers: 'fl.tab_offers', profile: 'My Profile', settings: 'Settings',
};

export default function FreelancerDashboard() {
  const { t, i18n } = useTranslation();
  const { user, updateUser } = useAuth();
  const [params, setParams] = useSearchParams();
  const overview = useFreelancerOverview(user?.email);

  // A kind of notification that changes what this screen shows: reload it when one arrives.
  useRealtimeChannel(user?.email, {
    new_notification: useCallback(payload => {
      const kind = payload?.kind || '';
      if (/^(proposal_accepted|proposal_rejected|payment_approved|project_payment)/.test(kind)) overview.reload();
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [overview.reload]),
  });

  const completeness = profileCompleteness(user);
  const requested = ALIAS[params.get('tab')] || params.get('tab');
  // Someone whose profile is not finished lands on the form (nobody can find them until it is); everyone else on the overview.
  const tab = TABS.includes(requested) ? requested : (completeness.complete ? 'overview' : 'profile');

  // On a phone the seven tabs scroll sideways inside their bar: bring the selected one into view (a link or a notification
  // can open "Paramètres", which would otherwise sit off screen).
  useEffect(() => {
    document.getElementById(`fl-tab-${tab}`)?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [tab]);

  if (!user) return null;

  function selectTab(next) {
    const p = new URLSearchParams(params);
    p.set('tab', next);
    setParams(p, { replace: true });
  }

  // Arrow keys move between tabs; "forward" follows the reading direction.
  function onTabKey(e) {
    const rtl = i18n.dir() === 'rtl';
    const forward = rtl ? 'ArrowLeft' : 'ArrowRight';
    const back = rtl ? 'ArrowRight' : 'ArrowLeft';
    if (e.key !== forward && e.key !== back && e.key !== 'Home' && e.key !== 'End') return;
    e.preventDefault();
    const i = TABS.indexOf(tab);
    const next = e.key === 'Home' ? 0 : e.key === 'End' ? TABS.length - 1 : (i + (e.key === forward ? 1 : -1) + TABS.length) % TABS.length;
    selectTab(TABS[next]);
    requestAnimationFrame(() => document.getElementById(`fl-tab-${TABS[next]}`)?.focus());
  }

  const hour = new Date().getHours();
  const greeting = hour < 12 ? t('dash.greet.morning') : hour < 18 ? t('dash.greet.afternoon') : t('dash.greet.evening');
  const firstName = firstWord(user.name) || t('dash.role.freelancer');
  const panel = { id: `fl-panel-${tab}`, role: 'tabpanel', 'aria-labelledby': `fl-tab-${tab}` };

  return (
    <div className="ds relative min-h-screen bg-ds-canvas pt-[66px] text-ds-ink">
      <SEOHead title={t('fl.tab_overview')} url="/dashboard" noIndex />
      <div className="ds-wrap pb-20 pt-8 md:pt-10">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <h1 className="m-0 min-w-0 text-h-md-m text-ds-ink md:text-h-md">
            {greeting}{i18n.language === 'ar' ? '،' : ','} <span className="text-ds-accent">{firstName}</span>
          </h1>
          <div className="flex min-w-0 flex-wrap gap-2">
            <Link to={`/profile/${encodeURIComponent(user.email)}`} className="ds-btn ds-btn-tonal">{t('fd.view_public_profile')}</Link>
            <Link to="/clients" className="ds-btn ds-btn-primary"><Icon name="search" size={18} />{t('fl.browse_projects')}</Link>
          </div>
        </header>

        <div role="tablist" aria-label={t('fl.tabs_label')} onKeyDown={onTabKey} className="ds-scroll-x mb-8 mt-6 gap-1 border-b border-ds-line">
          {TABS.map(key => {
            const active = tab === key;
            return (
              <button key={key} id={`fl-tab-${key}`} type="button" role="tab" aria-selected={active} aria-controls={`fl-panel-${key}`} tabIndex={active ? 0 : -1}
                onClick={() => selectTab(key)}
                className={`-mb-px min-h-11 flex-none whitespace-nowrap border-b-2 px-4 text-[14px] font-semibold transition-colors ${active ? 'border-ds-accent text-ds-ink' : 'border-transparent text-ds-mute hover:text-ds-ink'}`}>
                {t(LABEL[key])}
              </button>
            );
          })}
        </div>

        <div {...panel}>
          {tab === 'overview' && <OverviewTab user={user} updateUser={updateUser} overview={overview} completeness={completeness} />}
          {tab === 'missions' && <MissionsTab overview={overview} />}
          {tab === 'earnings' && <EarningsTab user={user} overview={overview} />}
          {tab === 'courses'  && <CoursesTab user={user} />}
          {tab === 'offers'   && <OffersTab user={user} />}
          {tab === 'profile'  && <ProfileTab user={user} updateUser={updateUser} />}
          {tab === 'settings' && <SettingsTab user={user} />}
        </div>
      </div>
    </div>
  );
}
