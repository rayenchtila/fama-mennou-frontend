# Sign-up flows — Playwright checks with the API mocked

These scripts drive the real React app in a real Chromium, with **every `/api` call answered by an in-memory mock**.
They never contact the Famamennou API, its database or Cloudflare's production keys, and they never start the backend
(the backend's schedulers send real e-mails — it must not be started for tests).

They sit beside the older `*.spec.js` suite in `e2e/`, which needs a running API and is run with `npm run test:e2e`.
These are plain Node scripts (no runner), so `playwright test` ignores them.

## Run

```bash
# 1. a private dev server whose API address nothing listens on (so a test can never reach a real server)
PORT=3200 BROWSER=none REACT_APP_DEV_MODE=false \
  REACT_APP_API_URL=http://localhost:4010/api REACT_APP_SOCKET_URL=http://localhost:4010 \
  REACT_APP_TURNSTILE_SITE_KEY=1x00000000000000000000AA npx react-scripts start

# 2. in another terminal
node e2e/signup-mocked/run-all.js          # behaviour checks
node e2e/signup-mocked/run-all.js --all    # + contrast audit, e-mail render, screenshots (e2e/signup-mocked/out/)
node e2e/signup-mocked/t4_code_screen.js   # or any single script
```

`BASE_URL` (default `http://localhost:3200`) points the scripts at the dev server. On Windows PowerShell set the
variables with `$env:NAME='value'` first.

Three scripts (`t3`, `t6`, `t11`) also load a few **pure modules from the API repository** — its validators, document
check, Turnstile verification and e-mail template — so the browser's output is checked against the real server rules.
The API repo is expected next to this one (`../rayen-buisness BACKEND`); set `BACKEND_DIR` to put it elsewhere.

## What each script covers

| Script | Covers |
| --- | --- |
| `t1_open_once.js` | Sign Up opens the registration form directly, once, with no login flash — header button, hamburger menu, `/signup` and `/login` links; fr / en / ar; desktop and phone |
| `t2_client_signup.js` | The client sign-up screen is Google-only: no fields at all (no name, e-mail, password, region, terms box, profile step), one Google button and a plain-words consent line in fr / en / ar (right-to-left), the freelancer form is still the full two-step wizard, phone layout |
| `t3_freelancer_signup.js` | Two-step wizard, date of birth 18–56 counted from the real date (boundaries), four document kinds and their photos, masking note, pasted code verifies by itself; the payload is run through the real API validators |
| `t4_code_screen.js` | Wrong / locked / expired codes, resend, network failure and the manual button, "too soon" / "too many" / "taken" answers, captcha failures, dev-only Copy panel, a refusal after the code costs no second code |
| `t5_google_signup.js` | Client sign-up with Google in one tap: `/auth/google` carries `signup:true` + a "google_signup" Turnstile token and no region, then the ordinary log-in call signs the new client in (no second tap, no approval screen); the fallback to the log-in page; age refusal; an existing account just signs in; the log-in tab with an unregistered Google address asks first, then creates in one tap |
| `t6_turnstile_real.js` | The real Turnstile widget (Cloudflare's published test key; a small visible box) → a real token → the API's `verifyTurnstile` against Cloudflare's real siteverify (test secrets). Needs internet |
| `t7_onboarding.js` | A freelancer completing their profile lands on Hire a Freelancer with their own card pinned; a refused save says why; the short bio's label and limit |
| `t8_first_word.js` | Pages built from people with made-up surnames: none shows more than the first word (text, title, meta, structured data) |
| `t9_contrast.js` | WCAG AA contrast of every text item on the sign-up screens (freelancer steps, Google-only client screen, log-in with an unregistered Google address, e-mail code states) and on the home "Add your project" section (rest, errors, filled), fr / en / ar, light and dark. `LANGS=en THEMES=dark node t9_contrast.js [screen,…]` narrows the run |
| `t10_admin_doc.js` | The admin identity review names the submitted document; one photo for one-sided kinds |
| `t13_forgot_password.js` | Password reset: a fresh single-use Turnstile token for every code request (including resend), the API's refusals are shown and never advance to step 2 |
| `t14_login_paths.js` | Log-in: token sent and re-armed per request, the API's refusals, a two-role account (no second captcha), a freelancer still under review |
| `t16_doc_photo_unreadable.js` | The identity-document photo is read and shrunk the moment it is picked: a file that becomes unreadable before the e-mailed code is typed (app switch, in-app browser) no longer breaks sign-up, and a photo the browser cannot read is refused on the document step in the visitor's language |
| `t17_client_dashboard.js` | Client dashboard with every project stage on screen: the four figures, the ordered to-do list, the progress rail (current / done step, verified glow), compact completed project, conversations with unread badge; empty / server-error → retry / pending client; phone (step counter, tap targets), Arabic (RTL rail order, plural strings), keyboard tabs, profile tab still sends the same PATCH, WCAG contrast light + dark |
| `t18_project_links.js` | `/projects?project=ID` lands on that project (page 2 included) once and highlights it; unknown id is harmless. `/project/:id` for an outside visitor: one brand lockup, content below the fixed header, Back reachable, the platform's verified facts + "Create account", gone once signed in; Arabic phone |
| `t19_core_flows.js` | The business flows against the mock, **checking the exact request bodies are unchanged**: publish a project (real dialog, labels, announced errors, named budget buttons, Escape), edit once, accept a proposal (confirmation dialog, safe default focus, Escape sends nothing), pay (method → proof upload through a mocked signed upload → `POST /project-payments`), payment states verified / pending / rejected in fr / en / ar with no French left, freelancer applies, a notification with an in-app link opens its page (an outside address never becomes a link), a chat message is sent; WCAG contrast of the dialogs and the payment form in light and dark |
| `t20_layouts.js` | Dashboard, notification panel, My Projects + payment panel, publish dialog, shared project page and `/clients` (English) at desktop 1440, tablet 820 and 1024, phone 390: no sideways scroll, every dialog/panel control ≥ 32 px tall on a phone, stored French durations read in English; screenshots in `out/layout_*.png` |
| `t21_freelancer_workspace.js` | The freelancer workspace in a browser: the four real figures (running missions, pending applications, unread messages, wallet balance), the "can I work yet?" logic per mission (client payment verified or not), a completed mission's credited amount, applications showing the client's budget (never the placeholder "1 TND"), availability saved at once (exact request) and put back when refused, profile / offers / settings, keyboard tabs and address, WCAG contrast of every tab in both themes, tablet / phone layouts, Arabic right-to-left with no French left |
| `t22_public_profile.js` | A public profile: first name only, real data only (no completed-project count, no rate), computed rating, named sections, one message button (sticky bar on a phone, inline from tablet), own-profile / empty / unknown states, contrast in both themes, Arabic |
| `t23_home_add_project.js` | Home "Add your project": three fields, announced errors, the draft kept on the device, Publish while signed out opens the client Google sign-up and sends nothing, the project is published once (with the new client's token) only after the sign-in and the visitor lands on it, Escape withdraws the request, phone and Arabic layouts |
| `t24_home_motion.js` | The Home motion identity and its background, in a real browser: no old animation left (everything moving is ours), reveals wait until seen and never stay hidden, the hero words arrive and dock (caught in flight), figures read as real numbers; the "Allô ?" background at 1440/1600/1920 (caller and studio clear of the form, lines of the call on screen, never catches a tap) and as a band + sky wash at 1439 → 360; the story follows the scroll (night/worry → answer → morning/relief, sun rises, playhead and cube move) and eases then stops by itself; reduced motion (held at "answered", nothing running); Arabic (roles mirror, caller still faces the page); dark theme; scrolling with the CPU slowed 4×/6× (frame times, long tasks). `PERF_ONLY=1 PERF_STRICT=1` against a production build gives the real numbers |
| `t11_email.js` | Renders the sign-up code e-mail (large selectable code) |
| `t12_visual.js` | Screenshots of the new screens on a phone, in Arabic and in dark mode: documents step, Google-only client screen, e-mail code (typing / wrong / verified), log-in after sign-up, home "Add your project" (rest and errors) |

`harness.js` holds the shared pieces: the mock API (`makeMock`), the Turnstile and Google script stubs, a generated PNG
for document photos, and a tiny check reporter.
