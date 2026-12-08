// Home motion identity ("Rapprochement") and the background ("Allô ?") in a real browser, API mocked.
// See README: start the private dev server on :3200 first.
//   BASE_URL=http://localhost:3200 node e2e/signup-mocked/t24_home_motion.js
//   SKIP_PERF=1 …   everything except the performance section
//   PERF_ONLY=1 [PERF_STRICT=1] …   only the performance section (point BASE_URL at a production build for real numbers)
const path = require('path');
const { launch, createReport, openApp, OUT } = require('./harness');

const R = createReport('Home motion identity and background');
const FREELANCERS = ['Yasmine', 'Ines', 'Aziz', 'Karim'].map((n, i) => ({ email: `f${i}@sample.test`, name: `${n} Sample`, title: ['Designer UI/UX', 'Traductrice', 'Monteur vidéo', 'Développeur'][i], region: 'Tunis', skills: ['A', 'B'], bio: 'Sample bio.', agg_rating: 4.5, agg_review_count: 3, availability: 'available' }));
const PROJECTS = [1, 2, 3, 4, 5, 6].map(i => ({ id: i, title: `Projet ${i}`, description: 'Description.', budget: String(i * 300), period: '3 semaines', status: 'open', client_email: `c${i}@sample.test` }));
const COURSES = [1, 2, 3].map(i => ({ id: i, title: `Cours ${i}`, instructor_name: 'Karim Sample', full_price: i * 40, discount_pct: 0, total_students: 10 * i, avg_rating: 4.5, category: 'Technology', created_at: '2026-01-01' }));

function sample(mock) {
  mock.on('GET', /^\/api\/users\/public\/freelancers\/stats/, () => ({ status: 200, json: { verified_freelancers: 128, regions_covered: 14, reviews_received: 57 } }));
  mock.on('GET', /^\/api\/users\/public\/freelancers$/, () => ({ status: 200, json: { rows: FREELANCERS, total: 4, totalPages: 1, page: 1 } }));
  mock.on('GET', /^\/api\/projects\/browse\/open\/stats/, () => ({ status: 200, json: { open_projects: 23, active_clients: 41, regions_covered: 9, proposals_sent: 212 } }));
  mock.on('GET', /^\/api\/projects\/browse\/open$/, () => ({ status: 200, json: { rows: PROJECTS, total: 23, totalPages: 4, page: 1 } }));
  mock.on('GET', /^\/api\/courses$/, () => ({ status: 200, json: COURSES }));
  mock.on('GET', /^\/api\/advertisements\/active$/, () => ({ status: 200, json: [] }));
}
async function open(opts = {}) {
  const env = await launch(opts);
  sample(env.mock);
  if (opts.reduce) await env.page.emulateMedia({ reducedMotion: 'reduce' });
  await openApp(env.page);
  await env.page.waitForTimeout(700);
  return env;
}
async function scrollThrough(page, dir = 'down') {
  const h = await page.evaluate(() => document.documentElement.scrollHeight);
  const ys = []; for (let y = 0; y <= h; y += 380) ys.push(y);
  if (dir === 'up') ys.reverse();
  for (const y of ys) { await page.evaluate(v => window.scrollTo(0, v), y); await page.waitForTimeout(110); }
}
const lum = hex => { const c = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(v => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const rgbToHex = s => '#' + s.match(/\d+/g).slice(0, 3).map(n => (+n).toString(16).padStart(2, '0')).join('');
const ty = m => (m && m !== 'none' ? +m.match(/matrix\(([^)]*)\)/)[1].split(',')[5] : 0);
const tx = m => (m && m !== 'none' ? +m.match(/matrix\(([^)]*)\)/)[1].split(',')[4] : 0);

// the picture, read at the current scroll position
const readStory = page => page.evaluate(() => {
  const st = document.querySelector('.fm-stage-fixed');
  const op = sel => parseFloat(getComputedStyle(document.querySelector(sel)).opacity);
  const tf = sel => getComputedStyle(document.querySelector(sel)).transform;
  return {
    p: +st.style.getPropertyValue('--p'), dawn: op('.fm-sky-1'), day: op('.fm-sky-2'), cityNight: op('.fm-city-night'),
    q: op('.fm-say-q'), dots: op('.fm-say-dots'), a: op('.fm-say-a'), thanks: op('.fm-say-thanks'),
    head: tf('.fm-head'), arm: tf('.fm-arm-u'), forearm: tf('.fm-arm-f'), sun: tf('.fm-par-sun'), play: tf('.fm-playhead'), cube: tf('.fm-cube-scroll'),
  };
});
async function scrollToFraction(page, f, wait = 1500) {
  await page.evaluate(v => window.scrollTo(0, (document.documentElement.scrollHeight - innerHeight) * v), f);
  await page.waitForTimeout(wait);
}

(async () => {
  if (!process.env.PERF_ONLY) {
    // ── 1 ───────────────────────────────────────────────────────────────────────────────────────────
    R.section('1 · The old animations are gone — everything that moves on Home belongs to the new system');
    {
      const env = await open({ lang: 'fr', theme: 'light', viewport: { width: 1920, height: 1000 } });
      const { page } = env;
      await scrollThrough(page); await page.waitForTimeout(1800);
      const r = await page.evaluate(() => ({
        names: [...new Set(document.getAnimations().map(a => a.animationName || `transition:${a.transitionProperty}`))],
        inlineMotion: [...document.querySelectorAll('.ds [style*="transform"], .ds [style*="opacity"]')].map(e => e.tagName + ':' + e.getAttribute('style')),
        framer: document.querySelectorAll('[data-projection-id], [data-framer-appear-id]').length,
      }));
      // glowFloat is the shared header's logo (every page); nothing else may be alive that is not ours
      R.eq('every running animation is ours (fm-…) — except the shared header logo', r.names.filter(n => !/^fm-/.test(n) && n !== 'glowFloat'), []);
      R.eq('no inline transform/opacity styles left by the old library', r.inlineMotion, []);
      R.eq('no framer-motion elements on the page', r.framer, 0);
      R.eq('page errors', env.issues.filter(i => !/Failed to load|net::/.test(i)), []);
      await env.close();
    }

    // ── 2 ───────────────────────────────────────────────────────────────────────────────────────────
    R.section('2 · Reveals: hidden until seen, then they dock once; nothing is ever stuck hidden');
    {
      const env = await open({ lang: 'fr', theme: 'light', viewport: { width: 1440, height: 900 } });
      const { page } = env;
      const before = await page.evaluate(() => {
        const far = [...document.querySelectorAll('.fm-approach')].filter(e => e.getBoundingClientRect().top > innerHeight * 1.6);
        return { n: far.length, hidden: far.filter(e => getComputedStyle(e).opacity === '0' && !e.hasAttribute('data-in')).length };
      });
      R.check('there are cards far below the fold', before.n > 10, before);
      R.eq('…and all of them wait, invisible, until they are seen', before.hidden, before.n);
      await scrollThrough(page); await page.waitForTimeout(1800);
      const after = await page.evaluate(() => {
        const all = [...document.querySelectorAll('.fm-approach')];
        return { n: all.length, seen: all.filter(e => e.hasAttribute('data-in')).length, shown: all.filter(e => getComputedStyle(e).opacity === '1').length, settled: all.filter(e => getComputedStyle(e).transform === 'none').length };
      });
      R.eq('after scrolling through, every one has been revealed', after.seen, after.n);
      R.eq('…is fully visible', after.shown, after.n);
      R.eq('…and rests with no transform left over (the hover lift of a card still works)', after.settled, after.n);
      await page.evaluate(() => window.scrollTo(0, 0)); await page.waitForTimeout(300);
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight)); await page.waitForTimeout(1500);
      await scrollThrough(page, 'up'); await page.waitForTimeout(1500);
      R.eq('jumping to the bottom and scrolling back shows everything', await page.evaluate(() => [...document.querySelectorAll('.fm-approach')].filter(e => getComputedStyle(e).opacity !== '1').length), 0);
      await env.close();
    }

    // ── 3 ───────────────────────────────────────────────────────────────────────────────────────────
    R.section('3 · Hero: three words arrive from three sides and dock, the seal is stamped last');
    {
      const env = await open({ lang: 'fr', theme: 'light', viewport: { width: 1440, height: 900 } });
      const { page } = env;
      const pre = await page.evaluate(() => [...document.querySelectorAll('.fm-hero .fm-h')].map(e => getComputedStyle(e).opacity));
      R.check('before it is seen, the hero text is not yet shown', pre.every(o => o === '0'), pre);
      await page.evaluate(() => document.querySelector('.fm-hero').scrollIntoView({ block: 'center', behavior: 'instant' }));
      let inFlight = null;
      for (let i = 0; i < 40 && !inFlight; i++) {
        await page.waitForTimeout(30);
        const frame = await page.evaluate(() => [...document.querySelectorAll('.fm-hero .fm-h')].map(e => ({ o: +getComputedStyle(e).opacity, t: getComputedStyle(e).transform })));
        if (frame.some(m => m.o > 0.05 && (m.o < 0.98 || m.t !== 'none'))) inFlight = frame;
      }
      R.check('the words are caught in flight (partly visible, not yet docked) — they travel, they do not pop', !!inFlight, inFlight);
      await page.waitForTimeout(1900);
      const post = await page.evaluate(() => ({
        chips: [...document.querySelectorAll('.fm-hero h1 > span')].map(e => ({ t: e.textContent, bg: getComputedStyle(e).backgroundColor, o: getComputedStyle(e).opacity, tr: getComputedStyle(e).transform, x: Math.round(e.getBoundingClientRect().left) })),
        seal: (() => { const e = document.querySelector('.fm-hero .fm-seal'); return { o: getComputedStyle(e).opacity, tr: getComputedStyle(e).transform, bg: getComputedStyle(e).backgroundColor }; })(),
        label: document.querySelector('.fm-hero h1').getAttribute('aria-label'),
        search: getComputedStyle(document.querySelector('.fm-hero form[role=search]').closest('.fm-more')).opacity,
      }));
      R.eq('the three words, each in its own colour', post.chips.map(c => [c.t, rgbToHex(c.bg)]), [['Recrutez.', '#5b4fe9'], ['Travaillez.', '#0f766e'], ['Apprenez.', '#c2410c']]);
      R.check('all docked and fully visible', post.chips.every(c => c.o === '1' && c.tr === 'none') && post.seal.o === '1' && post.seal.tr === 'none' && post.search === '1', post);
      R.eq('the chips line up on one edge once docked', new Set(post.chips.map(c => c.x)).size, 1);
      R.eq('the h1 still reads as one sentence to a screen reader', post.label, 'Recrutez. Travaillez. Apprenez.');
      R.check('every word keeps ≥ 4.5:1 contrast with its text', post.chips.every(c => contrast(rgbToHex(c.bg), '#ffffff') >= 4.5) && contrast(rgbToHex(post.seal.bg), '#1b1b2f') >= 4.5);
      await env.close();
    }

    // ── 4 ───────────────────────────────────────────────────────────────────────────────────────────
    R.section('4 · The figures rise into place and read as real numbers');
    {
      const env = await open({ lang: 'fr', theme: 'light', viewport: { width: 1440, height: 900 } });
      const { page } = env;
      await page.evaluate(() => document.querySelector('.fm-tally').scrollIntoView({ block: 'center' }));
      await page.waitForTimeout(1800);
      const t = await page.evaluate(() => [...document.querySelectorAll('.fm-tally')].map(e => ({ text: e.textContent, shown: [...e.querySelectorAll('.fm-ch')].every(c => getComputedStyle(c).opacity === '1') })));
      R.eq('the four live figures, as text', t.map(x => x.text), ['128', '41', '14', '212']);
      R.check('all digits are visible after their rise', t.every(x => x.shown), t);
      await env.close();
    }

    // ── 5 ───────────────────────────────────────────────────────────────────────────────────────────
    R.section('5 · The background: where everybody stands, at every width');
    for (const w of [1440, 1600, 1920]) {
      const env = await open({ lang: 'fr', theme: 'light', viewport: { width: w, height: 900 } });
      const { page } = env;
      const g = await page.evaluate(() => {
        const r = sel => { const b = document.querySelector(sel).getBoundingClientRect(); return { l: b.left, r: b.right, t: b.top, b: b.bottom, w: b.width }; };
        const stage = r('.fm-stage-fixed'), card = r('#add-project .ds-card'), caller = r('.fm-caller svg'), desk = r('.fm-desk svg'), q = r('.fm-say-q'), a = r('.fm-say-a');
        const hit = document.elementFromPoint(caller.l + caller.w / 2, caller.t + 200);
        return { stage, card, caller, desk, q, a, section: r('#add-project').w, kind: document.querySelectorAll('.fm-stage').length, band: !!document.querySelector('.fm-stage-band'), grainOverContent: !!(hit && hit.closest('.fm-stage')), overflow: document.documentElement.scrollWidth > innerWidth + 1, w: innerWidth, h: innerHeight };
      });
      R.check(`${w}px · one fixed stage, covering the screen, and no band`, g.kind === 1 && !g.band && g.stage.l === 0 && g.stage.t === 0 && g.stage.r === g.w && g.stage.b === g.h, g);
      R.check(`${w}px · the page column is narrowed to ≤ 1080px so the margins have room`, g.section <= 1080.5, g.section);
      R.check(`${w}px · the caller and the studio stand in the margins, clear of the form card (≥ 4 px)`, g.caller.r <= g.card.l - 4 && g.desk.l >= g.card.r + 4 && g.caller.l >= 0 && g.desk.r <= g.w, g);
      R.check(`${w}px · the lines of the call are fully on screen and clear of the card`, g.q.l >= 0 && g.q.r <= g.card.l && g.a.r <= g.w && g.a.l >= g.card.r - 1, { q: g.q, a: g.a, card: g.card });
      R.eq(`${w}px · the picture never catches a click or a tap (the page above it is what answers)`, g.grainOverContent, false);
      R.eq(`${w}px · no sideways scrolling`, g.overflow, false);
      await env.close();
    }
    for (const w of [1439, 1280, 1024, 768, 390, 360]) {
      const env = await open({ lang: 'fr', theme: 'light', viewport: { width: w, height: 800 } });
      const { page } = env;
      const g = await page.evaluate(() => {
        const r = sel => { const b = document.querySelector(sel).getBoundingClientRect(); return { l: b.left, r: b.right, t: b.top, b: b.bottom }; };
        const band = r('.fm-stage-band'), caller = r('.fm-stage-band .fm-caller svg'), desk = r('.fm-stage-band .fm-desk svg'), q = r('.fm-stage-band .fm-say-q'), a = r('.fm-stage-band .fm-say-a');
        return { fixed: !!document.querySelector('.fm-stage-fixed'), wash: !!document.querySelector('.fm-stage-wash'), washFigures: !!document.querySelector('.fm-stage-wash .fm-caller'), band, caller, desk, q, a, overflow: document.documentElement.scrollWidth > innerWidth + 1, w: innerWidth };
      });
      R.check(`${w}px · the sky and paper change behind the page (no figures), the scene is a band`, !g.fixed && g.wash && !g.washFigures, g);
      R.check(`${w}px · the band holds the caller, the studio and their lines`, g.caller.l >= g.band.l && g.desk.r <= g.band.r + 1 && g.caller.t >= g.band.t - 1 && g.desk.b <= g.band.b + 1 && g.q.l >= 0 && g.a.r <= g.w + 1, g);
      R.eq(`${w}px · no sideways scrolling`, g.overflow, false);
      if (w === 390 || w === 1280) { await page.evaluate(() => document.querySelector('.fm-stage-band').scrollIntoView({ block: 'center' })); await page.waitForTimeout(900); await page.screenshot({ path: path.join(OUT, `home_background_band_${w}.png`) }); }
      await env.close();
    }

    // ── 6 ───────────────────────────────────────────────────────────────────────────────────────────
    R.section('6 · The story follows the scroll: night and worry at the top, an answer in the middle, morning and relief at the bottom');
    {
      const env = await open({ lang: 'fr', theme: 'light', viewport: { width: 1920, height: 1000 } });
      const { page } = env;
      const marks = {};
      for (const f of [0, 0.2, 0.5, 0.75, 1]) { await scrollToFraction(page, f); marks[f] = await readStory(page); }
      R.check('the story position follows the scroll (0 → 0.2 → 0.5 → 0.75 → 1, within 0.03)', [0, 0.2, 0.5, 0.75, 1].every(f => Math.abs(marks[f].p - f) < 0.03), Object.fromEntries(Object.entries(marks).map(([k, v]) => [k, v.p])));
      const top = marks[0], mid = marks[0.5], end = marks[1];
      R.check('top: still night, the caller is speaking, nobody has answered', top.dawn < 0.05 && top.day < 0.05 && top.cityNight > 0.9 && top.q > 0.9 && top.a < 0.05 && top.thanks < 0.05, top);
      R.check('0.2: somebody is typing — the three dots', marks[0.2].dots > 0.9 && marks[0.2].a < 0.5, marks[0.2]);
      R.check('middle: the answer "Famma mennou !" is showing, the first line has faded, the sky is at dawn', mid.a > 0.9 && mid.q < 0.05 && mid.dawn > 0.9, mid);
      R.check('bottom: morning, the city by day, the last line "Parfait, merci !", the answer gone', end.day > 0.95 && end.cityNight < 0.05 && end.thanks > 0.95 && end.a < 0.05, end);
      R.check('the caller changes with the story: the head, the raised arm and the forearm all move', top.head !== end.head && top.arm !== end.arm && top.forearm !== end.forearm, { top: [top.head, top.arm], end: [end.head, end.arm] });
      R.check('the sun rises (moves up the screen), the timeline playhead travels, the cube turns', ty(end.sun) < ty(top.sun) - 200 && tx(end.play) > tx(top.play) + 100 && top.cube !== end.cube, { sun: [ty(top.sun), ty(end.sun)], play: [tx(top.play), tx(end.play)] });
      await scrollToFraction(page, 0.04, 1500);
      await page.screenshot({ path: path.join(OUT, 'home_background_start.png') });
      await scrollToFraction(page, 0.5, 1500);
      await page.screenshot({ path: path.join(OUT, 'home_background_answer.png') });
      await scrollToFraction(page, 1, 1500);
      await page.screenshot({ path: path.join(OUT, 'home_background_end.png') });
      R.eq('page errors', env.issues.filter(i => !/Failed to load|net::/.test(i)), []);
      await env.close();
    }

    // ── 7 ───────────────────────────────────────────────────────────────────────────────────────────
    R.section('7 · It follows a moment late (like a hand), arrives, and then stops working by itself');
    {
      const env = await open({ lang: 'fr', theme: 'light', viewport: { width: 1920, height: 1000 } });
      const { page } = env;
      await scrollToFraction(page, 0, 800);
      await page.evaluate(() => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }));
      await page.waitForTimeout(90);
      const early = (await readStory(page)).p;
      R.check('right after a jump to the bottom the picture is on its way, not there yet (0.05 < p < 0.95)', early > 0.05 && early < 0.95, early);
      let prev = -1, settled = null;
      for (let i = 0; i < 30 && settled === null; i++) { await page.waitForTimeout(150); const q = (await readStory(page)).p; if (q === prev) settled = q; prev = q; }
      R.check('…and then it arrives (p = 1)', settled === 1, settled);
      await page.waitForTimeout(500);
      R.eq('once there it no longer changes: the easing loop has stopped', (await readStory(page)).p, 1);
      await env.close();
    }

    // ── 8 ───────────────────────────────────────────────────────────────────────────────────────────
    R.section('8 · Reduced motion: still, already answered, and nothing moves');
    {
      const env = await open({ lang: 'fr', theme: 'light', viewport: { width: 1920, height: 1000 }, reduce: true });
      const { page } = env;
      const read = () => page.evaluate(() => ({
        p: document.querySelector('.fm-stage-fixed').style.getPropertyValue('--p'),
        hidden: [...document.querySelectorAll('.fm-approach')].filter(e => getComputedStyle(e).opacity !== '1' || getComputedStyle(e).transform !== 'none').length,
        anims: document.getAnimations().filter(a => /^fm-/.test(a.animationName || '')).length,
        heroShown: [...document.querySelectorAll('.fm-hero .fm-h')].every(e => getComputedStyle(e).opacity === '1'),
      }));
      const a = await read();
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight)); await page.waitForTimeout(900);
      const b = await read();
      R.eq('the story is held at "answered" (0.62), at the top and after scrolling', [a.p, b.p], ['.62', '.62']);
      R.eq('every card is shown, in place, without having to scroll to it', a.hidden, 0);
      R.eq('none of our animations is running (no ball, no steam, no spinning cube, no voice)', [a.anims, b.anims], [0, 0]);
      R.check('the hero is complete', a.heroShown, a);
      await env.close();
    }

    // ── 9 ───────────────────────────────────────────────────────────────────────────────────────────
    R.section('9 · Right to left (Arabic): the roles mirror, the caller still faces the page');
    {
      const env = await open({ lang: 'ar', theme: 'light', viewport: { width: 1920, height: 1000 } });
      const { page } = env;
      const g = await page.evaluate(() => {
        const c = sel => { const b = document.querySelector(sel).getBoundingClientRect(); return (b.left + b.right) / 2; };
        const mid = innerWidth / 2;
        return {
          caller: c('.fm-caller svg') > mid, desk: c('.fm-desk svg') < mid, q: c('.fm-say-q') > mid, a: c('.fm-say-a') < mid,
          flip: getComputedStyle(document.querySelector('.fm-caller')).transform, text: document.querySelector('.fm-say-a strong').textContent,
          overflow: document.documentElement.scrollWidth > innerWidth + 1,
        };
      });
      R.check('the caller (and his line) on the right, the studio (and the answer) on the left', g.caller && g.desk && g.q && g.a, g);
      R.eq('the figure is mirrored so that he still faces the page', g.flip, 'matrix(-1, 0, 0, 1, 0, 0)');
      R.eq('the answer is written in Arabic', g.text, 'فما منّو!');
      R.eq('no sideways scrolling', g.overflow, false);
      await page.screenshot({ path: path.join(OUT, 'home_background_ar.png') });
      await env.close();
    }

    // ── 9b ──────────────────────────────────────────────────────────────────────────────────────────
    R.section('9b · Dark theme (the default for a first visit): same picture, legible page');
    {
      const env = await open({ lang: 'fr', theme: 'dark', viewport: { width: 1920, height: 1000 } });
      const { page } = env;
      const info = await page.evaluate(() => ({ paper: getComputedStyle(document.querySelector('.fm-stage-fixed')).backgroundColor, sky: getComputedStyle(document.querySelector('.fm-sky-0')).backgroundImage.includes('rgb(10, 14, 28)') }));
      R.check('the night is deep blue, not grey', info.sky, info);
      await scrollToFraction(page, 0.5, 1400);
      await page.screenshot({ path: path.join(OUT, 'home_background_dark_mid.png') });
      await env.close();
    }
  }

  // ── 10 ──────────────────────────────────────────────────────────────────────────────────────────
  if (!process.env.SKIP_PERF) {
  R.section('10 · Performance: scroll the whole page with the CPU slowed down');
  for (const [label, vp, rate, dpr] of [['desktop 1920 · 4× slower CPU', { width: 1920, height: 1000 }, 4, 1], ['laptop 1440 · 4× slower CPU', { width: 1440, height: 900 }, 4, 1], ['phone 390 · 6× slower CPU', { width: 390, height: 844 }, 6, 2]]) {
    const env = await open({ lang: 'fr', theme: 'dark', viewport: vp, dpr });
    const { page, ctx } = env;
    const cdp = await ctx.newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate });
    await page.evaluate(() => { window.scrollTo(0, 0); window.__f = []; window.__lt = []; try { new PerformanceObserver(l => l.getEntries().forEach(e => window.__lt.push(e.duration))).observe({ entryTypes: ['longtask'] }); } catch (e) { /* not supported */ } let last = performance.now(); const loop = n => { window.__f.push(n - last); last = n; window.__raf = requestAnimationFrame(loop); }; window.__raf = requestAnimationFrame(loop); });
    const h = await page.evaluate(() => document.documentElement.scrollHeight);
    for (let y = 0; y < h; y += 70) { await page.evaluate(v => window.scrollTo(0, v), y); await page.waitForTimeout(16); }
    await page.waitForTimeout(600);
    const m = await page.evaluate(() => { cancelAnimationFrame(window.__raf); const f = window.__f.slice(5).sort((a, b) => a - b); const q = p => f[Math.min(f.length - 1, Math.floor(f.length * p))]; return { frames: f.length, p50: q(0.5), p95: q(0.95), max: f[f.length - 1], over50: f.filter(x => x > 50).length, longTasks: window.__lt.length, longMs: Math.round(window.__lt.reduce((a, b) => a + b, 0)), running: document.getAnimations().filter(a => a.playState === 'running').length, dom: document.getElementsByTagName('*').length }; });
    console.log(`    ${label}: ${m.frames} frames · p50 ${m.p50.toFixed(1)} ms · p95 ${m.p95.toFixed(1)} ms · worst ${m.max.toFixed(0)} ms · frames over 50 ms: ${m.over50} · long tasks: ${m.longTasks} (${m.longMs} ms) · animations running now: ${m.running} · DOM nodes: ${m.dom}`);
    R.check(`${label}: scrolling stays smooth (p95 frame ≤ ${process.env.PERF_STRICT ? 34 : 70} ms)`, m.p95 <= (process.env.PERF_STRICT ? 34 : 70), m);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    await env.close();
  }
  }
  R.done();
})().catch(e => { console.error(e); process.exit(1); });
