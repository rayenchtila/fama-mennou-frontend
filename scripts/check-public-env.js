// Runs before every build. Everything named REACT_APP_* ends up in the public JavaScript file — even a variable no
// screen uses (reading ONE undefined REACT_APP_ variable makes the build copy ALL of them). So a secret under such a
// name is a published secret: the build stops here instead.
const fs = require('fs');
const path = require('path');

// Same precedence as the build: a variable already set outside wins over the files, then .local files over plain ones.
const vars = { ...process.env };
for (const f of ['.env.production.local', '.env.local', '.env.production', '.env']) {
  const file = path.join(__dirname, '..', f);
  if (!fs.existsSync(file)) continue;
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = /^\s*(REACT_APP_\w+)\s*=\s*(.*?)\s*$/.exec(line);
    if (m && !(m[1] in vars)) vars[m[1]] = m[2];
  }
}
// Public by design: they identify the site and protect nothing.
const PUBLIC = /^REACT_APP_(SUPABASE_ANON_KEY|TURNSTILE_SITE_KEY|GOOGLE_CLIENT_ID|SENTRY_DSN)$/;
const bad = Object.entries(vars).filter(([name, value]) => value && name.startsWith('REACT_APP_') && !PUBLIC.test(name)
  && (/SECRET|PASSWORD|PRIVATE|API_?KEY|TOKEN/.test(name) || /^["']?(sk-|sk_|AKIA|ghp_|xkeysib-)/.test(value)));

if (bad.length) {
  console.error(`\nBUILD STOPPED: ${bad.map(([n]) => n).join(', ')} would be published inside the website.\nRemove it from the .env files (and replace that key where it was created if a build was ever shared).\n`);
  process.exit(1);
}
