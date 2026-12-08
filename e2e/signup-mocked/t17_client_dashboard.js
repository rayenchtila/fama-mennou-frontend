// Client dashboard (overview + profile tabs). The API is mocked; nothing here can reach a real server.
//   • every stage of a project's life is on screen at once and the figures / to-do list / rail agree with it
//   • empty, error → retry, pending (read-only) client
//   • phone width (no sideways scroll, step counter instead of five labels), Arabic (RTL order), dark theme
//   • keyboard: arrow keys move between the two tabs; the profile tab still saves through the same call
//   • WCAG contrast of every text item, light and dark
const { launch, createReport, openApp, OUT } = require('./harness');
const { collect } = require('./contrast');
const path = require('path');

const ME = {
  email: 'sami.client@example.com', name: 'Sami Ben Ali', role: 'client', region: 'Tunis', bio: 'We run a small shop.',
  photo: 'https://res.cloudinary.com/demo/image/upload/sample.jpg', cinStatus: 'approved', cinVerified: true, isAdmin: false,
  skills: null, portfolio: [], availability: 'available', registeredAt: '2026-09-01T10:00:00Z',
};
const seed = user => `localStorage.setItem('fm_user', ${JSON.stringify(JSON.stringify(user))});`;
const ago = d => new Date(Date.now() - d * 86400000).toISOString();

const PROJECTS = [
  { id: 101, title: 'Logo for a bakery',          status: 'open',        freelancer_email: null,        budget: '300',       created_at: ago(1)  },
  { id: 102, title: 'Online shop on Shopify',     status: 'open',        freelancer_email: null,        budget: '1500',      created_at: ago(2)  },
  { id: 103, title: 'Mobile app prototype',       status: 'in_progress', freelancer_email: 'f1@x.tn',   budget: '2000',      created_at: ago(5)  },
  { id: 104, title: 'Product photos',             status: 'in_progress', freelancer_email: 'f2@x.tn',   budget: '450',       created_at: ago(6)  },
  { id: 105, title: 'Monthly bookkeeping',        status: 'in_progress', freelancer_email: 'f3@x.tn',   budget: '800',       created_at: ago(9)  },
  { id: 106, title: 'Translate the catalogue',    status: 'in_progress', freelancer_email: 'f4@x.tn',   budget: '',          created_at: ago(11) },
  { id: 107, title: 'Business cards',             status: 'completed',   freelancer_email: 'f5@x.tn',   budget: '120',       created_at: ago(40) },
];
const PROPOSALS = {
  101: [],
  102: [{ id: 1, status: 'pending' }, { id: 2, status: 'pending' }, { id: 2, status: 'pending' }],   // a repeated id must not count twice
  103: [{ id: 3, status: 'accepted' }, { id: 4, status: 'rejected' }],
  104: [{ id: 5, status: 'accepted' }],
  105: [{ id: 6, status: 'accepted' }],
  106: [{ id: 7, status: 'accepted' }],
};
const PAYMENTS = { 103: [], 104: [{ status: 'rejected', rejection_reason: 'Blurry' }], 105: [{ status: 'approved' }], 106: [{ status: 'pending' }] };
const CONVERSATIONS = [
  { other_email: 'f1@x.tn', last_message: 'Hello, I sent the first draft', created_at: ago(0), is_read: false, sender_email: 'f1@x.tn', user_name: 'Nour Khelifi', user_photo: null, unread_count: '2' },
  { other_email: 'support@x.tn', last_message: 'Your payment was received', created_at: ago(3), is_read: true, sender_email: 'support@x.tn', user_name: null, user_photo: null, unread_count: '0' },
];

function wire(mock, over = {}) {
  const data = { projects: PROJECTS, projectsStatus: 200, conversations: CONVERSATIONS, ...over };
  mock.on('GET', /^\/api\/projects\/[^/]+$/, () => (data.projectsStatus === 200 ? { status: 200, json: data.projects } : { status: data.projectsStatus, json: { error: 'x' } }));
  mock.on('GET', /^\/api\/proposals\/project\/(\d+)$/, (b, p) => ({ status: 200, json: PROPOSALS[+p.split('/').pop()] || [] }));
  mock.on('GET', /^\/api\/project-payments\/project\/(\d+)$/, (b, p) => ({ status: 200, json: PAYMENTS[+p.split('/').pop()] || [] }));
  mock.on('GET', /^\/api\/messages\/conversations\/[^/]+$/, () => ({ status: 200, json: data.conversations }));
  // the accounts list the app keeps (updateUser looks the signed-in person up in it)
  const row = { email: ME.email, name: ME.name, role: 'client', region: ME.region, bio: ME.bio, photo: ME.photo, cin_status: 'approved', cin_verified: true, registered_at: ME.registeredAt };
  mock.on('GET', /^\/api\/users(\/public)?$/, () => ({ status: 200, json: [row] }));
  return data;
}

const body = page => page.locator('body').innerText();
const projectRow = (page, title) => page.locator('#cd-panel-overview section').nth(2).locator('> ul > li', { hasText: title }).first();
const overviewReady = page => page.waitForSelector('#cd-panel-overview h2', { timeout: 30000 });

(async () => {
  const R = createReport('Client dashboard');
  const all = [];

  // ── 1. Every stage, desktop, French, light ───────────────────────────────────────────────────
  R.section('Every stage at once (desktop, French, light)');
  {
    const env = await launch({ lang: 'fr', theme: 'light', init: seed(ME) });
    const { page, mock, issues } = env; all.push(issues);
    wire(mock);
    await openApp(page, '/dashboard');
    await overviewReady(page);
    await page.waitForFunction(() => document.querySelectorAll('#cd-panel-overview ol[aria-label]').length >= 4, null, { timeout: 15000 });
    const text = await body(page);

    R.check('greets by the first word of the name only', /Sami/.test(await page.locator('h1').innerText()) && !/Ben Ali/.test(text));
    const figs = await page.locator('#cd-panel-overview section[aria-label] > div > div').evaluateAll(els => els.map(e => e.innerText.replace(/\s+/g, ' ').trim()));
    R.eq('open projects = 2', figs[0], '2 Projets ouverts');
    R.eq('applications to review = 2 (a repeated proposal id counts once)', figs[1], '2 Candidatures à examiner');
    R.eq('in progress = 4', figs[2], '4 Projets en cours');
    R.eq('unread messages = 2 (a string count from Postgres)', figs[3], '2 Messages non lus');

    const todo = await page.locator('#cd-panel-overview section').nth(1).locator('li a').evaluateAll(els => els.map(a => ({ href: a.getAttribute('href'), text: a.innerText.replace(/\s+/g, ' ').trim() })));
    R.eq('the to-do list has four items, most urgent first', todo.map(t => t.href), ['/projects?project=104', '/projects?project=103', '/projects?project=102', '/messages']);
    R.check('…a refused proof, then a missing proof, then applications, then messages',
      /refusée/.test(todo[0].text) && /Envoyez la preuve/.test(todo[1].text) && /2 candidatures à examiner/.test(todo[2].text) && /2 messages non lus/.test(todo[3].text), todo);
    R.check('a proof waiting for the team and a verified one create no to-do item', !todo.some(t => /106|105/.test(t.href)));

    const stageOf = async id => projectRow(page, PROJECTS.find(p => p.id === id).title);
    const railOf = async id => (await stageOf(id)).locator('ol[aria-label]');
    const cur = async id => (await (await railOf(id)).locator('li[aria-current="step"]').innerText()).replace(/\s+/g, ' ').trim();
    R.check('new project → "Candidatures" is the current step', /Candidatures/.test(await cur(101)));
    R.check('applications waiting → "Candidatures" is the current step', /Candidatures/.test(await cur(102)));
    R.check('freelancer chosen, no proof → "Paiement vérifié" is the current step', /Paiement vérifié/.test(await cur(103)));
    R.check('refused proof → still on "Paiement vérifié"', /Paiement vérifié/.test(await cur(104)));
    R.check('verified payment → last step "Terminé" is current', /Terminé/.test(await cur(105)));
    const doneSteps = async id => (await railOf(id)).locator('li').evaluateAll(els => els.map(e => e.querySelector('.sr-only')?.textContent));
    R.eq('verified payment → four steps done', (await doneSteps(105)).slice(0, 4), ['terminé', 'terminé', 'terminé', 'terminé']);
    R.check('only the verified-payment step carries the verified glow', (await (await railOf(105)).locator('.ds-verified').count()) === 1 && (await (await railOf(103)).locator('.ds-verified').count()) === 0);
    const nextOf = async id => (await stageOf(id)).innerText();
    R.check('next-step text says what to do for each stage',
      /candidatures de freelancers/.test(await nextOf(101)) && /Examinez les candidatures/.test(await nextOf(102)) && /D17, Flouci ou virement RIB/.test(await nextOf(103))
      && /refusé votre preuve/.test(await nextOf(104)) && /peut travailler/.test(await nextOf(105)) && /notre équipe la vérifie/.test(await nextOf(106)));
    R.check('a project without a budget says so; others show it', /Budget non précisé/.test(await nextOf(106)) && /2\s?000 TND/.test(await nextOf(103)));

    R.check('a completed project is listed compactly with no rail', await page.locator('#cd-panel-overview a', { hasText: 'Business cards' }).count() === 1
      && await projectRow(page, 'Business cards').locator('ol').count() === 0);
    R.check('conversations: name is the first word, unread badge shown', /Nour/.test(text) && !/Khelifi/.test(text) && await page.locator('aside [aria-label="2 messages non lus"]').count() === 1);
    R.check('a conversation with no name falls back to the platform name', /FamaMennou/.test(await page.locator('aside').innerText()));
    R.check('no emoji and no decorative blobs', !/[\u{1F300}-\u{1FAFF}]/u.test(text) && (await page.locator('[style*="Blob"], [style*="blob"]').count()) === 0);
    R.check('the publish button is there for an approved client', await page.getByRole('link', { name: 'Publier un projet' }).count() >= 1);

    // keyboard: arrow keys move between tabs
    await page.locator('#cd-tab-overview').focus();
    await page.keyboard.press('ArrowRight');
    await page.waitForSelector('#cd-panel-profile', { timeout: 5000 });
    const focused = await page.waitForFunction(() => document.activeElement && document.activeElement.id === 'cd-tab-profile', null, { timeout: 3000 }).then(() => true, () => false);
    R.check('ArrowRight moves to the Profile tab, focuses it, and puts it in the address', focused && /tab=profile/.test(page.url()), page.url());
    R.eq('the selected tab is announced', await page.locator('#cd-tab-profile').getAttribute('aria-selected'), 'true');
    const labels = await page.evaluate(() => ['cd-name', 'cd-region', 'cd-bio'].map(id => (document.querySelector(`label[for="${id}"]`) || {}).textContent));
    R.check('the profile form fields have real <label>s', labels[0] === 'Nom complet' && labels[1] === 'Région' && labels[2] === 'Courte bio', labels);
    // updateUser looks the person up in the accounts list the app loads after the token refresh (two refusals in this mock,
    // 1.5 s apart) — wait until that list has been requested and answered before saving.
    await page.waitForFunction(() => true);
    for (let i = 0; i < 60 && mock.callsTo(/^\/api\/users(\/public)?$/).length === 0; i++) await page.waitForTimeout(250);
    await page.waitForTimeout(400);
    // Only what changed is sent: an untouched form sends nothing (and says so); an edited bio sends just the bio.
    await page.getByRole('button', { name: 'Sauvegarder le profil' }).click();
    await page.waitForTimeout(500);
    R.eq('saving with no change sends nothing, and says so', [mock.callsTo(/^\/api\/users\/[^/]+$/, 'PATCH').length, await page.locator('[role=status]').filter({ hasText: /Aucune modification/ }).count()], [0, 1]);
    await page.locator('#cd-bio').fill('Nouvelle bio du client.');
    await page.getByRole('button', { name: 'Sauvegarder le profil' }).click();
    await page.waitForTimeout(800);
    const patches = mock.callsTo(/^\/api\/users\/[^/]+$/, 'PATCH');
    R.eq('saving an edit sends one PATCH', patches.length, 1);
    R.eq('…carrying only the field that changed (the bio)', patches[0] && Object.keys(patches[0].body).filter(k => ['name', 'bio', 'region'].includes(k)), ['bio']);
    await page.goto(page.url().replace(/\/dashboard.*/, '/dashboard?tab=profile'), { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#cd-panel-profile', { timeout: 20000 });
    R.check('/dashboard?tab=profile (linked from the public profile) opens the profile tab directly', true);

    await page.screenshot({ path: path.join(OUT, 'client_dashboard_profile_fr_light.png'), fullPage: true });
    await env.close();
  }

  // ── 2. Contrast, light and dark ──────────────────────────────────────────────────────────────
  for (const theme of ['light', 'dark']) {
    R.section(`WCAG AA contrast, overview (${theme})`);
    const env = await launch({ lang: 'fr', theme, init: seed(ME) });
    const { page, mock, issues } = env; all.push(issues);
    wire(mock);
    await openApp(page, '/dashboard');
    await overviewReady(page);
    await page.waitForFunction(() => document.querySelectorAll('#cd-panel-overview ol[aria-label]').length >= 4, null, { timeout: 15000 });
    await page.screenshot({ path: path.join(OUT, `client_dashboard_overview_fr_${theme}.png`), fullPage: true });
    const rows = await page.evaluate(collect, '#cd-panel-overview');
    const bad = rows.filter(r => r.ratio < r.need && !r.brand);
    R.check(`${rows.length} text items, none below AA`, bad.length === 0, bad.map(b => `${b.text} (${b.ratio} < ${b.need}) ${b.cls}`));
    await env.close();
  }

  // ── 3. Empty, error → retry, pending client ──────────────────────────────────────────────────
  R.section('Empty account, server error then retry, pending client');
  {
    const env = await launch({ lang: 'fr', theme: 'light', init: seed(ME) });
    const { page, mock, issues } = env; all.push(issues);
    const data = wire(mock, { projects: [], conversations: [] });
    await openApp(page, '/dashboard');
    await overviewReady(page);
    let text = await body(page);
    R.check('no projects → says so and offers the publish button', /Vous n'avez pas encore publié de projet/.test(text) && await page.locator('#cd-panel-overview').getByRole('link', { name: 'Publier un projet' }).count() === 1);
    R.check('no to-do → says nothing needs attention', /Rien ne demande votre attention/.test(text));
    R.check('no conversations → says so', /Aucune conversation/.test(text));
    await env.close();

    const e2 = await launch({ lang: 'fr', theme: 'light', init: seed(ME) });
    all.push(e2.issues);
    const d2 = wire(e2.mock, { projectsStatus: 500 });
    await openApp(e2.page, '/dashboard');
    await e2.page.waitForSelector('[role=alert]', { timeout: 30000 });
    R.check('a failing server shows a message with a retry button', /Impossible de charger vos projets/.test(await body(e2.page)));
    d2.projectsStatus = 200;
    await e2.page.getByRole('button', { name: 'Réessayer' }).click();
    await e2.page.waitForFunction(() => document.querySelectorAll('#cd-panel-overview ol[aria-label]').length >= 4, null, { timeout: 15000 });
    R.check('retry loads the projects', true);
    await e2.close();

    const e3 = await launch({ lang: 'fr', theme: 'light', init: seed({ ...ME, cinStatus: 'pending', cinVerified: false }) });
    all.push(e3.issues);
    wire(e3.mock, { projects: [], conversations: [] });
    await openApp(e3.page, '/dashboard');
    await overviewReady(e3.page);
    R.check('a pending client sees no publish button (the server would refuse it)', await e3.page.getByRole('link', { name: 'Publier un projet' }).count() === 0);
    await e3.close();
  }

  // ── 4. Phone ────────────────────────────────────────────────────────────────────────────────
  R.section('Phone (390 × 844)');
  {
    const env = await launch({ lang: 'fr', theme: 'dark', viewport: { width: 390, height: 844 }, dpr: 2, init: seed(ME) });
    const { page, mock, issues } = env; all.push(issues);
    wire(mock);
    await openApp(page, '/dashboard');
    await overviewReady(page);
    await page.waitForFunction(() => document.querySelectorAll('#cd-panel-overview ol[aria-label]').length >= 4, null, { timeout: 15000 });
    const sw = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth }));
    R.check('no sideways scroll', sw.sw <= sw.iw, sw);
    const li = projectRow(page, 'Mobile app prototype');
    R.check('shows "Étape 4 sur 5 · Paiement vérifié" instead of five labels', /Étape 4 sur 5 · Paiement vérifié/.test(await li.innerText()));
    R.check('the five step labels are hidden', await li.locator('ol li span.hidden.sm\\:block').evaluateAll(els => els.every(e => getComputedStyle(e).display === 'none')));
    const small = await page.evaluate(() => [...document.querySelectorAll('#cd-panel-overview a, #cd-panel-overview button, [role=tab]')]
      .filter(e => e.getBoundingClientRect().width > 0).map(e => ({ t: e.innerText.trim().slice(0, 24), h: Math.round(e.getBoundingClientRect().height) })).filter(x => x.h < 32));
    R.check('every link and button on the page is at least 32 px tall', small.length === 0, small);
    await page.screenshot({ path: path.join(OUT, 'client_dashboard_overview_phone_dark.png'), fullPage: true });
    await env.close();
  }

  // ── 5. Arabic, right to left ─────────────────────────────────────────────────────────────────
  R.section('Arabic (RTL)');
  {
    const env = await launch({ lang: 'ar', theme: 'light', init: seed(ME) });
    const { page, mock, issues } = env; all.push(issues);
    wire(mock);
    await openApp(page, '/dashboard');
    await overviewReady(page);
    await page.waitForFunction(() => document.querySelectorAll('#cd-panel-overview ol[aria-label]').length >= 4, null, { timeout: 15000 });
    R.eq('the page is right-to-left', await page.evaluate(() => document.documentElement.dir), 'rtl');
    const text = await body(page);
    R.check('figures and sections are in Arabic', /مشاريع مفتوحة/.test(text) && /المطلوب منك/.test(text) && /مشاريعك/.test(text));
    R.check('plural of the to-do items uses the Arabic string with the count', /2 طلب بانتظار المراجعة/.test(text) && /2 رسالة غير مقروءة/.test(text), text.slice(0, 400));
    const xs = await projectRow(page, 'Mobile app prototype').locator('ol li').evaluateAll(els => els.map(e => Math.round(e.getBoundingClientRect().left)));
    R.check('the rail runs right to left (first step at the right edge)', xs.every((x, i) => i === 0 || x < xs[i - 1]), xs);
    const budget = await projectRow(page, 'Mobile app prototype').locator('span[dir="ltr"]').first().evaluate(e => ({ text: e.textContent.trim(), dir: getComputedStyle(e).direction }));
    R.check('a budget keeps its left-to-right order inside Arabic text ("2 000 TND", not "TND 2 000")', budget.dir === 'ltr' && /^2\s?000 TND$/.test(budget.text), budget);
    const sw = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth }));
    R.check('no sideways scroll', sw.sw <= sw.iw, sw);
    await page.screenshot({ path: path.join(OUT, 'client_dashboard_overview_ar_light.png'), fullPage: true });
    await env.close();
  }

  R.check('no console errors or uncaught exceptions anywhere', all.every(a => a.length === 0), all.flat());
  R.done();
})().catch(e => { console.error(e); process.exit(1); });
