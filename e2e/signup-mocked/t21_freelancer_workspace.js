// The freelancer workspace in a real browser, API mocked (nothing can reach a real server).
//   • overview, missions, earnings, profile, offers, settings: real figures, the "can I work yet?" logic, no placeholder price
//   • availability saved at once; profile save contract; keyboard tabs
//   • desktop / tablet / phone: no sideways scroll, tap targets; Arabic right-to-left; light and dark; WCAG AA contrast
const { launch, createReport, openApp, OUT } = require('./harness');
const { collect } = require('./contrast');
const path = require('path');

const ME = {
  email: 'nour.f@example.com', name: 'Nour Khelifi', role: 'freelancer', region: 'Sfax', photo: 'https://res.cloudinary.com/demo/image/upload/sample.jpg',
  title: 'UI designer', bio: 'I design calm interfaces.', portfolio_url: 'https://nour.example.com', skills: 'Figma, UI',
  cinStatus: 'approved', cinVerified: true, isAdmin: false, portfolio: [], availability: 'available', registeredAt: '2026-09-01T10:00:00Z',
};
const AMEL = { email: 'amel@example.com', name: 'Amel Trabelsi', role: 'client' };
const seed = u => `localStorage.setItem('fm_user', ${JSON.stringify(JSON.stringify(u))});`;
const ago = d => new Date(Date.now() - d * 86400000).toISOString();
const row = u => ({ email: u.email, name: u.name, role: u.role, cin_status: 'approved', cin_verified: true, registered_at: u.registeredAt || ago(200), region: u.region, photo: u.photo, bio: u.bio, title: u.title, skills: u.skills, portfolio_url: u.portfolio_url, availability: u.availability });
const key = encodeURIComponent(ME.email);

const MISSIONS = [
  { id: 11, title: 'Bakery logo', status: 'in_progress', client_email: AMEL.email, freelancer_email: ME.email, budget: '300', created_at: ago(5), accepted_at: ago(4) },
  { id: 12, title: 'Online shop', status: 'in_progress', client_email: AMEL.email, freelancer_email: ME.email, budget: '1500', created_at: ago(9), accepted_at: ago(8) },
  { id: 14, title: 'Translate the catalogue', status: 'in_progress', client_email: AMEL.email, freelancer_email: ME.email, budget: '', created_at: ago(12), accepted_at: ago(11) },
  { id: 13, title: 'Business cards', status: 'completed', client_email: AMEL.email, freelancer_email: ME.email, budget: '500', payment_status: 'termine', created_at: ago(40), accepted_at: ago(39) },
];
const PAYMENTS = { 11: [], 12: [{ status: 'approved' }], 14: [{ status: 'pending' }] };
const PROPOSALS = [
  { id: 1, status: 'pending', project_title: 'Mobile app prototype', project_budget: '2000', price: 1, delivery_days: 10, created_at: ago(1) },
  { id: 2, status: 'rejected', project_title: 'Photo retouching', project_budget: '', price: 1, delivery_days: 5, created_at: ago(6) },
];

function wire(mock, over = {}) {
  const st = { patchStatus: 200, availability: 'available', ...over };
  mock.on('GET', new RegExp(`^/api/projects/assigned/${key}$`), () => ({ status: 200, json: st.missions || MISSIONS }));
  mock.on('GET', /^\/api\/proposals\/mine/, () => ({ status: 200, json: st.proposals || PROPOSALS }));
  mock.on('GET', new RegExp(`^/api/messages/conversations/${key}$`), () => ({ status: 200, json: [
    { other_email: AMEL.email, last_message: 'Hello, can we start?', created_at: ago(0), is_read: false, sender_email: AMEL.email, user_name: AMEL.name, user_photo: null, unread_count: '2' }] }));
  mock.on('GET', /^\/api\/wallets\/me/, () => ({ status: 200, json: { balance: 470, currency: 'TND' } }));
  mock.on('GET', /^\/api\/wallets\/transactions/, () => ({ status: 200, json: [{ id: 1, order_id: 'PROJ-13', direction: 'incoming', amount: '470.00', created_at: ago(30) }] }));
  mock.on('GET', /^\/api\/project-payments\/project\/(\d+)$/, (b, p) => ({ status: 200, json: PAYMENTS[+p.split('/').pop()] || [] }));
  mock.on('GET', new RegExp(`^/api/projects/${key}$`), () => ({ status: 200, json: [] }));
  mock.on('GET', /^\/api\/users(\/public)?$/, () => ({ status: 200, json: [row(st.me || ME), row(AMEL)] }));   // the accounts list must agree with the signed-in session
  mock.on('PATCH', /^\/api\/users\/[^/]+$/, () => (st.patchStatus === 200 ? { status: 200, json: { success: true } } : { status: st.patchStatus, json: { error: 'x' } }));
  return st;
}
const ready = page => page.waitForSelector('#fl-panel-overview h2', { timeout: 30000 });
const overflow = page => page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: innerWidth }));
const settle = (page, ms = 500) => page.waitForTimeout(ms);
const waitAccounts = async (mock, page) => { for (let i = 0; i < 60 && mock.callsTo(/^\/api\/users(\/public)?$/).length === 0; i++) await page.waitForTimeout(250); await page.waitForTimeout(400); };

(async () => {
  const R = createReport('Freelancer workspace');
  const all = [];

  // ── 1. Overview, desktop, French, light ─────────────────────────────────────────────────────
  R.section('Overview (desktop, French, light)');
  {
    const env = await launch({ lang: 'fr', theme: 'light', init: seed(ME) });
    const { page, mock, issues } = env; all.push(issues);
    wire(mock);
    await openApp(page, '/dashboard?tab=overview');
    await ready(page);
    await page.waitForFunction(() => document.querySelectorAll('#fl-panel-overview ol[aria-label]').length >= 3, null, { timeout: 20000 });
    const text = await page.locator('body').innerText();
    const figs = await page.locator('#fl-panel-overview section[aria-label] > div > div').evaluateAll(els => els.map(e => e.innerText.replace(/\s+/g, ' ').trim()));
    R.eq('missions in progress = 3', figs[0], '3 Missions actives');
    R.eq('applications pending = 1 (a refused one is not pending)', figs[1], '1 Candidatures en attente');
    R.eq('unread messages = 2', figs[2], '2 Messages non lus');
    R.check('the wallet balance is the real one', /470\.00 TND/.test(figs[3]), figs[3]);
    R.check('no "coming soon" placeholder and no fake earnings tile', !/Bientôt disponible|coming soon/i.test(text));

    const todo = await page.locator('#fl-panel-overview section').nth(2).locator('li a').evaluateAll(els => els.map(a => ({ href: a.getAttribute('href'), text: a.innerText.replace(/\s+/g, ' ').trim() })));
    R.check('"you can work on Online shop" is listed first (its client payment is verified)', /Online shop/.test(todo[0] && todo[0].text) && todo[0].href === '/dashboard?tab=missions', todo);
    R.check('missions whose payment is not verified are NOT offered as work to do', !todo.some(t => /Bakery logo|Translate/.test(t.text)), todo);

    const rowOf = title => page.locator('#fl-panel-overview ul li', { hasText: title }).filter({ has: page.locator('h3') }).first();
    const cur = async title => (await rowOf(title).locator('li[aria-current="step"]').innerText()).replace(/\s+/g, ' ').trim();
    R.check('no client payment yet → current step is "Paiement du client vérifié"', /Paiement du client vérifié/.test(await cur('Bakery logo')));
    R.check('payment verified → current step is "Terminée" (work can start)', /Terminée/.test(await cur('Online shop')));
    R.check('proof under review → still waiting on the payment step', /Paiement du client vérifié/.test(await cur('Translate the catalogue')));
    R.check('each stage says what it means', /En attente du paiement du client/.test(await rowOf('Bakery logo').innerText()) && /vous pouvez travailler/.test(await rowOf('Online shop').innerText()) && /notre équipe la vérifie/.test(await rowOf('Translate the catalogue').innerText()));
    R.check('a mission without a budget says so', /Pas de budget/.test(await rowOf('Translate the catalogue').innerText()));
    R.check('a completed mission shows what was credited, with no rail', /\+470\.00 TND/.test(await rowOf('Business cards').innerText()) && await rowOf('Business cards').locator('ol').count() === 0);
    R.check('the client is a first name only', /Amel/.test(text) && !/Trabelsi/.test(text));
    R.check('no emoji and no decorative circles', !/[\u{1F300}-\u{1FAFF}]/u.test(text) && (await page.locator('[style*="Blob"], [style*="blob"]').count()) === 0);

    // availability: saved at once, announced, and the exact request
    await waitAccounts(mock, page);
    const group = page.getByRole('group', { name: 'Disponibilité' });
    R.check('availability starts as "Disponible"', await group.getByRole('radio', { name: 'Disponible', exact: true }).isChecked());
    await group.getByText('Occupé').click();
    await page.getByText('Enregistré').waitFor({ timeout: 5000 });
    const patches = mock.callsTo(/^\/api\/users\/[^/]+$/, 'PATCH');
    R.check('choosing "Occupé" sends exactly { availability: "busy" }', patches.length === 1 && JSON.stringify(patches[0].body) === '{"availability":"busy"}', patches.map(p => p.body));
    R.check('…and says "Enregistré" in a live region', (await page.locator('[role=status]', { hasText: 'Enregistré' }).count()) === 1);

    // keyboard: arrow keys move between tabs and the address follows
    await page.locator('#fl-tab-overview').focus();
    await page.keyboard.press('ArrowRight');
    await page.waitForSelector('#fl-panel-missions', { timeout: 5000 });
    R.check('ArrowRight moves to "Mes Missions", focuses it and puts it in the address', /tab=missions/.test(page.url()) && (await page.evaluate(() => document.activeElement.id)) === 'fl-tab-missions');
    await page.keyboard.press('End');
    await page.waitForSelector('#fl-panel-settings', { timeout: 5000 });
    R.check('End jumps to the last tab', (await page.evaluate(() => document.activeElement.id)) === 'fl-tab-settings');

    await page.goto(`http://localhost:3200/dashboard?tab=overview`, { waitUntil: 'domcontentloaded' });
    await ready(page);
    await page.waitForFunction(() => document.querySelectorAll('#fl-panel-overview ol[aria-label]').length >= 3, null, { timeout: 20000 });
    await page.screenshot({ path: path.join(OUT, 'freelancer_overview_fr_light.png'), fullPage: true });
    await env.close();
  }

  // ── 2. Missions, earnings, offers, settings, profile ─────────────────────────────────────────
  R.section('Missions, earnings, offers, settings, profile (French)');
  {
    const env = await launch({ lang: 'fr', theme: 'light', init: seed(ME) });
    const { page, mock, issues } = env; all.push(issues);
    wire(mock);

    await openApp(page, '/dashboard?tab=missions');
    await page.waitForSelector('#fl-panel-missions h2', { timeout: 30000 });
    await page.waitForFunction(() => /Mobile app prototype/.test(document.body.innerText), null, { timeout: 15000 });
    const apps = await page.locator('#fl-panel-missions section').last().innerText();
    R.check('applications show the client\'s budget "2 000 TND", never the placeholder "1 TND"', /2\s?000 TND/.test(apps) && !/\b1 TND\b/.test(apps), apps.slice(0, 200));
    R.check('a refused application is labelled', /Refusée/.test(apps) && /Pas de budget/.test(apps));
    await page.getByRole('button', { name: 'Terminées' }).click();
    R.check('the "Terminées" filter keeps only completed missions', await page.locator('#fl-panel-missions h3', { hasText: 'Bakery logo' }).count() === 0 && await page.locator('#fl-panel-missions h3', { hasText: 'Business cards' }).count() === 1);
    R.eq('the filter state is announced (aria-pressed)', await page.getByRole('button', { name: 'Terminées' }).getAttribute('aria-pressed'), 'true');
    await page.screenshot({ path: path.join(OUT, 'freelancer_missions_fr_light.png'), fullPage: true });

    await page.goto('http://localhost:3200/dashboard?tab=earnings', { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#fl-panel-earnings h2', { timeout: 30000 });
    await page.waitForFunction(() => /470\.00 TND/.test(document.body.innerText), null, { timeout: 15000 });
    const earn = await page.locator('#fl-panel-earnings').innerText();
    R.check('balance, total earned and the transaction count are the wallet\'s', /470\.00 TND/.test(earn) && /Total gagné/.test(earn));
    R.check('a paid mission shows the credited amount (net of commission) as confirmed', /\+470\.00 TND/.test(earn) && /Gain confirmé/.test(earn));
    R.check('unpaid work shows the client\'s budget, labelled, not as a gain', /Budget du client/.test(earn) && !/\+300/.test(earn));
    R.check('names are first words only', !/Trabelsi/.test(earn));
    await page.screenshot({ path: path.join(OUT, 'freelancer_earnings_fr_light.png'), fullPage: true });

    await page.goto('http://localhost:3200/dashboard?tab=offers', { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#fl-panel-offers h2', { timeout: 30000 });
    R.check('the offers tab says offers are not shown publicly yet', /pas encore affichées dans l'annuaire public/.test(await page.locator('#fl-panel-offers').innerText()));
    await page.getByRole('button', { name: /Nouveau projet/ }).click();
    R.check('the offer form has real labels', await page.getByLabel(/Titre de l'offre/).count() === 1 && await page.getByLabel(/Description de vos services/).count() === 1 && await page.getByLabel(/Mon niveau d'expérience/).count() === 1);

    await page.goto('http://localhost:3200/dashboard?tab=settings', { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#fl-panel-settings h2', { timeout: 30000 });
    const sText = await page.locator('#fl-panel-settings').innerText();
    R.check('settings show the first name only, and the identity status', /Nour/.test(sText) && !/Khelifi/.test(sText) && /Vérifié/.test(sText));
    await page.getByRole('button', { name: 'Se déconnecter' }).first().click();
    await page.waitForSelector('[role=dialog]', { timeout: 5000 });
    R.check('signing out opens a real dialog with "Annuler" focused', /Annuler/.test(await page.evaluate(() => document.activeElement.textContent)));
    await page.keyboard.press('Escape');
    await settle(page, 300);
    R.check('Escape closes it and the session is untouched', await page.locator('[role=dialog]').count() === 0);

    await page.goto('http://localhost:3200/dashboard?tab=profile', { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#fl-panel-profile', { timeout: 30000 });
    R.check('the profile form fields have real labels', await page.locator('label[for="fl-title"]').count() === 1 && await page.locator('label[for="fl-region"]').count() === 1 && await page.locator('label[for="fl-bio"]').count() === 1 && await page.locator('label[for="fl-skills"]').count() === 1);
    await page.screenshot({ path: path.join(OUT, 'freelancer_profile_fr_light.png'), fullPage: true });
    await env.close();
  }

  // ── 3. Contrast, light and dark, each tab ────────────────────────────────────────────────────
  for (const theme of ['light', 'dark']) {
    R.section(`WCAG AA contrast, every tab (${theme})`);
    const env = await launch({ lang: 'fr', theme, init: seed(ME) });
    const { page, mock, issues } = env; all.push(issues);
    wire(mock);
    for (const tab of ['overview', 'missions', 'earnings', 'offers', 'profile', 'settings']) {
      await page.goto(`http://localhost:3200/dashboard?tab=${tab}`, { waitUntil: 'domcontentloaded' });
      await page.waitForSelector(`#fl-panel-${tab}`, { timeout: 30000 });
      await page.waitForTimeout(tab === 'overview' || tab === 'missions' ? 2500 : 1200);
      const rows = await page.evaluate(collect, `#fl-panel-${tab}`);
      const bad = rows.filter(r => r.ratio < r.need && !r.brand);
      R.check(`${tab}: ${rows.length} text items, none below AA`, bad.length === 0, bad.map(b => `${b.text} ${b.ratio}<${b.need} ${b.cls}`));
    }
    await env.close();
  }

  // ── 4. Desktop / tablet / phone ──────────────────────────────────────────────────────────────
  for (const [name, viewport, theme] of [['tablet-portrait', { width: 820, height: 1180 }, 'light'], ['tablet-landscape', { width: 1024, height: 768 }, 'light'], ['phone', { width: 390, height: 844 }, 'dark']]) {
    R.section(`${name} ${viewport.width}×${viewport.height}`);
    const env = await launch({ lang: 'fr', theme, viewport, dpr: name === 'phone' ? 2 : 1, init: seed(ME) });
    const { page, mock, issues } = env; all.push(issues);
    wire(mock);
    for (const tab of ['overview', 'missions', 'earnings', 'offers', 'profile', 'settings', 'courses']) {
      await page.goto(`http://localhost:3200/dashboard?tab=${tab}`, { waitUntil: 'domcontentloaded' });
      await page.waitForSelector(`#fl-panel-${tab}`, { timeout: 30000 });
      await page.waitForTimeout(tab === 'overview' || tab === 'missions' ? 2500 : 1000);
      const o = await overflow(page);
      R.check(`${tab}: no sideways scroll`, o.sw <= o.iw, o);
      if (tab === 'overview' || tab === 'missions' || tab === 'earnings' || tab === 'profile') await page.screenshot({ path: path.join(OUT, `freelancer_${tab}_${name}.png`), fullPage: true });
    }
    if (name === 'phone') {
      await page.goto('http://localhost:3200/dashboard?tab=overview', { waitUntil: 'domcontentloaded' });
      await ready(page);
      await page.waitForTimeout(2500);
      const small = await page.evaluate(() => [...document.querySelectorAll('#fl-panel-overview a, #fl-panel-overview button, #fl-panel-overview input, [role=tab]')]
        .filter(e => e.getBoundingClientRect().width > 0 && getComputedStyle(e).visibility !== 'hidden' && !e.classList.contains('sr-only'))   // the visually hidden radios: their 40 px label is the target
        .map(e => ({ t: (e.getAttribute('aria-label') || e.innerText || e.value || '').trim().slice(0, 24), h: Math.round(e.getBoundingClientRect().height) })).filter(x => x.h < 32));
      R.check('overview: every link, button and tab is at least 32 px tall', small.length === 0, small);
      const tabs = await page.evaluate(() => { const l = document.querySelector('[role=tablist]'); return { scrolls: l.scrollWidth > l.clientWidth, overflowX: getComputedStyle(l).overflowX }; });
      R.check('the seven tabs scroll sideways inside their own bar (the page does not)', tabs.scrolls && /auto|scroll/.test(tabs.overflowX), tabs);
    }
    await env.close();
  }

  // ── 5. Arabic, right to left ─────────────────────────────────────────────────────────────────
  R.section('Arabic (RTL)');
  {
    const env = await launch({ lang: 'ar', theme: 'light', init: seed(ME) });
    const { page, mock, issues } = env; all.push(issues);
    wire(mock);
    await openApp(page, '/dashboard?tab=overview');
    await ready(page);
    await page.waitForFunction(() => document.querySelectorAll('#fl-panel-overview ol[aria-label]').length >= 3, null, { timeout: 20000 });
    const text = await page.locator('body').innerText();
    R.eq('right to left', await page.evaluate(() => document.documentElement.dir), 'rtl');
    R.check('tabs, figures and sections are in Arabic, no French', /نظرة عامة/.test(text) && /مهامك/.test(text) && /التوفر/.test(text) && !/Disponibilité|Vos missions|À traiter|Paiement du client/.test(text), text.slice(0, 300));
    const xs = await page.locator('#fl-panel-overview ul li', { hasText: 'Bakery logo' }).filter({ has: page.locator('h3') }).first().locator('ol li').evaluateAll(els => els.map(e => Math.round(e.getBoundingClientRect().left)));
    R.check('the mission rail runs right to left', xs.every((x, i) => i === 0 || x < xs[i - 1]), xs);
    const budget = await page.locator('#fl-panel-overview span[dir="ltr"]', { hasText: /300/ }).first().evaluate(e => ({ text: e.textContent.trim(), dir: getComputedStyle(e).direction })).catch(() => null);
    R.check('a budget keeps its left-to-right order ("300 TND")', budget && budget.dir === 'ltr' && /^300 TND$/.test(budget.text), budget);
    R.check('the plural to-do text is Arabic', /2 رسالة غير مقروءة/.test(text), text.slice(0, 400));
    const o = await overflow(page);
    R.check('no sideways scroll', o.sw <= o.iw, o);
    await page.screenshot({ path: path.join(OUT, 'freelancer_overview_ar_light.png'), fullPage: true });
    for (const tab of ['missions', 'earnings', 'profile', 'settings', 'offers']) {
      await page.goto(`http://localhost:3200/dashboard?tab=${tab}`, { waitUntil: 'domcontentloaded' });
      await page.waitForSelector(`#fl-panel-${tab}`, { timeout: 30000 });
      await page.waitForTimeout(1500);
      const body = await page.locator(`#fl-panel-${tab}`).innerText();
      R.check(`${tab}: no French left`, !/Mes Missions|Mes Propositions|Historique|Solde disponible|Titre professionnel|Informations du compte|Changer le mot de passe|Nouveau projet|Aucun|Chargement|Se déconnecter/.test(body), body.match(/.{0,25}(Mes Missions|Mes Propositions|Historique|Solde disponible|Titre professionnel|Informations du compte|Changer le mot de passe|Nouveau projet|Aucun|Chargement|Se déconnecter).{0,25}/)?.[0]);
    }
    await env.close();
  }

  // ── 6. A refused save and an unfinished profile ──────────────────────────────────────────────
  R.section('Refusals');
  {
    const env = await launch({ lang: 'en', theme: 'light', init: seed({ ...ME, bio: '', skills: '' }) });
    const { page, mock, issues } = env; all.push(issues);
    wire(mock, { me: { ...ME, bio: '', skills: '' } });
    await openApp(page, '/dashboard');
    await page.waitForSelector('#fl-panel-profile', { timeout: 30000 });
    R.check('an unfinished profile opens on the form (English: "My Profile" selected)', await page.getByRole('tab', { name: /My Profile/, selected: true }).count() === 1);
    await page.getByRole('button', { name: /Save profile/i }).click();
    await settle(page, 400);
    R.check('saving with nothing filled in sends nothing and says there is nothing new to save', mock.callsTo(/^\/api\/users\/[^/]+$/, 'PATCH').length === 0 && (await page.locator('[role=status]').filter({ hasText: /nothing new to save/i }).count()) >= 1);
    await env.close();

    const e2 = await launch({ lang: 'fr', theme: 'light', init: seed(ME) });
    all.push(e2.issues);
    wire(e2.mock, { patchStatus: 500 });
    await openApp(e2.page, '/dashboard?tab=overview');
    await ready(e2.page);
    await waitAccounts(e2.mock, e2.page);
    await e2.page.getByRole('group', { name: 'Disponibilité' }).getByText('Indisponible').click();
    await e2.page.getByText(/Impossible de modifier votre disponibilité/).waitFor({ timeout: 6000 });
    R.check('a refused availability change is put back and explained', await e2.page.getByRole('group', { name: 'Disponibilité' }).getByRole('radio', { name: 'Disponible', exact: true }).isChecked());
    await e2.close();
  }

  // Two messages are expected here and explained: requests cancelled when the test navigates mid-load, and the app logging the
  // refusal this script deliberately forces ("updateUser failed"). Anything else is a real error.
  const real = all.flat().filter(m => !/fetchAccounts error: TypeError: Failed to fetch|updateUser failed/.test(m));
  R.check('no console errors or uncaught exceptions anywhere (except the two expected ones)', real.length === 0, real);
  R.done();
})().catch(e => { console.error(e); process.exit(1); });
