// Layout check on the screens this work touched, at the three widths people actually use. API mocked.
//   desktop 1440×900 · tablet 820×1180 (portrait) and 1024×768 (landscape) · phone 390×844
// For every screen × width: no sideways scroll, and on a phone every control in the new dialog / panel is a
// comfortable touch target. Screenshots go to e2e/signup-mocked/out/layout_*.png for a visual check.
const { launch, createReport, openApp, OUT } = require('./harness');
const path = require('path');

const ME = {
  email: 'sami.client@example.com', name: 'Sami Ben Ali', role: 'client', region: 'Tunis', bio: 'We run a small shop.',
  photo: 'https://res.cloudinary.com/demo/image/upload/sample.jpg', cinStatus: 'approved', cinVerified: true, isAdmin: false,
  skills: null, portfolio: [], availability: 'available', registeredAt: '2026-09-01T10:00:00Z',
};
const FREELANCER = { ...ME, email: 'nour.f@example.com', name: 'Nour Khelifi', role: 'freelancer', skills: 'Figma, UI' };
const seed = user => `localStorage.setItem('fm_user', ${JSON.stringify(JSON.stringify(user))});`;
const ago = d => new Date(Date.now() - d * 86400000).toISOString();

const VIEWPORTS = [
  ['desktop', { width: 1440, height: 900 }],
  ['tablet-portrait', { width: 820, height: 1180 }],
  ['tablet-landscape', { width: 1024, height: 768 }],
  ['phone', { width: 390, height: 844 }],
];
const PROJECTS = [
  { id: 301, title: 'Landing page for a bakery', status: 'open', freelancer_email: null, budget: '500', description: 'Two pages, French and Arabic.', experience: '3-5 ans', period: 'De 1 à 2 semaines', keywords: '#react #figma #seo #web #mobile', created_at: ago(1), client_email: ME.email, client_name: 'Sami Ben Ali' },
  { id: 302, title: 'Online shop on Shopify', status: 'open', freelancer_email: null, budget: '1500', description: 'A shop.', experience: '1-2 ans', period: 'De 4 à 7 jours', keywords: '#a #b #c #d #e', created_at: ago(2), client_email: ME.email, client_name: 'Sami Ben Ali' },
  { id: 303, title: 'Mobile app prototype', status: 'in_progress', freelancer_email: 'f1@x.tn', budget: '2000', description: 'App.', experience: '3-5 ans', period: 'De 1 à 3 mois', keywords: '#a #b #c #d #e', created_at: ago(4), client_email: ME.email, client_name: 'Sami Ben Ali' },
];
const PROPOSALS = { 302: [{ id: 11, status: 'pending', freelancer_email: 'f1@x.tn', delivery_days: 5, cover_letter: '[portfolio:https://f1.example]\nHello' }], 303: [{ id: 13, status: 'accepted', freelancer_email: 'f1@x.tn', delivery_days: 60, cover_letter: 'x' }] };
const row = u => ({ email: u.email, name: u.name, role: u.role, cin_status: 'approved', cin_verified: true, registered_at: u.registeredAt, region: u.region, photo: u.photo });

function wire(mock) {
  mock.on('GET', /^\/api\/projects\/[^/]+$/, (b, p, search) => (new URLSearchParams(search).has('page')
    ? { status: 200, json: { rows: PROJECTS, total: PROJECTS.length, totalPages: 1, page: 1 } } : { status: 200, json: PROJECTS }));
  mock.on('GET', /^\/api\/projects\/by-id\/(\d+)$/, (b, p) => ({ status: 200, json: PROJECTS.find(x => x.id === +p.split('/').pop()) }));
  mock.on('GET', /^\/api\/projects\/browse\/open/, () => ({ status: 200, json: { rows: PROJECTS.filter(p => p.status === 'open'), total: 2, totalPages: 1, page: 1 } }));
  mock.on('GET', /^\/api\/proposals\/project\/(\d+)$/, (b, p) => ({ status: 200, json: PROPOSALS[+p.split('/').pop()] || [] }));
  mock.on('GET', /^\/api\/project-payments\/methods$/, () => ({ status: 200, json: { d17_number: '20 123 456', flouci_number: '55 111 222', rib: '08 006 0123456789 12' } }));
  mock.on('GET', /^\/api\/project-payments\/project\/\d+$/, () => ({ status: 200, json: [] }));
  mock.on('GET', /^\/api\/messages\/conversations\/[^/]+$/, () => ({ status: 200, json: [{ other_email: 'f1@x.tn', last_message: 'Hello, I sent the first draft', created_at: ago(0), is_read: false, sender_email: 'f1@x.tn', user_name: 'Nour Khelifi', user_photo: null, unread_count: '2' }] }));
  mock.on('GET', /^\/api\/notifications$/, () => ({ status: 200, json: [
    { id: 71, type: 'user', kind: 'payment_approved:1', title: 'Payment verified', message: 'Your payment for "Mobile app prototype" was verified by the Fama Mennou team.', email: ME.email, name: ME.email, read: false, created_at: ago(0), link: '/projects?project=303' },
    { id: 72, type: 'user', kind: 'misc', title: 'Welcome', message: 'Your account is approved.', email: ME.email, name: ME.email, read: true, created_at: ago(3), link: null }] }));
  mock.on('GET', /^\/api\/users(\/public)?$/, () => ({ status: 200, json: [row(ME), row(FREELANCER)] }));
}

const overflow = page => page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth }));
const smallTargets = (page, rootSel) => page.evaluate(sel => [...document.querySelectorAll(`${sel} a, ${sel} button, ${sel} select, ${sel} textarea, ${sel} input:not([type=file]):not([type=hidden])`)]
  .filter(e => { const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return r.width > 0 && cs.visibility !== 'hidden' && cs.display !== 'none'; })
  .map(e => ({ t: (e.getAttribute('aria-label') || e.innerText || e.id || e.tagName).trim().slice(0, 28), h: Math.round(e.getBoundingClientRect().height), w: Math.round(e.getBoundingClientRect().width) }))
  .filter(x => x.h < 32 && x.w < 600), rootSel);

(async () => {
  const R = createReport('Layouts at desktop / tablet / phone');
  const all = [];

  for (const [vpName, viewport] of VIEWPORTS) {
    const phone = vpName === 'phone';
    R.section(`${vpName} ${viewport.width}×${viewport.height}`);
    const theme = phone ? 'dark' : 'light';
    const shot = (page, name, full = true) => page.screenshot({ path: path.join(OUT, `layout_${name}_${vpName}.png`), fullPage: full });

    // client: dashboard, project list with the payment panel, the publish dialog, the notification panel
    {
      const env = await launch({ lang: 'fr', theme, viewport, dpr: phone ? 2 : 1, init: seed(ME) });
      const { page, mock, issues } = env; all.push(issues);
      wire(mock);
      await openApp(page, '/dashboard');
      await page.waitForFunction(() => document.querySelectorAll('#cd-panel-overview ol[aria-label]').length >= 2, null, { timeout: 30000 });
      let o = await overflow(page);
      R.check('dashboard: no sideways scroll', o.sw <= o.iw, o);
      await shot(page, 'dashboard');

      await page.waitForTimeout(2200);
      await page.locator('button[aria-label="Notifications"]').click();
      await page.waitForSelector('.ds-pop a', { timeout: 8000 });
      o = await overflow(page);
      R.check('notification panel: no sideways scroll', o.sw <= o.iw, o);
      await shot(page, 'notifications', false);
      await page.keyboard.press('Escape').catch(() => {});
      await page.mouse.click(5, viewport.height - 5);

      await page.goto(`http://localhost:3200/projects`, { waitUntil: 'domcontentloaded' });
      await page.waitForSelector('#project-303 [data-clarity-mask]', { timeout: 30000 });
      await page.locator('#project-303 [data-clarity-mask]').getByRole('button', { name: /D17/ }).click();
      await page.waitForTimeout(400);
      o = await overflow(page);
      R.check('my projects + payment panel: no sideways scroll', o.sw <= o.iw, o);
      if (phone) { const s = await smallTargets(page, '#project-303 [data-clarity-mask]'); R.check('payment panel: every control ≥ 32 px tall', s.length === 0, s); }
      await page.locator('#project-303').scrollIntoViewIfNeeded();
      await shot(page, 'projects_payment');

      await page.getByRole('button', { name: /Publier un projet/ }).first().click();
      await page.waitForSelector('[role=dialog]', { timeout: 8000 });
      await page.waitForTimeout(400);
      o = await overflow(page);
      R.check('publish dialog: no sideways scroll', o.sw <= o.iw, o);
      const dlg = await page.evaluate(() => { const r = document.querySelector('[role=dialog]').getBoundingClientRect(); return { top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left), right: Math.round(r.right), vh: innerHeight, vw: innerWidth }; });
      R.check('publish dialog fits the screen horizontally', dlg.left >= 0 && dlg.right <= dlg.vw, dlg);
      if (phone) { const s = await smallTargets(page, '[role=dialog]'); R.check('publish dialog: every control ≥ 32 px tall', s.length === 0, s); }
      await shot(page, 'publish_dialog', false);
      await env.close();
    }

    // visitor: the page a shared link opens; and the freelancer directory of projects in English
    {
      const env = await launch({ lang: 'fr', theme, viewport, dpr: phone ? 2 : 1 });
      const { page, mock, issues } = env; all.push(issues);
      wire(mock);
      await openApp(page, '/project/301');
      await page.waitForSelector('h1', { timeout: 30000 });
      const o = await overflow(page);
      R.check('shared project page: no sideways scroll', o.sw <= o.iw, o);
      await shot(page, 'shared_project');
      await env.close();
    }
    {
      const env = await launch({ lang: 'en', theme: 'light', viewport, dpr: phone ? 2 : 1, init: seed(FREELANCER) });
      const { page, mock, issues } = env; all.push(issues);
      wire(mock);
      await openApp(page, '/clients');
      await page.waitForSelector('text=Landing page for a bakery', { timeout: 30000 });
      const o = await overflow(page);
      const text = await page.locator('body').innerText();
      R.check('/clients (English): no sideways scroll', o.sw <= o.iw, o);
      R.check('/clients (English): duration and experience read in English, not the stored French', /1 to 2 weeks/.test(text) && /3–5 years/.test(text) && !/semaines|ans\b/.test(text.replace(/Mobile|Sami/g, '')), text.match(/.{0,30}(semaines|\bans\b).{0,20}/)?.[0]);
      await shot(page, 'clients_en');
      await env.close();
    }
  }

  R.check('no console errors or uncaught exceptions anywhere', all.every(a => a.length === 0), all.flat());
  R.done();
})().catch(e => { console.error(e); process.exit(1); });
