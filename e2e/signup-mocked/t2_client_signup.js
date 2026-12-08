// The CLIENT sign-up screen is Google-only: no name, e-mail, password, region, terms checkbox or profile-completion step —
// one button and a plain-words consent line, in French, English and Arabic (right-to-left), on a phone too.
// The freelancer's sign-up (full form, two steps, terms box) is untouched. The one-tap flow itself is in t5.
const { launch, createReport, openApp, OUT } = require('./harness');
const path = require('path');

const DIALOG = '[role=dialog][aria-labelledby="auth-title"]';
const settle = (page, ms = 500) => page.waitForTimeout(ms);
const WORDS = {
  en: { open: 'Post a request', client: 'Client', freelancer: 'Freelancer', google: /Sign up with Google/, consent: /By continuing with Google you agree to our Terms of Service and Privacy Policy/ },
  fr: { open: 'Publier un besoin', client: 'Client', freelancer: 'Freelance', google: /S'inscrire avec Google/, consent: /En continuant avec Google, vous acceptez nos Conditions d'utilisation et notre Politique de confidentialité/ },
  ar: { open: 'انشر طلباً', client: 'عميل', freelancer: 'مستقل', google: /التسجيل باستخدام Google/, consent: /بالمتابعة عبر Google، فإنك توافق على شروط الخدمة و ?سياسة الخصوصية/ },
};

async function openAs(page, lang, role) {
  const w = WORDS[lang];
  await page.locator('header').getByRole('button', { name: w.open, exact: true }).first().click();
  await page.waitForSelector(DIALOG, { timeout: 8000 });
  await settle(page, 450);
  await page.locator(DIALOG).getByRole('button', { name: w[role], exact: true }).first().click();
  await settle(page, 350);
}
const fieldCount = (page) => page.locator(`${DIALOG} input, ${DIALOG} select, ${DIALOG} textarea`).count();

(async () => {
  const R = createReport('Client sign-up is Google-only');

  for (const lang of ['en', 'fr', 'ar']) {
    const env = await launch({ lang });
    const { page, mock, issues } = env;
    await openApp(page);
    await openAs(page, lang, 'client');
    const w = WORDS[lang];

    R.section(`Client screen — ${lang}`);
    R.eq('no fields at all: no name, e-mail, password, region, or tick box', await fieldCount(page), 0);
    R.check('the Google button is the call to action', await page.locator(DIALOG).getByRole('button', { name: w.google }).isVisible());
    const consent = (await page.locator('[data-testid="google-consent"]').innerText()).replace(/\s+/g, ' ');
    R.check('consent is stated in plain words (no checkbox)', w.consent.test(consent), consent);
    R.eq('no stepper, and no second "complete your profile" step', await page.locator(`${DIALOG} ol > li`).count(), 0);
    R.eq('no sign-up call was made just by opening it', mock.callsTo(/\/auth\//).filter(c => !/refresh/.test(c.path)).length, 0);
    if (lang === 'ar') R.eq('Arabic reads right-to-left', await page.evaluate(() => document.documentElement.dir || document.body.dir), 'rtl');
    if (lang !== 'en') {
      const text = await page.locator(DIALOG).innerText();
      R.check('no English left on the screen', !/Sign up with Google|By continuing|Create my account/.test(text), text.slice(0, 200));
    }

    // The freelancer form is still the full form.
    await page.locator(DIALOG).getByRole('button', { name: w.freelancer, exact: true }).first().click();
    await settle(page, 400);
    R.check('switching to Freelancer brings the full form back (name, e-mail, password, date of birth, region, skills)', (await page.locator(`${DIALOG} input[name="name"], ${DIALOG} input[name="email"], ${DIALOG} input[name="new-password"], ${DIALOG} input[name="bday"], ${DIALOG} select[name="region"], ${DIALOG} input[name="skills"]`).count()) === 6);
    R.eq('…and the two-step wizard (profile, then identity document, where the terms box lives)', await page.locator(`${DIALOG} ol > li`).count(), 2);
    await page.locator(DIALOG).getByRole('button', { name: w.client, exact: true }).first().click();
    await settle(page, 400);
    R.eq('and back to Client: no fields again', await fieldCount(page), 0);
    if (lang === 'en') await page.screenshot({ path: path.join(OUT, 't2-client-google-only.png') });
    R.eq('page errors', issues, []);
    await env.close();
  }

  {
    R.section('Phone (390 px)');
    const env = await launch({ lang: 'en', viewport: { width: 390, height: 780 }, dpr: 2 });
    const { page } = env;
    await openApp(page);
    await page.locator('header').getByRole('button', { name: /Post a request|Post/ }).first().click();
    await page.waitForSelector(DIALOG, { timeout: 8000 });
    await settle(page, 450);
    await page.locator(DIALOG).getByRole('button', { name: 'Client', exact: true }).first().click();
    await settle(page, 350);
    const btn = page.locator(DIALOG).getByRole('button', { name: /Sign up with Google/ });
    const box = await btn.boundingBox();
    R.check('the Google button is at least 48 px tall (touch target) and fits the screen', box && box.height >= 48 && box.x >= 0 && box.x + box.width <= 390, box);
    R.eq('no sideways scroll', await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);
    await page.screenshot({ path: path.join(OUT, 't2-client-google-only-phone.png') });
    await env.close();
  }

  R.done();
})().catch(e => { console.error(e); process.exit(1); });
