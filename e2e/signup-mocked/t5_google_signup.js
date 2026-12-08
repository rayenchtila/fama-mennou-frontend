// A CLIENT signs up with Google and nothing else: one tap, no region, no terms box, no "complete your profile" step.
// The account is created (POST /auth/google with signup:true + a Turnstile "google_signup" token) and, because Google has just
// proved who it is, signed in at once with the same Google proof (a second, ordinary log-in call) — no second tap.
const { launch, createReport, openApp, OUT } = require('./harness');
const path = require('path');

const DIALOG = '[role=dialog][aria-labelledby="auth-title"]';
const input = (page, name) => page.locator(`${DIALOG} input[name="${name}"]`);
const settle = (page, ms = 500) => page.waitForTimeout(ms);
const KARIM = { email: 'karim.jlassi@gmail.com', name: 'Karim Jlassi', role: 'client', cin_status: 'approved', cin_verified: true, status_seen: false };

async function openClientSignup(page) {
  await page.locator('header').getByRole('button', { name: 'Post a request', exact: true }).first().click();
  await page.waitForSelector(DIALOG, { timeout: 8000 });
  await settle(page, 400);
  await page.locator(DIALOG).getByRole('button', { name: 'Client', exact: true }).first().click();
  await settle(page, 300);
}
const googleCalls = (mock) => mock.callsTo(/\/auth\/google$/);

(async () => {
  const R = createReport('Client sign-up with Google (one tap)');

  {
    const env = await launch({ lang: 'en' });
    const { page, mock, issues } = env;
    await openApp(page);
    // First call creates the account (no session); the second is the ordinary log-in of that account.
    mock.on('POST', /\/auth\/google$/, (body) => body.signup
      ? { status: 201, json: { success: true, registered: true, isNewAccount: true } }
      : { status: 200, json: { success: true, user: KARIM, accessToken: 'tok' } });
    await openClientSignup(page);

    R.section('The screen: Google and nothing else');
    R.check('the Google button is there', await page.locator(DIALOG).getByRole('button', { name: /Sign up with Google/ }).isVisible());
    R.eq('no name / e-mail / password / region fields', await page.locator(`${DIALOG} input, ${DIALOG} select, ${DIALOG} textarea`).count(), 0);
    R.eq('no checkbox to tick', await page.locator(`${DIALOG} input[type=checkbox]`).count(), 0);
    R.eq('no stepper and no "Create my account" button — the Google button is the whole step', [await page.locator(`${DIALOG} ol > li`).count(), await page.getByRole('button', { name: 'Create my account' }).count()], [0, 0]);
    const consent = await page.locator('[data-testid="google-consent"]').innerText();
    R.check('the terms are agreed to in plain words, not with a box', /By continuing with Google you agree to our Terms of Service and Privacy Policy/.test(consent), consent);
    R.eq('…with both links', [await page.locator('[data-testid="google-consent"] a[href="/terms"]').count(), await page.locator('[data-testid="google-consent"] a[href="/privacy"]').count()], [1, 1]);
    await page.waitForFunction(() => window.__ts.renders.some(r => r.action === 'google_signup'), null, { timeout: 8000 });
    R.check('the Turnstile widget belongs to the "google_signup" action', true);
    await page.screenshot({ path: path.join(OUT, 't5-google-only.png') });

    R.section('One tap');
    await page.locator(DIALOG).getByRole('button', { name: /Sign up with Google/ }).click();
    await page.waitForSelector(DIALOG, { state: 'detached', timeout: 10000 });
    await page.getByText(/Welcome, Karim!/).first().waitFor({ timeout: 8000 });
    R.check('the visitor is in — signed in and greeted by first name — after a single tap', true);
    const g = googleCalls(mock);
    R.eq('two /auth/google requests: create, then sign in', g.length, 2);
    R.eq('the first carries the Google token and the sign-up intent', [g[0].body.accessToken, g[0].body.signup], ['g-access-token', true]);
    R.check('…and a Turnstile token for "google_signup"', /^stub-token-google_signup-/.test(g[0].body.captchaToken || ''), g[0].body.captchaToken);
    R.check('…and NO region (it is not asked any more)', !('region' in g[0].body), Object.keys(g[0].body));
    R.check('the page never sends an e-mail or name of its own (the server re-derives them from Google)', !('email' in g[0].body) && !('name' in g[0].body), Object.keys(g[0].body));
    R.eq('the second is the ordinary log-in: the token and nothing else', g[1].body, { accessToken: 'g-access-token' });
    R.eq('no password log-in, no profile-completion call', [mock.callsTo(/\/auth\/login/).length, mock.callsTo(/\/auth\/google\/prefill/).length], [0, 0]);
    R.eq('no "your account was approved" screen stood in the way (dialog closed straight away)', await page.locator(DIALOG).count(), 0);
    R.eq('page errors', issues, []);
    await env.close();
  }

  {
    R.section('The account is created but the immediate sign-in fails → the log-in page, as before');
    const env = await launch({ lang: 'en' });
    const { page, mock } = env;
    await openApp(page);
    mock.on('POST', /\/auth\/google$/, (body) => body.signup
      ? { status: 201, json: { success: true, registered: true, isNewAccount: true } }
      : { status: 500, json: { error: 'serverError' } });
    await openClientSignup(page);
    await page.locator(DIALOG).getByRole('button', { name: /Sign up with Google/ }).click();
    await page.getByRole('heading', { name: 'Welcome back' }).waitFor({ timeout: 10000 });
    R.check('the log-in title is shown', true);
    R.check('a notice says the account now exists', (await page.locator('[data-testid="signup-notice"]').count()) === 1);
    R.eq('no session was started', await page.evaluate(() => Object.keys(localStorage).filter(k => /token|session|user/i.test(k) && k !== 'fm_device_id')), []);
    R.eq('one dialog', await page.locator(DIALOG).count(), 1);
    await env.close();
  }

  {
    R.section('Google account outside the age range');
    const env = await launch({ lang: 'en' });
    const { page, mock } = env;
    await openApp(page);
    mock.on('POST', /\/auth\/google$/, () => ({ status: 403, json: { error: 'ageNotAllowed' } }));
    await openClientSignup(page);
    await page.locator(DIALOG).getByRole('button', { name: /Sign up with Google/ }).click();
    await page.waitForFunction(() => /18/.test(document.body.innerText) && /56/.test(document.body.innerText), null, { timeout: 8000 });
    const msg = (await page.locator(`${DIALOG} [role=alert]`).allInnerTexts()).join(' ');
    R.check('"ageNotAllowed" is explained (18–56), and the person is not signed in', /18/.test(msg) && /56/.test(msg), msg);
    R.eq('still on the sign-up screen, and one request only', [await page.getByRole('button', { name: /Sign up with Google/ }).count(), googleCalls(mock).length], [1, 1]);
    await env.close();
  }

  {
    R.section('Tapping "Sign up" for an address that already has an account just signs it in');
    const env = await launch({ lang: 'en' });
    const { page, mock } = env;
    await openApp(page);
    mock.on('POST', /\/auth\/google$/, () => ({ status: 200, json: { success: true, user: { ...KARIM, status_seen: true }, accessToken: 'tok' } }));
    await openClientSignup(page);
    await page.locator(DIALOG).getByRole('button', { name: /Sign up with Google/ }).click();
    await page.waitForSelector(DIALOG, { state: 'detached', timeout: 10000 });
    await page.getByText(/Welcome, Karim!/).first().waitFor({ timeout: 8000 });
    R.eq('a single request (the server answered with the account, no second call)', googleCalls(mock).length, 1);
    await env.close();
  }

  {
    R.section('Google sign-in with an existing account keeps working (log-in tab)');
    const env = await launch({ lang: 'en' });
    const { page, mock } = env;
    await openApp(page);
    mock.on('POST', /\/auth\/google$/, () => ({ status: 200, json: { user: { ...KARIM, status_seen: true }, accessToken: 'tok' } }));
    await page.locator('header').getByRole('button', { name: 'Log in', exact: true }).click();
    await page.waitForSelector(DIALOG, { timeout: 8000 });
    await settle(page, 400);
    await page.locator(DIALOG).getByRole('button', { name: /Continue with Google/ }).click();
    await page.waitForSelector(DIALOG, { state: 'detached', timeout: 10000 });
    await page.getByText(/Welcome, Karim!/).first().waitFor({ timeout: 8000 });
    R.check('log-in with Google logs in and greets with the FIRST word only', true);
    await env.close();
  }

  {
    R.section('Log-in tab with a Google address nobody registered: ask first, then create in one tap');
    const env = await launch({ lang: 'en' });
    const { page, mock } = env;
    await openApp(page);
    mock.on('POST', /\/auth\/google\/prefill/, () => ({ status: 200, json: { email: 'new.person@gmail.com', givenName: 'Nour', familyName: 'Gharbi' } }));
    let accountMade = false;
    mock.on('POST', /\/auth\/google$/, (body) => {
      if (body.signup) { accountMade = true; return { status: 201, json: { success: true, registered: true } }; }
      return accountMade
        ? { status: 200, json: { user: { ...KARIM, name: 'Nour Gharbi', email: 'new.person@gmail.com' }, accessToken: 'tok' } }
        : { status: 404, json: { error: 'noAccount' } };
    });
    await page.locator('header').getByRole('button', { name: 'Log in', exact: true }).click();
    await page.waitForSelector(DIALOG, { timeout: 8000 });
    await settle(page, 400);
    await page.locator(DIALOG).getByRole('button', { name: /Continue with Google/ }).click();
    await page.waitForFunction(() => /Signed in with Google/.test(document.body.innerText), null, { timeout: 8000 });
    const t = await page.locator(DIALOG).innerText();
    R.check('the page says so, shows the address, and asks nothing about a region or terms', t.includes('new.person@gmail.com') && /no client account for this Google address/i.test(t), t.slice(0, 400));
    R.eq('no region / terms fields', await page.locator(`${DIALOG} select, ${DIALOG} input[type=checkbox]`).count(), 0);
    R.eq('nothing was created yet', googleCalls(mock).filter(c => c.body.signup).length, 0);
    await page.getByRole('button', { name: 'Create my account' }).click();
    await page.waitForSelector(DIALOG, { state: 'detached', timeout: 10000 });
    const created = googleCalls(mock).filter(c => c.body.signup);
    R.eq('one creation request, with the token and a "google_signup" Turnstile token, and no region', [created.length, /^stub-token-google_signup-/.test(created[0].body.captchaToken || ''), 'region' in created[0].body], [1, true, false]);
    await page.getByText(/Welcome, Nour!/).first().waitFor({ timeout: 8000 });
    R.check('then the account is signed in', true);
    await env.close();
  }

  R.done();
})().catch(e => { console.error(e); process.exit(1); });
