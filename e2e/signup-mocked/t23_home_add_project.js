// Home page "Add your project": a visitor fills the form BEFORE having an account, is asked for Google, and the project they
// wrote is published only once a client is signed in — with the session's token — and they land on it. Real browser, API mocked.
// Also: the section on a phone and in Arabic (no sideways scroll, touch targets), Escape withdraws the request.
const { launch, createReport, openApp, OUT } = require('./harness');
const path = require('path');

const DIALOG = '[role=dialog][aria-labelledby="auth-title"]';
const settle = (page, ms = 500) => page.waitForTimeout(ms);
const NEW_CLIENT = { email: 'nour.client@gmail.com', name: 'Nour Gharbi', role: 'client', cin_status: 'approved', cin_verified: true, status_seen: true };
const TYPED = { title: 'Site vitrine pour mon atelier', description: 'Deux pages, en français et en arabe.', budget: '450', experience: '3-5 ans', period: 'De 1 à 2 semaines' };
const formOf = (page) => page.locator('#add-project form');

async function fill(page, { lists = true } = {}) {
  await formOf(page).locator('[name="title"]').fill(TYPED.title);
  await formOf(page).locator('[name="description"]').fill(TYPED.description);
  await formOf(page).locator('[name="budget"]').fill(TYPED.budget);
  if (lists) {
    await formOf(page).locator('[name="experience"]').selectOption(TYPED.experience);
    await formOf(page).locator('[name="period"]').selectOption(TYPED.period);
  }
}

(async () => {
  const R = createReport('Home: add your project');

  {
    const env = await launch({ lang: 'en' });
    const { page, mock, issues } = env;
    await openApp(page);
    mock.on('POST', /\/auth\/google$/, (body) => body.signup
      ? { status: 201, json: { success: true, registered: true } }
      : { status: 200, json: { success: true, user: NEW_CLIENT, accessToken: 'tok-nour' } });
    mock.on('POST', /\/api\/projects$/, (body) => ({ status: 200, json: { id: 77, ...body } }));

    R.section('The section (desktop)');
    await page.waitForSelector('#add-project', { timeout: 15000 });
    const sec = await page.locator('#add-project').boundingBox();
    R.check('it sits right under the hero, in the first screens of the page', sec && sec.y < 1100, sec);
    R.eq('a heading, five fields (title, description, budget, experience, period) and one button', [
      await page.locator('#add-project h2').count(), await formOf(page).locator('[name="title"], [name="description"], [name="budget"], [name="experience"], [name="period"]').count(), await formOf(page).locator('button[type=submit]').count()], [1, 5, 1]);
    R.eq('every field is marked required — nothing says "optional"', [
      await formOf(page).locator('label:has-text("*")').count(), /optional/i.test(await formOf(page).innerText())], [5, false]);
    R.check('the button says Google, the note says nothing is created before', /Continue with Google to publish/.test(await formOf(page).locator('button[type=submit]').innerText()) && /No account is created before that/.test(await page.locator('#add-project').innerText()));
    await page.locator('#add-project').scrollIntoViewIfNeeded();
    await settle(page, 600);
    await page.screenshot({ path: path.join(OUT, 't23-home-add-project.png') });

    R.section('Incomplete → told, nothing opens');
    await formOf(page).locator('button[type=submit]').click();
    await settle(page, 300);
    R.eq('five announced errors', await formOf(page).locator('[role=alert]').count(), 5);
    R.eq('no dialog, no project sent, no account created', [await page.locator(DIALOG).count(), mock.callsTo(/\/api\/projects$/, 'POST').length, mock.callsTo(/\/auth\/google$/, 'POST').length], [0, 0, 0]);

    R.section('Experience and period are required too');
    await fill(page, { lists: false });
    await formOf(page).locator('button[type=submit]').click();
    await settle(page, 300);
    R.eq('only the two lists are flagged', await formOf(page).locator('[role=alert]').count(), 2);
    R.eq('the first list is focused', await page.evaluate(() => document.activeElement && document.activeElement.name), 'experience');
    R.eq('still no dialog, no project, no account', [await page.locator(DIALOG).count(), mock.callsTo(/\/api\/projects$/, 'POST').length, mock.callsTo(/\/auth\/google$/, 'POST').length], [0, 0, 0]);

    R.section('Filled → Google → published');
    await fill(page);
    await formOf(page).locator('button[type=submit]').click();
    await page.waitForSelector(DIALOG, { timeout: 8000 });
    await settle(page, 450);
    R.check('the dialog is the CLIENT sign-up: Google, no fields', await page.locator(DIALOG).getByRole('button', { name: /Sign up with Google/ }).isVisible() && (await page.locator(`${DIALOG} input, ${DIALOG} select`).count()) === 0);
    R.eq('nothing sent yet (no account, no project)', [mock.callsTo(/\/api\/projects$/, 'POST').length, mock.callsTo(/\/auth\/google$/, 'POST').length], [0, 0]);
    R.check('the draft is on the device', (await page.evaluate(() => localStorage.getItem('fm_project_draft'))).includes('Site vitrine'));
    await page.screenshot({ path: path.join(OUT, 't23-google-dialog.png') });
    await page.locator(DIALOG).getByRole('button', { name: /Sign up with Google/ }).click();
    await page.waitForURL(/\/projects\?project=77/, { timeout: 15000 });
    const posts = mock.callsTo(/\/api\/projects$/, 'POST');
    R.eq('the project was sent once, as written', [posts.length, posts[0] && posts[0].body.title, posts[0] && posts[0].body.budget, posts[0] && posts[0].body.description], [1, TYPED.title, '450', TYPED.description]);
    R.eq('…with its experience level and period', [posts[0] && posts[0].body.experience, posts[0] && posts[0].body.period], [TYPED.experience, TYPED.period]);
    R.eq('…with the new client\'s session', posts[0] && posts[0].auth, 'Bearer tok-nour');
    const google = mock.callsTo(/\/auth\/google$/);
    R.eq('the account was created first, then signed in', google.map(c => !!c.body.signup), [true, false]);
    R.check('…and the project came after the sign-in', mock.calls.indexOf(posts[0]) > mock.calls.indexOf(google[1]));
    R.eq('the draft is spent', await page.evaluate(() => [localStorage.getItem('fm_project_draft'), sessionStorage.getItem('fm_project_publish_intent')]), [null, null]);
    R.eq('the dialog is gone', await page.locator(DIALOG).count(), 0);
    R.eq('page errors', issues, []);
    await env.close();
  }

  {
    R.section('Escape withdraws the request, the draft stays');
    const env = await launch({ lang: 'en' });
    const { page, mock } = env;
    await openApp(page);
    mock.on('POST', /\/api\/projects$/, (body) => ({ status: 200, json: { id: 78, ...body } }));
    await page.waitForSelector('#add-project', { timeout: 15000 });
    await fill(page);
    await formOf(page).locator('button[type=submit]').click();
    await page.waitForSelector(DIALOG, { timeout: 8000 });
    await settle(page, 400);
    await page.keyboard.press('Escape');
    await page.waitForSelector(DIALOG, { state: 'detached', timeout: 5000 });
    R.eq('intent withdrawn, draft kept', await page.evaluate(() => [sessionStorage.getItem('fm_project_publish_intent'), !!localStorage.getItem('fm_project_draft')]), [null, true]);
    R.eq('nothing was published', mock.callsTo(/\/api\/projects$/, 'POST').length, 0);
    await env.close();
  }

  for (const [label, opts] of [['Phone (390 px)', { lang: 'en', viewport: { width: 390, height: 800 }, dpr: 2 }], ['Arabic, right-to-left (desktop)', { lang: 'ar' }]]) {
    R.section(label);
    const env = await launch(opts);
    const { page, issues } = env;
    await openApp(page);
    await page.waitForSelector('#add-project', { timeout: 15000 });
    await page.locator('#add-project').scrollIntoViewIfNeeded();
    await settle(page, 700);
    R.eq('no sideways scroll', await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);
    const small = await page.evaluate(() => [...document.querySelectorAll('#add-project input:not([type=hidden]), #add-project select, #add-project textarea, #add-project button')]
      .map(el => ({ el: (el.name || el.textContent || el.tagName).trim().slice(0, 24), h: Math.round(el.getBoundingClientRect().height) })).filter(x => x.h < 36));
    R.eq('every field and button is at least 36 px tall', small, []);
    const box = await page.locator('#add-project .ds-card').boundingBox();
    R.check('the card fits inside the screen', box && box.x >= 0 && box.x + box.width <= (opts.viewport ? opts.viewport.width : 1440) + 1, box);
    if (opts.lang === 'ar') R.eq('the page reads right-to-left', await page.evaluate(() => document.documentElement.dir || document.body.dir), 'rtl');
    if (opts.lang === 'ar') R.check('the section is in Arabic', /أضف مشروعك في أقل من دقيقة/.test(await page.locator('#add-project').innerText()));
    await page.screenshot({ path: path.join(OUT, opts.lang === 'ar' ? 't23-home-add-project-ar.png' : 't23-home-add-project-phone.png') });
    R.eq('page errors', issues, []);
    await env.close();
  }

  R.done();
})().catch(e => { console.error(e); process.exit(1); });
