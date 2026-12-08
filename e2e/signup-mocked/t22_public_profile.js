// A freelancer's public profile in a real browser (API mocked): real data only, accessibility, right-to-left, the sticky
// message bar on a phone and the inline one from tablet up, light and dark contrast.
const { launch, createReport, openApp, OUT } = require('./harness');
const { collect } = require('./contrast');
const path = require('path');

const VIEWER = {
  email: 'sami.client@example.com', name: 'Sami Ben Ali', role: 'client', region: 'Tunis', photo: null, cinStatus: 'approved', cinVerified: true,
  isAdmin: false, skills: null, portfolio: [], availability: 'available', registeredAt: '2026-09-01T10:00:00Z',
};
const NOUR = {
  email: 'nour.f@example.com', name: 'Nour Khelifi', role: 'freelancer', region: 'Sfax', photo: 'https://res.cloudinary.com/demo/image/upload/sample.jpg',
  title: 'UI designer', bio: 'I design calm interfaces for shops and small teams across Tunisia.', skills: 'Figma, UI, Motion, Branding', portfolio_url: 'https://nour.example.com',
  availability: 'busy', cin_status: 'approved', cin_verified: true, registered_at: '2026-03-01T10:00:00Z',
};
const BARE = { email: 'bare@example.com', name: 'Sami Ben Ali', role: 'freelancer', region: 'Tunis', cin_status: 'approved', cin_verified: true, registered_at: '2026-04-01T10:00:00Z' };
const REVIEWS = [
  { rating: 5, comment: 'Delivered early and the result was exactly what we asked for.', clientName: 'Amel Trabelsi', created_at: '2026-10-01T10:00:00Z' },
  { rating: 4, comment: 'Very good communication.', client_name: 'Karim Jlassi', created_at: '2026-09-12T10:00:00Z' },
];
const seed = u => `localStorage.setItem('fm_user', ${JSON.stringify(JSON.stringify(u))});`;
const nk = encodeURIComponent(NOUR.email);

function wire(mock, reviews = REVIEWS) {
  mock.on('GET', new RegExp(`^/api/reviews/${nk}$`), () => ({ status: 200, json: reviews }));
  mock.on('GET', /^\/api\/users(\/public)?$/, () => ({ status: 200, json: [NOUR, BARE] }));
}
const ready = page => page.waitForSelector('main h1', { timeout: 30000 });
const overflow = page => page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: innerWidth }));

(async () => {
  const R = createReport('Public freelancer profile');
  const all = [];

  R.section('Content and structure (desktop, French, light)');
  {
    const env = await launch({ lang: 'fr', theme: 'light', init: seed(VIEWER) });
    const { page, mock, issues } = env; all.push(issues);
    wire(mock);
    await openApp(page, `/profile/${nk}`);
    await ready(page);
    await page.waitForFunction(() => /4\.5/.test(document.body.innerText), null, { timeout: 15000 });
    const text = await page.locator('main').innerText();
    R.eq('the heading is the first word of the name', await page.locator('main h1').innerText(), 'Nour');
    R.check('no surname anywhere, for the person or the reviewers', !/Khelifi|Trabelsi|Jlassi/.test(await page.locator('body').innerText()));
    R.check('title, region, availability and bio are shown', /UI designer/.test(text) && /Sfax/.test(text) && /Occupé/.test(text) && /calm interfaces/.test(text));
    R.check('the e-mail address is not shown to another member', !/nour\.f@example\.com/.test(text));
    R.eq('the rating is computed from the reviews: (5 + 4) / 2', (await page.locator('dl dd').first().innerText()).trim(), '4.5');
    R.check('"2 avis" and the reviewers\' first names', /2 avis/.test(text) && /Amel/.test(text) && /Karim/.test(text));
    R.check('nothing the platform does not record (no completed-project count, no hourly rate)', !/projets? terminés?|completed projects|\/h\b|par heure/i.test(text));
    const regions = await page.locator('main section[aria-labelledby]').evaluateAll(els => els.map(e => e.getAttribute('aria-labelledby')));
    R.eq('named sections for assistive technology', regions, ['pp-skills', 'pp-portfolio', 'pp-reviews']);
    R.eq('exactly one h1', await page.locator('h1').count(), 1);
    R.check('the star rating reads as "4.5 sur 5", not five icons', await page.getByRole('img', { name: '4.5 sur 5' }).count() >= 1);
    const link = await page.locator('#pp-portfolio ~ a, section[aria-labelledby="pp-portfolio"] a').first().evaluate(a => ({ href: a.href, rel: a.rel, target: a.target }));
    R.check('the portfolio link opens in a new tab with rel="noopener noreferrer"', link.target === '_blank' && /noopener/.test(link.rel) && /noreferrer/.test(link.rel) && link.href === 'https://nour.example.com/', link);
    const cta = page.getByRole('link', { name: 'Envoyer un message' });
    R.eq('one message button, going to a chat with them', await cta.getAttribute('href'), `/messages?with=${nk}`);
    R.eq('…and only one', await cta.count(), 1);
    // keyboard
    await page.keyboard.press('Tab');
    R.check('the first Tab stop is inside the page content or header, not lost', await page.evaluate(() => !!document.activeElement && document.activeElement !== document.body));
    await page.screenshot({ path: path.join(OUT, 'profile_public_fr_light.png'), fullPage: true });
    await env.close();
  }

  R.section('Own profile, empty fields, unknown profile');
  {
    const env = await launch({ lang: 'fr', theme: 'light', init: seed({ ...VIEWER, email: NOUR.email, name: NOUR.name, role: 'freelancer' }) });
    const { page, mock, issues } = env; all.push(issues);
    wire(mock);
    await openApp(page, `/profile/${nk}`);
    await ready(page);
    const text = await page.locator('main').innerText();
    R.check('your own profile shows your e-mail, an edit link and no message button', /nour\.f@example\.com/.test(text) && await page.getByRole('link', { name: /Modifier le profil/ }).getAttribute('href') === '/dashboard?tab=profile' && await page.getByRole('link', { name: 'Envoyer un message' }).count() === 0);
    await env.close();

    const e2 = await launch({ lang: 'fr', theme: 'light', init: seed(VIEWER) });
    all.push(e2.issues);
    wire(e2.mock, []);
    await openApp(e2.page, `/profile/${encodeURIComponent(BARE.email)}`);
    await ready(e2.page);
    await e2.page.waitForFunction(() => /Aucun avis pour le moment/.test(document.body.innerText), null, { timeout: 15000 });
    const t2 = await e2.page.locator('main').innerText();
    R.check('empty bio, skills, portfolio and reviews each say so', /Aucune biographie/.test(t2) && /Aucune compétence/.test(t2) && /Aucun lien de portfolio/.test(t2) && /Aucun avis/.test(t2));
    R.check('no rating is invented for someone with no reviews', (await e2.page.locator('dl dd').first().innerText()).trim() === '—');
    await e2.close();

    const e3 = await launch({ lang: 'fr', theme: 'light', init: seed(VIEWER) });
    all.push(e3.issues);
    wire(e3.mock);
    await openApp(e3.page, '/profile/nobody%40example.com');
    await e3.page.getByText('Profil introuvable').waitFor({ timeout: 30000 });
    R.check('an unknown profile says so and offers a way back', await e3.page.getByRole('button', { name: 'Retour' }).count() === 1);
    await e3.close();
  }

  for (const theme of ['light', 'dark']) {
    R.section(`WCAG AA contrast (${theme})`);
    const env = await launch({ lang: 'fr', theme, init: seed(VIEWER) });
    const { page, mock, issues } = env; all.push(issues);
    wire(mock);
    await openApp(page, `/profile/${nk}`);
    await ready(page);
    await page.waitForFunction(() => /4\.5/.test(document.body.innerText), null, { timeout: 15000 });
    const rows = await page.evaluate(collect, 'main');
    const bad = rows.filter(r => r.ratio < r.need && !r.brand);
    R.check(`${rows.length} text items, none below AA`, bad.length === 0, bad.map(b => `${b.text} ${b.ratio}<${b.need} ${b.cls}`));
    await env.close();
  }

  for (const [name, viewport, theme] of [['tablet', { width: 820, height: 1180 }, 'light'], ['phone', { width: 390, height: 844 }, 'dark']]) {
    R.section(`${name} ${viewport.width}×${viewport.height}`);
    const env = await launch({ lang: 'fr', theme, viewport, dpr: name === 'phone' ? 2 : 1, init: seed(VIEWER) });
    const { page, mock, issues } = env; all.push(issues);
    wire(mock);
    await openApp(page, `/profile/${nk}`);
    await ready(page);
    await page.waitForFunction(() => /4\.5/.test(document.body.innerText), null, { timeout: 15000 });
    const o = await overflow(page);
    R.check('no sideways scroll', o.sw <= o.iw, o);
    const cta = await page.getByRole('link', { name: 'Envoyer un message' }).evaluate(a => { const r = a.getBoundingClientRect(); const bar = a.parentElement; return { position: getComputedStyle(bar).position, h: Math.round(r.height), bottom: Math.round(r.bottom), vh: innerHeight }; });
    if (name === 'phone') R.check('on a phone the message button is a bar fixed to the bottom, 44 px or taller', cta.position === 'fixed' && cta.h >= 44 && cta.bottom <= cta.vh, cta);
    else R.check('from tablet up the message button sits inline under the content', cta.position === 'static', cta);
    if (name === 'phone') {
      const covered = await page.evaluate(() => { const last = document.querySelector('main section:last-of-type'); const r = last.getBoundingClientRect(); return { lastBottom: Math.round(r.bottom + scrollY), docH: document.documentElement.scrollHeight }; });
      R.check('the bar never hides content: the page has room below the last section', covered.docH - covered.lastBottom >= 60, covered);
    }
    await page.screenshot({ path: path.join(OUT, `profile_public_${name}.png`), fullPage: true });
    await env.close();
  }

  R.section('Arabic (RTL)');
  {
    const env = await launch({ lang: 'ar', theme: 'light', init: seed(VIEWER) });
    const { page, mock, issues } = env; all.push(issues);
    wire(mock);
    await openApp(page, `/profile/${nk}`);
    await ready(page);
    await page.waitForFunction(() => /4\.5/.test(document.body.innerText), null, { timeout: 15000 });
    const text = await page.locator('main').innerText();
    R.eq('right to left', await page.evaluate(() => document.documentElement.dir), 'rtl');
    R.check('section titles and labels are Arabic', /المهارات والخبرة/.test(text) && /التقييمات والمراجعات/.test(text) && /إرسال رسالة/.test(text) && !/Skills|Reviews|Send a message|Portfolio\b(?! )/.test(text.replace(/Nour|UI designer|Figma|UI|Motion|Branding|nour\.example\.com/g, '')), text.slice(0, 300));
    R.check('the rating reads in Arabic', await page.getByRole('img', { name: '4.5 من 5' }).count() >= 1);
    const o = await overflow(page);
    R.check('no sideways scroll', o.sw <= o.iw, o);
    await page.screenshot({ path: path.join(OUT, 'profile_public_ar_light.png'), fullPage: true });
    await env.close();
  }

  R.check('no console errors or uncaught exceptions anywhere', all.every(a => a.length === 0), all.flat());
  R.done();
})().catch(e => { console.error(e); process.exit(1); });
