// The money-and-trust flows, end to end against the mocked API (nothing can reach a real server):
//   client:     publish a project (dialog semantics, validation, exact request), edit it once, accept a proposal
//               (confirmation dialog), pay (method → proof upload → request), the three payment states
//   freelancer: apply to a project (dialog, request)
//   both:       a notification opens the page it points to, and marks itself read; a chat message is sent
//   languages:  the payment panel and the project dialog in French, English and Arabic — no French left over
// "Same request as before" is checked on the bodies, because the point is that nothing about the business flow moved.
const { launch, createReport, openApp, OUT, makePng } = require('./harness');
const { collect } = require('./contrast');
const path = require('path');
const fs = require('fs');

const ME = {
  email: 'sami.client@example.com', name: 'Sami Ben Ali', role: 'client', region: 'Tunis', bio: 'We run a small shop.',
  photo: 'https://res.cloudinary.com/demo/image/upload/sample.jpg', cinStatus: 'approved', cinVerified: true, isAdmin: false,
  skills: null, portfolio: [], availability: 'available', registeredAt: '2026-09-01T10:00:00Z',
};
const FREELANCER = { ...ME, email: 'nour.f@example.com', name: 'Nour Khelifi', role: 'freelancer', skills: 'Figma, UI', portfolio_url: 'https://nour.example.com' };
const seed = user => `localStorage.setItem('fm_user', ${JSON.stringify(JSON.stringify(user))});`;
const ago = d => new Date(Date.now() - d * 86400000).toISOString();
const row = u => ({ email: u.email, name: u.name, role: u.role, cin_status: 'approved', cin_verified: true, registered_at: u.registeredAt, region: u.region, photo: u.photo, bio: u.bio });
const FRENCH = /Paiement|Montant|Valider|Annuler|Copier|Capture|Mode de|Chargement|Envoi|refusé|vérifié/;

const PROJECTS = [
  { id: 301, title: 'Open project, no applications', status: 'open', freelancer_email: null, budget: '500', description: 'Brief one.', experience: '3-5 ans', period: 'De 1 à 2 semaines', keywords: '#react #figma #seo #web #mobile', created_at: ago(1) },
  { id: 302, title: 'Open project, two applications', status: 'open', freelancer_email: null, budget: '800', description: 'Brief two.', experience: '1-2 ans', period: 'De 4 à 7 jours', keywords: '#a #b #c #d #e', created_at: ago(2) },
  { id: 303, title: 'In progress, to be paid', status: 'in_progress', freelancer_email: 'f1@x.tn', budget: '500', description: 'Brief three.', experience: '3-5 ans', period: 'De 1 à 3 mois', keywords: '#a #b #c #d #e', created_at: ago(4) },
];
const PROPOSALS = {
  301: [],
  302: [
    { id: 11, status: 'pending', freelancer_email: 'f1@x.tn', delivery_days: 5, cover_letter: '[portfolio:https://f1.example]\nHello' },
    { id: 12, status: 'pending', freelancer_email: 'f2@x.tn', delivery_days: 10, cover_letter: '[portfolio:https://f2.example]\nHi' },
  ],
  303: [{ id: 13, status: 'accepted', freelancer_email: 'f1@x.tn', delivery_days: 60, cover_letter: 'x' }],
};

function wire(mock, { payments = [] } = {}) {
  const st = { payments, projects: PROJECTS };
  mock.on('GET', /^\/api\/projects\/[^/]+$/, (b, p, search) => {
    const q = new URLSearchParams(search);
    if (!q.has('page')) return { status: 200, json: st.projects };
    return { status: 200, json: { rows: st.projects, total: st.projects.length, totalPages: 1, page: 1 } };
  });
  mock.on('GET', /^\/api\/proposals\/project\/(\d+)$/, (b, p) => ({ status: 200, json: PROPOSALS[+p.split('/').pop()] || [] }));
  mock.on('GET', /^\/api\/project-payments\/methods$/, () => ({ status: 200, json: { d17_number: '20 123 456', flouci_number: '55 111 222', rib: '08 006 0123456789 12' } }));
  mock.on('GET', /^\/api\/project-payments\/project\/\d+$/, () => ({ status: 200, json: st.payments }));
  mock.on('POST', /^\/api\/uploads\/sign$/, () => ({ status: 200, json: { success: true, api_key: 'k', timestamp: 1, signature: 's', folder: 'payment_proof', type: 'private', cloud_name: 'demo', resource_type: 'image' } }));
  mock.on('POST', /^\/api\/project-payments$/, b => { st.payments = [{ id: 1, status: 'pending', amount: b.amount, method: b.method }]; return { status: 200, json: st.payments[0] }; });
  mock.on('POST', /^\/api\/projects$/, () => ({ status: 200, json: { id: 999 } }));
  mock.on('PATCH', /^\/api\/projects\/\d+$/, () => ({ status: 200, json: { success: true } }));
  mock.on('PATCH', /^\/api\/proposals\/\d+\/accept$/, () => ({ status: 200, json: { success: true } }));
  mock.on('POST', /^\/api\/proposals$/, () => ({ status: 200, json: { id: 77 } }));
  mock.on('POST', /^\/api\/messages$/, () => ({ status: 200, json: { id: 1 } }));
  mock.on('PATCH', /^\/api\/notifications\/\d+\/read$/, () => ({ status: 200, json: { success: true } }));
  mock.on('GET', /^\/api\/users(\/public)?$/, () => ({ status: 200, json: [row(ME), row(FREELANCER), { ...row({ ...FREELANCER, email: 'f1@x.tn', name: 'Fares Trabelsi' }) }] }));
  return st;
}
async function cloudinary(ctx) {
  await ctx.route(/api\.cloudinary\.com/, r => r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'content-type': 'application/json' }, body: JSON.stringify({ public_id: 'pp_1', secure_url: 'https://res.cloudinary.com/demo/pp_1.png' }) }));
}
const settle = (page, ms = 500) => page.waitForTimeout(ms);
const dialogName = page => page.evaluate(() => { const d = document.querySelector('[role=dialog]'); if (!d) return null; const id = d.getAttribute('aria-labelledby'); return { name: (id && document.getElementById(id) || {}).textContent, modal: d.getAttribute('aria-modal') }; });

(async () => {
  const R = createReport('Core flows: publish / edit / accept / pay, apply, notification, message');
  const all = [];
  const proof = path.join(OUT, 'proof.png');
  fs.writeFileSync(proof, makePng(320, 200, [40, 160, 90]));

  // ── 1. Publish a project ─────────────────────────────────────────────────────────────────────
  R.section('Client publishes a project (French)');
  {
    const env = await launch({ lang: 'fr', theme: 'light', init: seed(ME) });
    const { page, mock, issues } = env; all.push(issues);
    wire(mock);
    await openApp(page, '/projects?post=1');
    await page.waitForSelector('[role=dialog]', { timeout: 30000 });
    const dn = await dialogName(page);
    R.check('?post=1 opens a real dialog, modal, named "Publier un projet"', dn && dn.modal === 'true' && dn.name === 'Publier un projet', dn);
    const unlabeled = await page.evaluate(() => [...document.querySelectorAll('[role=dialog] input, [role=dialog] select, [role=dialog] textarea')]
      .filter(e => !e.labels?.length && !e.getAttribute('aria-label')).map(e => e.id || e.tagName));
    R.check('every field has a label or an accessible name', unlabeled.length === 0, unlabeled);
    const tiny = await page.evaluate(() => [...document.querySelectorAll('[role=dialog] label span, [role=dialog] legend span')].map(e => parseFloat(getComputedStyle(e).fontSize)).filter(s => s < 11));
    R.check('field labels are at least 11 px', tiny.length === 0, tiny);
    const before = await page.evaluate(() => document.activeElement && document.activeElement.id);
    R.check('focus starts inside the dialog, on the title', /-title$/.test(before || ''), before);

    await page.getByRole('button', { name: 'Publier le projet' }).click();
    await settle(page, 300);
    const alerts = await page.locator('[role=dialog] [role=alert]').count();
    R.check('an empty form announces what is missing (5 fields) and sends nothing', alerts >= 5 && mock.callsTo(/^\/api\/projects$/, 'POST').length === 0, alerts);
    R.check('…and puts the keyboard on the first one', /-title$/.test(await page.evaluate(() => document.activeElement.id)));
    R.check('…which is marked invalid and points at its message', await page.locator('[role=dialog] input[id$="-title"]').getAttribute('aria-invalid') === 'true' && !!(await page.locator('[role=dialog] input[id$="-title"]').getAttribute('aria-describedby')));

    await page.locator('[role=dialog] input[id$="-title"]').fill('Boutique en ligne');
    await page.locator('[role=dialog] textarea[id$="-description"]').fill('Une boutique simple, deux langues.');
    await page.locator('[role=dialog] select[id$="-experience"]').selectOption('3-5 ans');
    await page.locator('[role=dialog] select[id$="-period"]').selectOption('De 1 à 2 semaines');
    await page.getByRole('button', { name: /Augmenter le budget/ }).click();
    R.eq('the + button is named and adds 100 (500 → 600)', await page.locator('[role=dialog] input[id$="-budget"]').inputValue(), '600');
    await page.getByRole('button', { name: /Diminuer le budget/ }).click();
    await page.getByRole('button', { name: /Augmenter le budget/ }).click();
    for (const [i, w] of ['react', 'figma', 'seo', 'web', 'mobile'].entries()) await page.locator(`[role=dialog] input[id$="-kw${i}"]`).fill(w);
    await page.getByRole('button', { name: 'Publier le projet' }).click();
    await settle(page, 600);
    const posts = mock.callsTo(/^\/api\/projects$/, 'POST');
    R.eq('exactly one POST /projects', posts.length, 1);
    const b = posts[0] && posts[0].body;
    R.eq('…with the same body as before', b && { clientEmail: b.clientEmail, title: b.title, description: b.description, budget: b.budget, experience: b.experience, period: b.period, keywords: b.keywords },
      { clientEmail: ME.email, title: 'Boutique en ligne', description: 'Une boutique simple, deux langues.', budget: '600', experience: '3-5 ans', period: 'De 1 à 2 semaines', keywords: '#react #figma #seo #web #mobile' });
    R.check('the dialog closes after a successful publish', await page.locator('[role=dialog]').count() === 0);
    await env.close();

    const e2 = await launch({ lang: 'fr', theme: 'light', init: seed(ME) });
    all.push(e2.issues);
    wire(e2.mock);
    await openApp(e2.page, '/projects?post=1');
    await e2.page.waitForSelector('[role=dialog]', { timeout: 30000 });
    await e2.page.keyboard.press('Escape');
    await settle(e2.page, 300);
    R.check('Escape closes the dialog', await e2.page.locator('[role=dialog]').count() === 0);
    await e2.close();
  }

  // ── 2. Edit once ─────────────────────────────────────────────────────────────────────────────
  R.section('Client edits a project (once)');
  {
    const env = await launch({ lang: 'fr', theme: 'light', init: seed(ME) });
    const { page, mock, issues } = env; all.push(issues);
    wire(mock);
    await openApp(page, '/projects');
    await page.waitForSelector('#project-301', { timeout: 30000 });
    await page.locator('#project-301 button[title*="une seule fois"]').click();
    await page.waitForSelector('[role=dialog]', { timeout: 5000 });
    const dn = await dialogName(page);
    R.check('opens the same dialog, named "Modifier le projet", with the one-time warning', dn && dn.name === 'Modifier le projet' && /une seule fois|une fois/i.test(await page.locator('[role=dialog]').innerText()), dn);
    R.eq('prefilled from the project', await page.locator('[role=dialog] input[id$="-title"]').inputValue(), 'Open project, no applications');
    R.eq('the stored period is selected', await page.locator('[role=dialog] select[id$="-period"]').inputValue(), 'De 1 à 2 semaines');
    await page.locator('[role=dialog] input[id$="-title"]').fill('Open project, renamed');
    await page.getByRole('button', { name: 'Enregistrer' }).or(page.locator('[role=dialog] button[type=submit]')).first().click();
    await settle(page, 600);
    const patch = mock.callsTo(/^\/api\/projects\/301$/, 'PATCH');
    R.eq('one PATCH /projects/301', patch.length, 1);
    R.check('…carrying the new title and the keywords as "#word" text', patch[0] && patch[0].body.title === 'Open project, renamed' && patch[0].body.keywords === '#react #figma #seo #web #mobile', patch[0] && patch[0].body);
    await env.close();
  }

  // ── 3. Accept a proposal ─────────────────────────────────────────────────────────────────────
  R.section('Client accepts a proposal');
  {
    const env = await launch({ lang: 'fr', theme: 'light', init: seed(ME) });
    const { page, mock, issues } = env; all.push(issues);
    wire(mock);
    await openApp(page, '/projects');
    await page.waitForSelector('#project-302', { timeout: 30000 });
    await page.locator('#project-302').getByRole('button', { name: /Voir candidatures/ }).click();
    await page.locator('#project-302').getByRole('button', { name: 'Accepter' }).first().click();
    await page.waitForSelector('[role=dialog]', { timeout: 5000 });
    const dn = await dialogName(page);
    R.check('the confirmation is a real modal dialog with a name', dn && dn.modal === 'true' && !!dn.name, dn);
    R.check('Annuler has the focus (the safe default)', /Annuler/.test(await page.evaluate(() => document.activeElement.textContent)));
    await page.keyboard.press('Escape');
    await settle(page, 300);
    R.check('Escape cancels: dialog gone, nothing sent', await page.locator('[role=dialog]').count() === 0 && mock.callsTo(/\/accept$/, 'PATCH').length === 0);
    const links = await page.locator('#project-302 a[href^="/profile/"]').count();
    R.check('freelancer name and photo are real links (keyboard reachable)', links >= 2, links);
    await page.locator('#project-302').getByRole('button', { name: 'Accepter' }).first().click();
    await page.waitForSelector('[role=dialog]', { timeout: 5000 });
    await page.locator('[role=dialog] button').last().click();
    await settle(page, 600);
    const acc = mock.callsTo(/\/accept$/, 'PATCH');
    R.check('confirming sends PATCH /proposals/11/accept once', acc.length === 1 && /\/proposals\/11\/accept$/.test(acc[0].path), acc.map(a => a.path));
    await env.close();
  }

  // ── 4. Pay ───────────────────────────────────────────────────────────────────────────────────
  R.section('Client pays: method, proof, request');
  {
    const env = await launch({ lang: 'fr', theme: 'light', init: seed(ME) });
    const { page, mock, issues } = env; all.push(issues);
    await cloudinary(env.ctx);
    wire(mock);
    await openApp(page, '/projects');
    await page.waitForSelector('#project-303', { timeout: 30000 });
    const panel = page.locator('#project-303 [data-clarity-mask]');
    await panel.waitFor({ timeout: 10000 });
    R.check('the payment panel is masked from session replay (data-clarity-mask)', true);
    R.eq('the amount starts at the project budget', await panel.locator('input[type=number]').inputValue(), '500');
    R.check('the amount has a real label', await panel.locator('input[type=number]').evaluate(e => !!e.labels?.length));
    await panel.locator('input[type=number]').fill('100');
    R.check('an amount below the budget is refused in words (and red)', /Montant incorrect/.test(await panel.innerText()));
    await panel.locator('input[type=number]').fill('500');
    await panel.getByRole('button', { name: 'Valider' }).click();
    R.check('submitting with no method says so, in an alert', /Choisissez un mode de paiement/.test(await panel.locator('[role=alert]').innerText()));
    await panel.getByRole('button', { name: /D17/ }).click();
    R.eq('the chosen method is announced (aria-pressed)', await panel.getByRole('button', { name: /D17/ }).first().getAttribute('aria-pressed'), 'true');
    R.check('its number is shown with a Copy button', /20 123 456/.test(await panel.innerText()) && await panel.getByRole('button', { name: 'Copier' }).count() === 1);
    await panel.getByRole('button', { name: 'Valider' }).click();
    R.check('no proof yet → asks for the screenshot', /capture d.écran/i.test(await panel.locator('[role=alert]').innerText()));
    await panel.getByRole('button', { name: /Ajouter une capture/ }).click();
    await panel.getByRole('button', { name: /Choisir un fichier/ }).click().catch(() => {});
    await panel.locator('input[type=file]:not([capture])').setInputFiles(proof);
    await panel.locator('img[alt="Aperçu du paiement"]').waitFor({ timeout: 5000 });
    R.check('the chosen proof is previewed, and the preview is a button (keyboard)', await panel.locator('button:has(img[alt="Aperçu du paiement"])').count() === 1);
    await panel.getByRole('button', { name: 'Valider' }).click();
    await page.waitForFunction(() => /en cours de vérification/.test(document.body.innerText), null, { timeout: 8000 });
    const pay = mock.callsTo(/^\/api\/project-payments$/, 'POST');
    R.eq('one POST /project-payments', pay.length, 1);
    R.eq('…same body as before', pay[0] && { project_id: pay[0].body.project_id, amount: pay[0].body.amount, method: pay[0].body.method, proof_public_id: pay[0].body.proof_public_id, proof_url: pay[0].body.proof_url },
      { project_id: 303, amount: 500, method: 'd17', proof_public_id: 'pp_1', proof_url: 'https://res.cloudinary.com/demo/pp_1.png' });
    R.check('afterwards the panel says the team is verifying it (formal "votre")', /Votre preuve de paiement est en cours de vérification/.test(await panel.innerText()) && !/\bTa\b/.test(await panel.innerText()));
    R.check('no emoji or glyph icons in the panel', !/[✓⏳\u{1F300}-\u{1FAFF}]/u.test(await panel.innerText()));
    await page.screenshot({ path: path.join(OUT, 'payment_panel_fr_after.png') });
    await env.close();
  }

  // ── 5. Payment states in three languages ────────────────────────────────────────────────────
  R.section('Payment panel states, French / English / Arabic');
  for (const [lang, rx] of [['fr', /Paiement vérifié/], ['en', /Payment verified/], ['ar', /تم التحقق من الدفع/]]) {
    for (const [state, payments, expect] of [
      ['verified', [{ id: 1, status: 'approved', amount: 500 }], rx],
      ['pending', [{ id: 1, status: 'pending', amount: 500 }], { fr: /en cours de vérification/, en: /being reviewed/, ar: /يراجع فريقنا/ }[lang]],
      ['rejected', [{ id: 1, status: 'rejected', amount: 500, rejection_reason: 'Blurry' }], { fr: /Paiement refusé/, en: /Payment rejected/, ar: /تم رفض الدفع/ }[lang]],
    ]) {
      const env = await launch({ lang, theme: 'dark', init: seed(ME) });
      const { page, mock, issues } = env; all.push(issues);
      wire(mock, { payments });
      await openApp(page, '/projects');
      await page.waitForSelector('#project-303 [data-clarity-mask]', { timeout: 30000 });
      await page.waitForFunction(() => !/Chargement|Loading|جارٍ التحميل/.test(document.querySelector('#project-303 [data-clarity-mask]').innerText), null, { timeout: 8000 });
      const text = await page.locator('#project-303 [data-clarity-mask]').innerText();
      R.check(`(${lang}) ${state}: shows the right state`, expect.test(text), text.slice(0, 160));
      if (lang !== 'fr') R.check(`(${lang}) ${state}: no French left in the panel`, !FRENCH.test(text.replace('Blurry', '')), text.slice(0, 200));
      if (state === 'rejected' && lang === 'ar') {
        R.eq('(ar) the form is right-to-left', await page.evaluate(() => document.documentElement.dir), 'rtl');
        const m = await page.locator('#project-303 [data-clarity-mask]').innerText();
        R.check('(ar) the form below the refusal is in Arabic', /المبلغ/.test(m) && /طريقة الدفع/.test(m), m.slice(0, 220));
        await page.screenshot({ path: path.join(OUT, 'payment_panel_ar_rejected.png') });
      }
      await env.close();
    }
  }

  // ── 6. Freelancer applies ────────────────────────────────────────────────────────────────────
  R.section('Freelancer applies to a project');
  {
    const env = await launch({ lang: 'fr', theme: 'light', init: seed(FREELANCER) });
    const { page, mock, issues } = env; all.push(issues);
    wire(mock);
    mock.on('GET', /^\/api\/projects\/by-id\/302$/, () => ({ status: 200, json: { ...PROJECTS[1], client_name: 'Sami Ben Ali', client_email: ME.email } }));
    mock.on('GET', /^\/api\/projects\/browse\/open/, () => ({ status: 200, json: { rows: [{ ...PROJECTS[1], client_name: 'Sami Ben Ali', client_email: ME.email }], total: 1, totalPages: 1, page: 1 } }));
    await openApp(page, '/clients?applyProjectId=302');
    await page.waitForSelector('[role=dialog]', { timeout: 30000 });
    const dn = await dialogName(page);
    R.check('the apply dialog opens from the link, named after the project', dn && dn.name === 'Open project, two applications', dn);
    const unl = await page.evaluate(() => [...document.querySelectorAll('[role=dialog] input, [role=dialog] textarea')].filter(e => !e.labels?.length && !e.getAttribute('aria-label')).map(e => e.type));
    R.check('portfolio and cover letter fields have labels', unl.length === 0, unl);
    await page.locator('[role=dialog] button[aria-haspopup="listbox"]').click();
    await page.locator('[role=dialog] [role=option]', { hasText: 'De 4 à 7 jours' }).click();
    await page.locator('[role=dialog] input[type=url]').fill('https://nour.example.com/work');
    await page.locator('[role=dialog] textarea').fill('I can do this in a week.');
    await page.locator('[role=dialog] button[type=submit]').click();
    await settle(page, 600);
    const pr = mock.callsTo(/^\/api\/proposals$/, 'POST');
    R.eq('one POST /proposals', pr.length, 1);
    R.eq('…same body as before', pr[0] && pr[0].body, { projectId: 302, freelancerEmail: FREELANCER.email, price: 1, deliveryDays: 5, coverLetter: '[portfolio:https://nour.example.com/work]\nI can do this in a week.' });
    await env.close();
  }

  // ── 7. A notification opens its page ─────────────────────────────────────────────────────────
  R.section('A notification opens the page it points to');
  for (const lang of ['fr', 'ar']) {
    const env = await launch({ lang, theme: 'light', init: seed(ME) });
    const { page, mock, issues } = env; all.push(issues);
    wire(mock);
    mock.on('GET', /^\/api\/notifications$/, () => ({ status: 200, json: [
      { id: 71, type: 'user', kind: 'payment_approved:1', title: 'Payment verified', message: 'Your payment for "In progress, to be paid" was verified.', email: ME.email, name: ME.email, read: false, created_at: ago(0), link: '/projects?project=303' },
      { id: 72, type: 'user', kind: 'misc', title: 'No link here', message: 'Plain information.', email: ME.email, name: ME.email, read: false, created_at: ago(1), link: null },
      { id: 73, type: 'user', kind: 'evil', title: 'Outside link', message: 'Must never navigate away.', email: ME.email, name: ME.email, read: false, created_at: ago(1), link: 'https://evil.example/phish' },
    ] }));
    await openApp(page, '/dashboard');
    await page.waitForSelector('button[aria-label="Notifications"]', { timeout: 30000 });
    await page.waitForTimeout(2500);                            // the accounts / notifications load after the token retry
    await page.locator('button[aria-label="Notifications"]').click();
    await page.waitForSelector('text=Payment verified', { timeout: 8000 });
    const items = await page.evaluate(() => [...document.querySelectorAll('.ds-pop a, .ds-pop [role=link]')].map(a => a.getAttribute('href')));
    R.check(`(${lang}) only the notification with an in-app link is a link`, items.length === 1 && items[0] === '/projects?project=303', items);
    R.check(`(${lang}) an outside address is never turned into a link`, !(await page.evaluate(() => document.body.innerHTML.includes('evil.example'))) || (await page.evaluate(() => ![...document.querySelectorAll('a')].some(a => (a.getAttribute('href') || '').includes('evil.example')))));
    await page.locator('.ds-pop a', { hasText: 'Payment verified' }).click();
    await page.waitForSelector('#project-303', { timeout: 30000 });
    R.check(`(${lang}) clicking it goes to My Projects on that project`, /\/projects\?project=303$/.test(page.url()));
    R.check(`(${lang}) …it was marked read when the panel opened`, mock.callsTo(/^\/api\/notifications\/71\/read$/, 'PATCH').length >= 1);
    R.check(`(${lang}) …and the notification panel closed`, await page.locator('.ds-pop a', { hasText: 'Payment verified' }).count() === 0);
    await env.close();
  }

  // ── 8. Messaging ─────────────────────────────────────────────────────────────────────────────
  R.section('A chat message is sent');
  {
    const env = await launch({ lang: 'fr', theme: 'light', init: seed(ME) });
    const { page, mock, issues } = env; all.push(issues);
    wire(mock);
    mock.on('GET', /^\/api\/messages\/conversations\/[^/]+$/, () => ({ status: 200, json: [{ other_email: 'f1@x.tn', last_message: 'Hello', created_at: ago(0), is_read: true, sender_email: 'f1@x.tn', user_name: 'Fares Trabelsi', user_photo: null, unread_count: '0' }] }));
    await openApp(page, '/messages?with=f1%40x.tn');
    const box = page.locator('textarea[placeholder="Écrire un message…"]');
    await box.waitFor({ timeout: 30000 });
    R.check('the composer has an accessible name', !!(await box.getAttribute('aria-label')));
    await box.fill('Bonjour, je suis disponible.');
    const send = page.getByRole('button', { name: 'Envoyer' });
    R.eq('the send button is named', await send.count(), 1);
    await send.click();
    await settle(page, 500);
    const msg = mock.callsTo(/^\/api\/messages$/, 'POST');
    R.eq('one POST /messages with the same body as before', msg[0] && { senderEmail: msg[0].body.senderEmail, receiverEmail: msg[0].body.receiverEmail, content: msg[0].body.content },
      { senderEmail: ME.email, receiverEmail: 'f1@x.tn', content: 'Bonjour, je suis disponible.' });
    await env.close();
  }

  // ── 9. Contrast of what was rebuilt ──────────────────────────────────────────────────────────
  R.section('WCAG AA contrast of the dialogs and the payment panel (light and dark)');
  for (const theme of ['light', 'dark']) {
    const env = await launch({ lang: 'fr', theme, init: seed(ME) });
    const { page, mock, issues } = env; all.push(issues);
    wire(mock);
    await openApp(page, '/projects?post=1');
    await page.waitForSelector('[role=dialog]', { timeout: 30000 });
    await page.getByRole('button', { name: 'Publier le projet' }).click();     // show the error state too
    await page.waitForTimeout(300);
    const audit = async (label, rootSel) => {
      const rows = await page.evaluate(collect, rootSel);
      const bad = rows.filter(r => r.ratio < r.need);
      R.check(`(${theme}) ${label}: ${rows.length} text items, none below AA`, bad.length === 0, bad.map(b => `${b.text} ${b.ratio}<${b.need} ${b.cls}`));
    };
    await audit('publish dialog (with errors)', '[role=dialog]');
    await page.keyboard.press('Escape');
    await page.waitForSelector('#project-302', { timeout: 30000 });
    await page.locator('#project-302').getByRole('button', { name: /Voir candidatures/ }).click();
    await page.locator('#project-302').getByRole('button', { name: 'Accepter' }).first().click();
    await page.waitForSelector('[role=dialog]', { timeout: 5000 });
    await page.waitForTimeout(700);                                           // the backdrop fades in: measure the settled colours
    await audit('accept confirmation', '[role=dialog]');
    await page.keyboard.press('Escape');
    const panel = page.locator('#project-303 [data-clarity-mask]');
    await panel.getByRole('button', { name: /D17/ }).click();
    await panel.locator('input[type=number]').fill('100');
    await panel.getByRole('button', { name: 'Valider' }).click();
    await audit('payment form (method chosen, errors shown)', '#project-303 [data-clarity-mask]');
    await env.close();
  }

  // ── 10. Arabic: no French on My Projects ─────────────────────────────────────────────────────
  R.section('My Projects in Arabic');
  {
    const env = await launch({ lang: 'ar', theme: 'light', init: seed(ME) });
    const { page, mock, issues } = env; all.push(issues);
    wire(mock);
    await openApp(page, '/projects');
    await page.waitForSelector('#project-301', { timeout: 30000 });
    const text = await page.locator('body').innerText();
    R.check('the project count is Arabic ("3 مشاريع منشورة"), not the French fallback', /3 مشاريع منشورة/.test(text) && !/projets publiés/.test(text), text.match(/.{0,12}(projets|مشاريع منشورة).{0,12}/)?.[0]);
    R.check('stored French durations and experience levels read in Arabic', /من أسبوع إلى أسبوعين/.test(text) && /من 3 إلى 5 سنوات/.test(text) && !/semaines|\bans\b/.test(text.replace(/[^\n]*Open project[^\n]*/g, '')), text.match(/.{0,20}(semaines|\bans\b).{0,12}/)?.[0]);
    R.check('"published X ago" is Arabic', /نُشر/.test(text) && !/Publié/.test(text));
    const bg = await page.evaluate(() => [...document.querySelectorAll('div')].filter(d => /prBlob/.test(d.getAttribute('style') || '')).length);
    R.eq('the decorative background circles are gone', bg, 0);
    await env.close();
  }

  R.check('no console errors or uncaught exceptions anywhere', all.every(a => a.length === 0), all.flat());
  R.done();
})().catch(e => { console.error(e); process.exit(1); });
