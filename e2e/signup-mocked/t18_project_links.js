// Two entry points into a project, API mocked:
//   A. /projects?project=ID — the link in "payment verified" notifications / e-mails and on the client dashboard.
//      It must land ON that project (even when it sits on page 2 of the list), once, and break nothing for an unknown id.
//   B. /project/:id — the page a shared link (WhatsApp / Facebook) opens for someone outside the platform:
//      the real brand lockup, the platform's verified facts for a visitor, and nothing extra once signed in.
const { launch, createReport, openApp, OUT } = require('./harness');
const { collect } = require('./contrast');
const path = require('path');

const ME = {
  email: 'sami.client@example.com', name: 'Sami Ben Ali', role: 'client', region: 'Tunis', bio: 'We run a small shop.',
  photo: 'https://res.cloudinary.com/demo/image/upload/sample.jpg', cinStatus: 'approved', cinVerified: true, isAdmin: false,
  skills: null, portfolio: [], availability: 'available', registeredAt: '2026-09-01T10:00:00Z',
};
const FREELANCER = { ...ME, email: 'nour.f@example.com', name: 'Nour Khelifi', role: 'freelancer', skills: 'Figma' };
const seed = user => `localStorage.setItem('fm_user', ${JSON.stringify(JSON.stringify(user))});`;
const ago = d => new Date(Date.now() - d * 86400000).toISOString();

// 12 projects, newest first: ids 212 … 201. With 10 per page, 201 and 202 are on page 2.
const PROJECTS = Array.from({ length: 12 }, (_, i) => {
  const id = 212 - i;
  return { id, title: `Project ${id}`, status: id === 201 ? 'in_progress' : 'open', freelancer_email: id === 201 ? 'f1@x.tn' : null, budget: '500', description: 'A short brief.', keywords: 'web', created_at: ago(i + 1) };
});

function wireProjects(mock) {
  const requests = [];
  mock.on('GET', /^\/api\/projects\/[^/]+$/, (b, p, search) => {
    requests.push(search);
    const q = new URLSearchParams(search);
    if (!q.has('page')) return { status: 200, json: PROJECTS };
    const page = +q.get('page'), limit = +(q.get('limit') || 10);
    return { status: 200, json: { rows: PROJECTS.slice((page - 1) * limit, page * limit), total: PROJECTS.length, totalPages: Math.ceil(PROJECTS.length / limit), page } };
  });
  mock.on('GET', /^\/api\/proposals\/project\/(\d+)$/, (b, p) => ({ status: 200, json: +p.split('/').pop() === 201 ? [{ id: 9, status: 'accepted', freelancer_email: 'f1@x.tn', freelancer_name: 'Nour Khelifi', price: 500 }] : [] }));
  mock.on('GET', /^\/api\/users(\/public)?$/, () => ({ status: 200, json: [{ email: ME.email, name: ME.name, role: 'client', cin_status: 'approved', cin_verified: true }] }));
  return requests;
}

const inView = (page, sel) => page.evaluate(s => { const el = document.querySelector(s); if (!el) return null; const r = el.getBoundingClientRect(); return { top: Math.round(r.top), bottom: Math.round(r.bottom), vh: innerHeight }; }, sel);

(async () => {
  const R = createReport('Project links: deep link into My Projects, and the shared-link page');
  const all = [];

  // ── A. /projects?project=ID ──────────────────────────────────────────────────────────────────
  R.section('A. /projects?project=ID');
  {
    const env = await launch({ lang: 'fr', theme: 'light', init: seed(ME) });
    const { page, mock, issues } = env; all.push(issues);
    const reqs = wireProjects(mock);
    await openApp(page, '/projects?project=201');           // sits on page 2
    await page.waitForSelector('#project-201', { timeout: 30000 });
    await page.waitForTimeout(1200);                        // the smooth scroll
    R.check('a project on page 2 is found: the list asks for page 2', reqs.some(s => /page=2/.test(s)), reqs);
    const pos = await inView(page, '#project-201');
    R.check('…and the card is scrolled into view', pos && pos.top >= 0 && pos.bottom <= pos.vh + 4 || (pos && pos.top < pos.vh && pos.bottom > 0), pos);
    const border = await page.locator('#project-201').evaluate(el => getComputedStyle(el).borderTopColor);
    R.check('…and highlighted', /124, 108, 246|rgba?\(124/.test(border), border);
    R.check('the payment panel of that project is the one shown', await page.locator('#project-201').innerText().then(t => /D17|Flouci|paiement/i.test(t)));
    await page.screenshot({ path: path.join(OUT, 'projects_deeplink_page2.png') });
    // paging away is never pulled back
    await page.getByRole('button', { name: /^1$/ }).first().click().catch(() => {});
    await page.waitForTimeout(900);
    R.check('afterwards paging is free (page 1 loads and stays)', await page.locator('#project-212').count() === 1);
    await env.close();

    const e2 = await launch({ lang: 'fr', theme: 'light', init: seed(ME) });
    all.push(e2.issues);
    const r2 = wireProjects(e2.mock);
    await openApp(e2.page, '/projects?project=210');        // sits on page 1
    await e2.page.waitForSelector('#project-210', { timeout: 30000 });
    await e2.page.waitForTimeout(1000);
    R.check('a project on page 1 stays on page 1', !r2.some(s => /page=2/.test(s)));
    await env.close;
    await e2.close();

    const e3 = await launch({ lang: 'fr', theme: 'light', init: seed(ME) });
    all.push(e3.issues);
    wireProjects(e3.mock);
    await openApp(e3.page, '/projects?project=99999');      // not this client's
    await e3.page.waitForSelector('#project-212', { timeout: 30000 });
    R.check('an unknown id leaves the list as usual', await e3.page.locator('[id^="project-"]').count() === 10);
    await e3.close();
  }

  // ── B. /project/:id for an outside visitor ───────────────────────────────────────────────────
  R.section('B. /project/:id (shared link)');
  const PROJECT = { id: 5, title: 'Landing page for a bakery', description: 'Two pages, French and Arabic.', budget: '900', period: 'De 1 à 2 semaines', experience: '3-5 ans',
    region: 'Sfax', client_name: 'Amel Trabelsi', client_region: 'Sfax', keywords: 'react figma', created_at: ago(2), client_email: 'amel@x.tn' };
  const wireShared = mock => mock.on('GET', /^\/api\/projects\/by-id\/5$/, () => ({ status: 200, json: PROJECT }));

  for (const theme of ['light', 'dark']) {
    const env = await launch({ lang: 'fr', theme });
    const { page, mock, issues } = env; all.push(issues);
    wireShared(mock);
    await openApp(page, '/project/5');
    await page.waitForSelector('h1', { timeout: 30000 });
    R.eq(`(${theme}) exactly one brand lockup on the page (the site header's)`, await page.locator('a[aria-label="Fama Mennou"]').count(), 1);
    const lock = await page.evaluate(() => {
      const word = document.querySelector('header a[aria-label="Fama Mennou"] .ds-brand-accent');
      return word && { accent: getComputedStyle(word).color, fama: getComputedStyle(word.parentElement).color, src: document.querySelector('header a[aria-label="Fama Mennou"] img').getAttribute('src') };
    });
    R.check(`(${theme}) it is the real logo, "Mennou" in the fixed lilac, "Fama" in the text colour`,
      lock && lock.src === '/logo.png?v=2' && lock.accent === 'rgb(155, 140, 255)' && lock.fama === (theme === 'dark' ? 'rgb(241, 245, 249)' : 'rgb(15, 23, 42)'), lock);
    const geo = await page.evaluate(() => {
      const hdr = document.querySelector('header').getBoundingClientRect();
      const h1 = document.querySelector('h1').getBoundingClientRect();
      const back = [...document.querySelectorAll('button')].find(b => /Retour|Back|رجوع/.test(b.textContent));
      const r = back.getBoundingClientRect();
      const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return { headerBottom: Math.round(hdr.bottom), h1Top: Math.round(h1.top), backTop: Math.round(r.top), backHit: back.contains(hit), backH: Math.round(r.height) };
    });
    R.check(`(${theme}) content starts below the fixed header; Back is clickable (not hidden behind it) and 40 px tall`,
      geo.h1Top >= geo.headerBottom && geo.backTop >= geo.headerBottom && geo.backHit && geo.backH >= 40, geo);
    const facts = await page.locator('section[aria-label="FamaMennou"] li').allInnerTexts();
    R.eq(`(${theme}) three platform facts for a visitor`, facts.map(f => f.split('\n')[0]), ['Paiement vérifié avant le démarrage', 'Clients approuvés', 'Candidature simple']);
    const rows = await page.evaluate(collect, 'section[aria-label="FamaMennou"]');
    const bad = rows.filter(r => r.ratio < r.need);
    R.check(`(${theme}) the facts meet WCAG AA contrast (${rows.length} items)`, bad.length === 0, bad.map(b => `${b.text} ${b.ratio}`));
    const whole = await page.evaluate(collect, '#project-detail');
    const wholeBad = whole.filter(r => r.ratio < r.need);
    R.check(`(${theme}) the whole page meets WCAG AA contrast (${whole.length} text items)`, wholeBad.length === 0, wholeBad.map(b => `${b.text} ${b.ratio}<${b.need}`));
    await page.screenshot({ path: path.join(OUT, `project_shared_fr_${theme}.png`), fullPage: true });
    if (theme === 'light') {
      await page.getByRole('button', { name: 'Créer un compte' }).click();
      await page.waitForSelector('[role=dialog][aria-labelledby="auth-title"]', { timeout: 8000 });
      R.check('"Créer un compte" opens the sign-up dialog', /Créer|Inscription|S'inscrire/i.test(await page.locator('[role=dialog]').innerText()));
    }
    await env.close();
  }
  {
    const env = await launch({ lang: 'fr', theme: 'light', init: seed(FREELANCER) });
    const { page, mock, issues } = env; all.push(issues);
    wireShared(mock);
    mock.on('GET', /^\/api\/users(\/public)?$/, () => ({ status: 200, json: [{ email: FREELANCER.email, name: FREELANCER.name, role: 'freelancer', cin_status: 'approved', cin_verified: true }] }));
    await openApp(page, '/project/5');
    await page.waitForSelector('h1', { timeout: 30000 });
    R.check('signed in: the visitor facts are gone, the apply button stays', await page.locator('section[aria-label="FamaMennou"]').count() === 0 && await page.getByRole('button', { name: /Postuler|Apply/ }).count() >= 1);
    await env.close();
  }
  {
    const env = await launch({ lang: 'ar', theme: 'dark', viewport: { width: 390, height: 844 }, dpr: 2 });
    const { page, mock, issues } = env; all.push(issues);
    wireShared(mock);
    await openApp(page, '/project/5');
    await page.waitForSelector('h1', { timeout: 30000 });
    const sw = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: innerWidth, dir: document.documentElement.dir }));
    R.check('Arabic on a phone: right-to-left and no sideways scroll', sw.dir === 'rtl' && sw.sw <= sw.iw, sw);
    const back = await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find(x => /رجوع|Retour|Back/.test(x.textContent)); const r = b.getBoundingClientRect(); return { top: Math.round(r.top), headerBottom: Math.round(document.querySelector('header').getBoundingClientRect().bottom), hit: b.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)) }; });
    R.check('Arabic on a phone: Back is below the header and clickable', back.top >= back.headerBottom && back.hit, back);
    await page.screenshot({ path: path.join(OUT, 'project_shared_ar_phone_dark.png'), fullPage: true });
    await env.close();
  }

  R.check('no console errors or uncaught exceptions anywhere', all.every(a => a.length === 0), all.flat());
  R.done();
})().catch(e => { console.error(e); process.exit(1); });
