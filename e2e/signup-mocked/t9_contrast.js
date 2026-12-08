// WCAG AA contrast of every text item on the sign-up screens and on the home "Add your project" section,
// in fr / en / ar, light and dark.
//   node t9_contrast.js [screen,screen,…]      LANGS=en,fr THEMES=dark node t9_contrast.js …   (both narrow the run)
// Clients now sign up with Google only, so the e-mail code screen is reached the way a freelancer reaches it
// (profile → identity document → "Create my account"), and the client screen itself is audited separately.
const { launch, openApp, samplePng } = require('./harness');
const { collect, pixelRatio } = require('./contrast');

const DIALOG = '[role=dialog][aria-labelledby="auth-title"]';
const settle = (page, ms = 600) => page.waitForTimeout(ms);
const L = {
  en: { cta: 'Post a request', client: 'Client', login: 'Log in', next: 'Continue', create: 'Create my account', male: 'Male' },
  fr: { cta: 'Publier un besoin', client: 'Client', login: 'Connexion', next: 'Continuer', create: 'Créer mon compte', male: 'Homme' },
  ar: { cta: 'انشر طلباً', client: 'عميل', login: 'تسجيل الدخول', next: 'متابعة', create: 'إنشاء حسابي', male: 'ذكر' },
};

async function openSignup(page, lang) {
  await page.locator('header').getByRole('button', { name: L[lang].cta, exact: true }).first().click();
  await page.waitForSelector(DIALOG, { timeout: 8000 });
  await settle(page, 700);
}
const input = (page, name) => page.locator(`${DIALOG} input[name="${name}"]`);
// A page behind the dialog may carry its own "Continue …" button (the home form says "Continue with Google to publish"),
// so every lookup is scoped to the dialog and matches the whole accessible name.
const inDialog = (page, lang, key) => page.locator(DIALOG).getByRole('button', { name: L[lang][key], exact: true });
async function fillFreelancerStep1(page, lang) {
  await input(page, 'name').fill('Yasmine Ben Salah');
  await input(page, 'email').fill('yasmine.test@example.com');
  await input(page, 'new-password').fill('Secret#123');
  await input(page, 'confirm-password').fill('Secret#123');
  await page.locator(`${DIALOG} select[name="region"]`).selectOption({ index: 1 });
  await input(page, 'bday').fill('1995-04-02');
  await inDialog(page, lang, 'male').click();
  await input(page, 'skills').fill('React');
}
const tick = (page) => page.locator(`${DIALOG} label:has(input[type=checkbox]) > span[aria-hidden]`).first().click();
const toDocuments = async (page, lang) => {
  await openSignup(page, lang); await fillFreelancerStep1(page, lang);
  await inDialog(page, lang, 'next').click(); await settle(page, 900);
};
const clickClient = async (page, lang) => { await inDialog(page, lang, 'client').first().click(); await settle(page, 300); };
const CODE_FIELD = `${DIALOG} input[autocomplete="one-time-code"]`;
const showHome = async (page, ms = 1600) => {
  await page.evaluate(() => document.getElementById('add-project').scrollIntoView({ block: 'start' }));
  await settle(page, ms);        // the section fades in once it is on screen: audit the settled state
};

const SCREENS = {
  'signup-step1-freelancer': async (page, lang) => { await openSignup(page, lang); await fillFreelancerStep1(page, lang); },
  'documents': async (page, lang) => {
    await toDocuments(page, lang);
    await page.locator(`${DIALOG} fieldset label:has(input[value="driving_license"])`).click(); await settle(page, 300);
    await page.locator(`${DIALOG} input[type=file]:not([capture])`).nth(0).setInputFiles(samplePng('a.png'));
    await settle(page, 600);
  },
  'documents-error': async (page, lang) => {
    await toDocuments(page, lang);
    await tick(page);
    await inDialog(page, lang, 'create').click(); await settle(page, 700);
  },
  // The client screen: the Google button, why Google, the consent line, the Turnstile widget.
  'client-google-only': async (page, lang) => {
    await openSignup(page, lang); await clickClient(page, lang);
    await page.waitForFunction(() => window.__ts && window.__ts.renders.some(r => r.action === 'google_signup'), null, { timeout: 8000 });
    await settle(page, 800);
  },
  'captcha-failed': async (page, lang) => {
    await openSignup(page, lang); await clickClient(page, lang);
    await page.evaluate(() => { window.__tsFail('300030'); }); await settle(page, 800);
  },
  // Log-in tab, Google address with no account yet: the "Signed in with Google" strip + the one-tap "Create my account".
  'login-no-account': async (page, lang, mock) => {
    mock.on('POST', /\/auth\/google\/prefill/, () => ({ status: 200, json: { email: 'new.person@gmail.com', givenName: 'Nour', familyName: 'Gharbi' } }));
    mock.on('POST', /\/auth\/google$/, () => ({ status: 404, json: { error: 'noAccount' } }));
    await openSignup(page, lang);
    await inDialog(page, lang, 'login').first().click(); await settle(page, 500);   // the tab (a second "Log in" link sits further down)
    await page.locator(`${DIALOG} [data-testid="google-cta"]`).click();
    await page.locator(`${DIALOG} button`).filter({ hasText: L[lang].create }).first().waitFor({ timeout: 8000 });
    await settle(page, 700);
  },
  'code': async (page, lang) => {
    await toDocuments(page, lang);
    const png = samplePng('t9-doc.png');
    await page.locator(`${DIALOG} input[type=file]:not([capture])`).nth(0).setInputFiles(png);
    await page.locator(`${DIALOG} input[type=file]:not([capture])`).nth(1).setInputFiles(png);
    await settle(page, 500);
    await tick(page);
    await inDialog(page, lang, 'create').click();
    await page.locator(CODE_FIELD).waitFor({ timeout: 10000 }); await settle(page, 900);
  },
  'code-dev-panel': async (page, lang, mock) => {
    mock.sendCodeBody = () => ({ success: true, expiresIn: 600, resendIn: 45, devCode: '482915' });
    await SCREENS.code(page, lang, mock);
  },
  'code-wrong': async (page, lang, mock) => {
    await SCREENS.code(page, lang, mock);
    await page.locator(CODE_FIELD).fill('111111');
    await page.waitForSelector(`${DIALOG} [role=alert]`, { timeout: 5000 });
    await settle(page, 1300);   // the wrong digits clear themselves after 0.7 s; audit the settled state, not the transition
  },
  'code-success-glow': async (page, lang, mock) => {
    mock.on('POST', /\/auth\/register/, () => ({ status: 200, json: { success: true } }));
    await SCREENS.code(page, lang, mock);
    mock.on('POST', /\/auth\/register/, () => ({ hang: true }));  // never answers: the screen stays on "creating your account", cells glowing
    await page.locator(CODE_FIELD).fill('482915'); await settle(page, 900);
  },
  'login-after-signup': async (page, lang, mock) => {
    await SCREENS.code(page, lang, mock);
    await page.locator(CODE_FIELD).fill('482915');
    await page.locator(`${DIALOG} [data-testid="signup-notice"]`).waitFor({ timeout: 10000 }); await settle(page, 900);
  },
  // The home page "Add your project" section (visitor): at rest, with the five required-field errors, and filled in.
  'home-add-project': async (page) => { await showHome(page); },
  'home-add-project-errors': async (page) => {
    await showHome(page, 1200);
    await page.locator('[data-testid="home-add-submit"]').click(); await settle(page, 600);
  },
  'home-add-project-filled': async (page) => {
    await showHome(page, 1200);
    const form = page.locator('#add-project form');
    await form.locator('input[name="title"]').fill('Online shop for handmade soap');
    await form.locator('textarea[name="description"]').fill('A small shop with a catalogue, a cart and card payment.');
    await form.locator('button[aria-pressed]').nth(2).click();
    await form.locator('select').first().selectOption({ index: 1 });
    await form.locator('select').nth(1).selectOption({ index: 1 });
    await settle(page, 500);
  },
};
// Screens that are not the open dialog name the element to audit instead.
const ROOTS = { 'home-add-project': '#add-project', 'home-add-project-errors': '#add-project', 'home-add-project-filled': '#add-project' };

(async () => {
  let total = 0, bad = 0;
  const only = process.argv[2] ? process.argv[2].split(',') : null;
  const langs = (process.env.LANGS || 'en,fr,ar').split(',');
  const themes = (process.env.THEMES || 'light,dark').split(',');
  for (const lang of langs) {
    for (const theme of themes) {
      for (const [name, run] of Object.entries(SCREENS)) {
        if (only && !only.includes(name)) continue;
        const env = await launch({ lang, theme, viewport: { width: 1440, height: 1700 } });
        const { page, mock } = env;
        mock.on('POST', /\/auth\/register/, () => ({ status: 200, json: { success: true } }));
        try {
          await openApp(page);
          await run(page, lang, mock);
          const rows = await page.evaluate(collect, ROOTS[name]);
          const fails = [];
          for (const r of rows) {
            if (r.ratio >= r.need) continue;
            const px = await pixelRatio(page, r);
            if (px && px.ratio >= r.need) continue;
            if (r.brand) continue;
            fails.push({ ...r, px });
          }
          total += rows.length; bad += fails.length;
          console.log(`${lang}/${theme}/${name}: ${rows.length} text items, ${fails.length} below AA`);
          for (const f of fails) console.log(`     ${f.px ? f.px.ratio : f.ratio}:1 (need ${f.need}) ${f.size}px "${f.text}" [${f.cls}]${f.px ? ' bg ' + f.px.bg : ''}`);
        } catch (e) {
          bad++;
          console.log(`${lang}/${theme}/${name}: COULD NOT RENDER — ${String(e.message).split('\n')[0]}`);
        }
        await env.close();
      }
    }
  }
  console.log(`TOTAL ${total} text items, ${bad} problems`);
  process.exitCode = bad ? 1 : 0;
})().catch(e => { console.error(e); process.exit(1); });
