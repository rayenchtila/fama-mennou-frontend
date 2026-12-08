// Screenshots of the new screens for a visual review: phone width, Arabic (RTL), dark theme.
// Clients now sign up with Google only, so the e-mail code screen is reached through the freelancer sign-up
// (profile → identity document → "Create my account"); the client screen and the home "Add your project" section have their own shots.
const { launch, openApp, samplePng, OUT } = require('./harness');
const path = require('path');

const DIALOG = '[role=dialog][aria-labelledby="auth-title"]';
const settle = (page, ms = 700) => page.waitForTimeout(ms);
const L = {
  en: { cta: 'Post a request', ctaShort: 'Post', client: 'Client', next: 'Continue', create: 'Create my account', male: 'Male' },
  ar: { cta: 'انشر طلباً', ctaShort: 'انشر', client: 'عميل', next: 'متابعة', create: 'إنشاء حسابي', male: 'ذكر' },
  fr: { cta: 'Publier un besoin', ctaShort: 'Publier', client: 'Client', next: 'Continuer', create: 'Créer mon compte', male: 'Homme' },
};
const input = (page, name) => page.locator(`${DIALOG} input[name="${name}"]`);
const tick = (page) => page.locator(`${DIALOG} label:has(input[type=checkbox]) > span[aria-hidden]`).first().click();
// Scoped to the dialog and matched on the whole name: the page behind it has its own "Continue with Google to publish" button.
const button = (page, lang, key) => page.locator(DIALOG).getByRole('button', { name: L[lang][key], exact: true });

async function open(page, lang) {
  const narrow = (page.viewportSize() || {}).width < 400;   // the header shows the short label on a narrow phone
  await page.locator('header').getByRole('button', { name: narrow ? L[lang].ctaShort : L[lang].cta, exact: true }).first().click();
  await page.waitForSelector(DIALOG, { timeout: 8000 });
  await settle(page, 700);
}
async function step1(page, lang) {
  await input(page, 'name').fill(lang === 'ar' ? 'ياسمين بن صالح' : 'Yasmine Ben Salah');
  await input(page, 'email').fill('yasmine.test@example.com');
  await input(page, 'new-password').fill('Secret#123');
  await input(page, 'confirm-password').fill('Secret#123');
  await page.locator(`${DIALOG} select[name="region"]`).selectOption({ index: 1 });
  await input(page, 'bday').fill('1995-04-02');
  await button(page, lang, 'male').click();
  await input(page, 'skills').fill('React');
}
async function toDocuments(page, lang) {
  await open(page, lang); await step1(page, lang);
  await button(page, lang, 'next').click(); await settle(page, 1000);
}
async function toCodeScreen(page, lang) {
  await toDocuments(page, lang);
  const png = samplePng('v-doc.png');
  await page.locator(`${DIALOG} input[type=file]:not([capture])`).nth(0).setInputFiles(png);
  await page.locator(`${DIALOG} input[type=file]:not([capture])`).nth(1).setInputFiles(png);
  await settle(page, 500);
  await tick(page);
  await button(page, lang, 'create').click();
  const code = page.locator(`${DIALOG} input[autocomplete="one-time-code"]`);
  await code.waitFor({ timeout: 10000 }); await settle(page, 900);
  return code;
}

(async () => {
  const shots = [];
  const shoot = async (page, tag, name, opts = {}) => { const f = path.join(OUT, `v-${tag}-${name}.png`); await page.screenshot({ path: f, ...opts }); shots.push(f); };
  for (const [lang, theme, vp, tag] of [['ar', 'dark', { width: 390, height: 844 }, 'ar-dark-phone'], ['en', 'light', { width: 390, height: 844 }, 'en-light-phone'], ['fr', 'dark', { width: 1024, height: 768 }, 'fr-dark-tablet']]) {
    // documents step
    {
      const env = await launch({ lang, theme, viewport: vp });
      const { page } = env;
      await openApp(page); await toDocuments(page, lang);
      await page.locator(`${DIALOG} fieldset label:has(input[value="passport"])`).click(); await settle(page, 300);
      await page.locator(`${DIALOG} input[type=file]:not([capture])`).nth(0).setInputFiles(samplePng('p.png')); await settle(page, 700);
      await shoot(page, tag, 'documents');
      await env.close();
    }
    // the client screen: Google and nothing else
    {
      const env = await launch({ lang, theme, viewport: vp });
      const { page } = env;
      await openApp(page); await open(page, lang);
      await button(page, lang, 'client').first().click(); await settle(page, 300);
      await page.waitForFunction(() => window.__ts && window.__ts.renders.some(r => r.action === 'google_signup'), null, { timeout: 8000 });
      await settle(page, 800);
      await shoot(page, tag, 'client-google');
      await env.close();
    }
    // code screen (with an error), then the login page after sign-up
    {
      const env = await launch({ lang, theme, viewport: vp });
      const { page } = env;
      await openApp(page);
      const code = await toCodeScreen(page, lang);
      await code.pressSequentially('4829', { delay: 40 }); await settle(page, 300);
      await shoot(page, tag, 'code-typing');
      await code.pressSequentially('11', { delay: 40 });
      await page.waitForSelector(`${DIALOG} [role=alert]`, { timeout: 5000 }); await settle(page, 200);
      await shoot(page, tag, 'code-wrong');
      await page.waitForTimeout(1000);
      await code.fill('482915');
      await page.locator(`${DIALOG} [data-testid="signup-notice"]`).waitFor({ timeout: 10000 }); await settle(page, 800);
      await shoot(page, tag, 'login-after');
      await env.close();
    }
    // the code accepted: the cells glow while the account is being created (the request is held open on purpose)
    {
      const env = await launch({ lang, theme, viewport: vp });
      const { page, mock } = env;
      await openApp(page);
      const code = await toCodeScreen(page, lang);
      mock.on('POST', /\/auth\/register/, () => ({ hang: true }));
      await code.fill('482915'); await settle(page, 1100);
      await shoot(page, tag, 'code-verified');
      await env.close();
    }
    // the home page "Add your project" section: at rest, then after pressing the button with nothing typed
    {
      const env = await launch({ lang, theme, viewport: vp });
      const { page } = env;
      await openApp(page);
      await page.evaluate(() => document.getElementById('add-project').scrollIntoView({ block: 'start' })); await settle(page, 1500);
      await shoot(page, tag, 'home-add-project');
      await page.locator('[data-testid="home-add-submit"]').click(); await settle(page, 600);
      await shoot(page, tag, 'home-add-project-errors');
      await env.close();
    }
  }
  console.log(shots.join('\n'));
})().catch(e => { console.error(e); process.exit(1); });
