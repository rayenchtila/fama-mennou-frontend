// Home motion identity ("Rapprochement") in a real browser, API mocked (see README: private dev server on :3200).
//   BASE_URL=http://localhost:3200 node e2e/signup-mocked/t23_home_motion.js
//   PERF_ONLY=1 …   only the performance section (use it against a production build for real numbers)
const path = require('path');
const { launch, createReport, openApp, OUT } = require('./harness');

const R = createReport('Home motion identity — "Rapprochement"');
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
const ours = `(() => document.getAnimations().filter(a => /^fm-/.test(a.animationName || '')))()`;
async function scrollThrough(page, dir = 'down') {
  const h = await page.evaluate(() => document.documentElement.scrollHeight);
  const ys = []; for (let y = 0; y <= h; y += 380) ys.push(y);
  if (dir === 'up') ys.reverse();
  for (const y of ys) { await page.evaluate(v => window.scrollTo(0, v), y); await page.waitForTimeout(110); }
}
const lum = hex => { const c = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(v => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const rgbToHex = s => '#' + s.match(/\d+/g).slice(0, 3).map(n => (+n).toString(16).padStart(2, '0')).join('');
const scrub = (page, T) => page.evaluate(t => { document.getAnimations().forEach(a => { if (/^fm-/.test(a.animationName || '')) { a.pause(); a.currentTime = t * 1000; } }); }, T);

(async () => {
  if (!process.env.PERF_ONLY) {
    // ── 1 ───────────────────────────────────────────────────────────────────────────────────────────
    R.section('1 · The old animations are gone — everything that moves on Home belongs to the new system');
    {
      const env = await open({ lang: 'fr', theme: 'light', viewport: { width: 1440, height: 900 } });
      const { page } = env;
      await scrollThrough(page); await page.waitForTimeout(1800);
      const r = await page.evaluate(() => ({
        names: [...new Set(document.getAnimations().map(a => a.animationName || `transition:${a.transitionProperty}`))],
        inlineTransforms: document.querySelectorAll('.ds [style*="transform"], .ds [style*="opacity"]').length,
        framer: document.querySelectorAll('[data-projection-id], [data-framer-appear-id]').length,
      }));
      R.eq('every running animation is one of ours (fm-…): only the answering dots and the beads stay alive', r.names.filter(n => !/^fm-(bounce|bead)$/.test(n)), []);
      R.eq('no leftover inline transform/opacity styles from the old library', r.inlineTransforms, 0);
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
      // jumping straight to the bottom must not strand what was skipped
      await page.evaluate(() => window.scrollTo(0, 0)); await page.waitForTimeout(300);
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight)); await page.waitForTimeout(1500);
      await scrollThrough(page, 'up'); await page.waitForTimeout(1500);
      R.eq('scrolling back through shows everything again', await page.evaluate(() => [...document.querySelectorAll('.fm-approach')].filter(e => getComputedStyle(e).opacity !== '1').length), 0);
      await env.close();
    }

    // ── 3 ───────────────────────────────────────────────────────────────────────────────────────────
    R.section('3 · Hero: three words arrive from three sides and dock, the seal is stamped last');
    {
      const env = await open({ lang: 'fr', theme: 'light', viewport: { width: 1440, height: 900 } });
      const { page } = env;
      const pre = await page.evaluate(() => [...document.querySelectorAll('.fm-hero .fm-h')].map(e => getComputedStyle(e).opacity));
      R.check('before it is seen, the hero text is not yet shown', pre.every(o => o === '0'), pre);
      await page.evaluate(() => document.querySelector('.fm-hero').scrollIntoView({ block: 'center' }));
      await page.waitForTimeout(160);
      const mid = await page.evaluate(() => [...document.querySelectorAll('.fm-hero .fm-h')].map(e => ({ o: +getComputedStyle(e).opacity, t: getComputedStyle(e).transform })));
      R.check('0.16 s in, the words are on their way (some visible, not all docked)', mid.some(m => m.o > 0) && mid.some(m => m.t !== 'none' || m.o < 1), mid);
      await page.waitForTimeout(1900);
      const post = await page.evaluate(() => ({
        chips: [...document.querySelectorAll('.fm-hero h1 > span')].map(e => ({ t: e.textContent, bg: getComputedStyle(e).backgroundColor, o: getComputedStyle(e).opacity, tr: getComputedStyle(e).transform, x: Math.round(e.getBoundingClientRect().left) })),
        seal: (() => { const e = document.querySelector('.fm-hero .fm-seal'); return { t: e.textContent, o: getComputedStyle(e).opacity, tr: getComputedStyle(e).transform, bg: getComputedStyle(e).backgroundColor }; })(),
        label: document.querySelector('.fm-hero h1').getAttribute('aria-label'),
        search: getComputedStyle(document.querySelector('.fm-hero form[role=search]').closest('.fm-more')).opacity,
      }));
      R.eq('the three words, each in its own colour', post.chips.map(c => [c.t, rgbToHex(c.bg)]), [['Recrutez.', '#5b4fe9'], ['Travaillez.', '#0f766e'], ['Apprenez.', '#c2410c']]);
      R.check('all docked and fully visible', post.chips.every(c => c.o === '1' && c.tr === 'none') && post.seal.o === '1' && post.seal.tr === 'none' && post.search === '1', post);
      R.eq('the chips line up on one edge once docked', new Set(post.chips.map(c => c.x)).size, 1);
      R.eq('the h1 still reads as one sentence to a screen reader', post.label, 'Recrutez. Travaillez. Apprenez.');
      R.check('every word keeps at least 4.5:1 contrast with white text; the seal with its ink', post.chips.every(c => contrast(rgbToHex(c.bg), '#ffffff') >= 4.5) && contrast(rgbToHex(post.seal.bg), '#1b1b2f') >= 4.5);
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
    R.section('5 · The story: layout at every width (no overlap with the form, nothing outside the screen)');
    for (const w of [1360, 1440, 1600, 1920]) {
      const env = await open({ lang: 'fr', theme: 'light', viewport: { width: w, height: 900 } });
      const { page } = env;
      const g = await page.evaluate(() => {
        const card = document.querySelector('#add-project .ds-card').getBoundingClientRect();
        const rect = id => { const r = document.querySelector(`.fm-pos-${id}`).getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom }; };
        const threads = [...document.querySelectorAll('.fm-threads .fm-thread')].map(p => { const b = p.getBBox(); return { top: b.y, bottom: b.y + b.height }; });
        return { card: { l: card.left, r: card.right, t: card.top }, brief: rect('brief'), chat: rect('chat'), laptop: rect('laptop'), learn: rect('learn'), threads, strip: !!document.querySelector('.fm-strip'), overflow: document.documentElement.scrollWidth > innerWidth + 1, w: innerWidth };
      });
      R.check(`${w}px · framed story (no grid), 3 threads`, !g.strip && g.threads.length === 3, g.threads.length);
      R.check(`${w}px · left stations clear the card by ≥ 8px, right stations too`, g.brief.r <= g.card.l - 8 && g.chat.r <= g.card.l - 8 && g.laptop.l >= g.card.r + 8 && g.learn.l >= g.card.r + 8, g);
      R.check(`${w}px · every station is fully on screen`, [g.brief, g.chat, g.laptop, g.learn].every(s => s.l >= 0 && s.r <= g.w), g);
      R.check(`${w}px · the arc passes above the form card, inside the page`, g.threads[1].top >= 0 && g.threads[1].top < g.card.t - 40, { arc: g.threads[1], cardTop: g.card.t });
      R.eq(`${w}px · no sideways scrolling`, g.overflow, false);
      await page.screenshot({ path: path.join(OUT, `home_motion_wide_${w}.png`), clip: { x: 0, y: 66, width: w, height: 640 } });
      await env.close();
    }
    for (const w of [1359, 1100, 899, 820, 390, 360]) {
      const env = await open({ lang: 'fr', theme: 'light', viewport: { width: w, height: 800 } });
      const { page } = env;
      const g = await page.evaluate(() => {
        const sc = [...document.querySelectorAll('.fm-strip .fm-scene')].map(e => { const r = e.getBoundingClientRect(); return { l: r.left, r: r.right, t: Math.round(r.top) }; });
        return { frame: !!document.querySelector('.fm-frame'), n: sc.length, rows: new Set(sc.map(s => s.t)).size, inside: sc.every(s => s.l >= 0 && s.r <= innerWidth), overflow: document.documentElement.scrollWidth > innerWidth + 1 };
      });
      R.check(`${w}px · grid of four scenes, no frame`, !g.frame && g.n === 4, g);
      R.eq(`${w}px · ${w >= 900 ? 'one row of four' : 'two by two'}`, g.rows, w >= 900 ? 1 : 2);
      R.check(`${w}px · inside the screen, no sideways scrolling`, g.inside && !g.overflow, g);
      await env.close();
    }

    // ── 6 ───────────────────────────────────────────────────────────────────────────────────────────
    R.section('6 · The story, moment by moment (the clock is scrubbed, so this checks the choreography itself)');
    {
      const env = await open({ lang: 'fr', theme: 'light', viewport: { width: 1440, height: 900 } });
      const { page } = env;
      const read = () => page.evaluate(() => {
        const cs = (sel, prop) => { const e = document.querySelector(sel); return e ? getComputedStyle(e)[prop] : null; };
        return {
          briefScene: +cs('.fm-pos-brief', 'opacity'), chatScene: +cs('.fm-pos-chat', 'opacity'), laptopScene: +cs('.fm-pos-laptop', 'opacity'), learnScene: +cs('.fm-pos-learn', 'opacity'),
          typing: +cs('.fm-typing', 'opacity'), answerTick: parseFloat(cs('.fm-tick-white', 'strokeDashoffset')),
          shield: +cs('.fm-stamped', 'opacity'), curve: parseFloat(cs('.fm-curve', 'strokeDashoffset')),
          arc: parseFloat(cs('.fm-threads .fm-thread:nth-child(3)', 'strokeDashoffset')), cert: +cs('.fm-svg.fm-cc .fm-stamped', 'opacity'),
        };
      });
      await scrub(page, 0.02); const t0 = await read();
      R.check('t = 0: the stage is empty and waiting (nothing shown yet)', t0.briefScene < 0.05 && t0.chatScene < 0.05 && t0.laptopScene < 0.05 && t0.learnScene < 0.05, t0);
      await scrub(page, 2.0); const t1 = await read();
      R.check('t = 2 s: the brief has arrived, nobody has answered yet', t1.briefScene === 1 && t1.chatScene < 0.2 && t1.answerTick > 1, t1);
      await scrub(page, 3.9); const t2 = await read();
      R.check('t = 3.9 s: somebody is typing — the three dots are showing, the tick is not drawn', t2.typing > 0.9 && t2.answerTick > 1 && t2.chatScene === 1, t2);
      await page.screenshot({ path: path.join(OUT, 'home_motion_story_typing.png'), clip: { x: 0, y: 66, width: 1440, height: 640 } });
      await scrub(page, 5.6); const t3 = await read();
      R.check('t = 5.6 s: the dots are gone, the tick is drawn; the freelancer has arrived and starts to draw', t3.typing < 0.05 && t3.answerTick === 0 && t3.laptopScene === 1 && t3.curve > 0, t3);
      await scrub(page, 9.5); const t4 = await read();
      R.check('t = 9.5 s: the payment is stamped, the freelancer is working, the learner has arrived', t4.shield === 1 && t4.curve === 0 && t4.learnScene === 1, t4);
      await scrub(page, 20); const t5 = await read();
      R.check('finished: shield, answer, curve, both threads and the certificate are all in place', t5.shield === 1 && t5.answerTick === 0 && t5.curve === 0 && t5.arc === 0 && t5.cert === 1, t5);
      await page.screenshot({ path: path.join(OUT, 'home_motion_story_final.png'), clip: { x: 0, y: 66, width: 1440, height: 640 } });
      R.eq('page errors', env.issues.filter(i => !/Failed to load|net::/.test(i)), []);
      await env.close();
    }

    // ── 7 ───────────────────────────────────────────────────────────────────────────────────────────
    R.section('7 · Out of view it costs nothing: the story pauses, and resumes where it was');
    {
      const env = await open({ lang: 'fr', theme: 'light', viewport: { width: 1440, height: 900 } });
      const { page } = env;
      await page.waitForTimeout(500);
      R.eq('on screen: live', await page.evaluate(() => document.querySelector('.fm-story').dataset.live), '1');
      await page.evaluate(() => window.scrollTo(0, 3500)); await page.waitForTimeout(500);
      const away = await page.evaluate(() => ({ live: document.querySelector('.fm-story').dataset.live, moving: document.getAnimations().filter(a => /^fm-(?!bounce)/.test(a.animationName || '') && a.playState === 'running' && a.effect.target && a.effect.target.closest && a.effect.target.closest('.fm-story')).length }));
      R.eq('scrolled away: paused', away.live, '0');
      R.eq('…and not one story animation is running', away.moving, 0);
      await page.evaluate(() => window.scrollTo(0, 0)); await page.waitForTimeout(400);
      R.eq('back on screen: live again', await page.evaluate(() => document.querySelector('.fm-story').dataset.live), '1');
      await env.close();
    }

    // ── 8 ───────────────────────────────────────────────────────────────────────────────────────────
    R.section('8 · Reduced motion: the finished picture at once, nothing moves');
    {
      const env = await open({ lang: 'fr', theme: 'light', viewport: { width: 1440, height: 900 }, reduce: true });
      const { page } = env;
      const r = await page.evaluate(() => {
        const hidden = [...document.querySelectorAll('.fm-approach')].filter(e => getComputedStyle(e).opacity !== '1' || getComputedStyle(e).transform !== 'none').length;
        const cs = (sel, p) => getComputedStyle(document.querySelector(sel))[p];
        return {
          hidden, anims: document.getAnimations().filter(a => /^fm-/.test(a.animationName || '')).length,
          heroShown: [...document.querySelectorAll('.fm-hero .fm-h')].every(e => getComputedStyle(e).opacity === '1'),
          digits: [...document.querySelectorAll('.fm-ch')].every(e => getComputedStyle(e).opacity === '1'),
          scenes: [...document.querySelectorAll('.fm-scene')].every(e => getComputedStyle(e).opacity === '1'),
          tick: cs('.fm-tick-white', 'strokeDashoffset'), shield: cs('.fm-stamped', 'opacity'), thread: cs('.fm-thread', 'strokeDashoffset'),
          bead: cs('.fm-bead', 'display'), line: getComputedStyle(document.querySelector('.fm-thread-x')).transform,
        };
      });
      R.eq('every card is already shown, in place, without scrolling', r.hidden, 0);
      R.eq('no motion of ours is running', r.anims, 0);
      R.check('hero, digits and the four scenes are complete', r.heroShown && r.digits && r.scenes, r);
      R.check('the story shows its finished state: tick drawn, shield on, thread drawn, no bead', r.tick === '0px' && r.shield === '1' && r.thread === '0px' && r.bead === 'none', r);
      R.eq('the how-it-works thread is already drawn', r.line === 'none' || r.line === 'matrix(1, 0, 0, 1, 0, 0)', true);
      await env.close();
    }

    // ── 9 ───────────────────────────────────────────────────────────────────────────────────────────
    R.section('9 · Right to left (Arabic): the stage and the arrivals mirror');
    {
      const env = await open({ lang: 'ar', theme: 'light', viewport: { width: 1440, height: 900 } });
      const { page } = env;
      const g = await page.evaluate(() => {
        const mid = innerWidth / 2, c = id => { const r = document.querySelector(`.fm-pos-${id}`).getBoundingClientRect(); return (r.left + r.right) / 2; };
        const brief = c('brief'), chat = c('chat'), laptop = c('laptop'), learn = c('learn');
        const card = document.querySelector('#add-project .ds-card').getBoundingClientRect();
        const arc = document.querySelectorAll('.fm-threads .fm-thread')[1].getBBox();
        return { brief: brief > mid, chat: chat > mid, laptop: laptop < mid, learn: learn < mid, dir: getComputedStyle(document.querySelector('.ds')).getPropertyValue('--fm-dir').trim(), htmlDir: document.documentElement.dir, arcAbove: arc.y < card.top - 40, overflow: document.documentElement.scrollWidth > innerWidth + 1 };
      });
      R.check('the first column (brief, answer) now stands on the right, the freelancer and learner on the left', g.brief && g.chat && g.laptop && g.learn, g);
      R.eq('the arrival direction flips (--fm-dir = -1)', g.dir, '-1');
      R.check('the arc still crosses above the form; no sideways scrolling', g.arcAbove && !g.overflow, g);
      const chips = await page.evaluate(() => { document.querySelector('.fm-hero').scrollIntoView({ block: 'center' }); return new Promise(r => setTimeout(() => r([...document.querySelectorAll('.fm-hero h1 > span')].map(e => Math.round(e.getBoundingClientRect().right))), 1900)); });
      R.eq('the three words are flush to the same (right) edge', new Set(chips).size, 1);
      await env.close();
    }
  }

  // ── 10 ──────────────────────────────────────────────────────────────────────────────────────────
  R.section('10 · Performance: scroll the whole page with the CPU slowed down');
  for (const [label, vp, rate] of [['desktop 1440 · 4× slower CPU', { width: 1440, height: 900 }, 4], ['phone 390 · 6× slower CPU', { width: 390, height: 844 }, 6]]) {
    const env = await open({ lang: 'fr', theme: 'light', viewport: vp, dpr: label.startsWith('phone') ? 2 : 1 });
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
    R.check(`${label}: after the page has settled, at most the beads and dots are still running (≤ 8)`, m.running <= 8, m.running);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    await env.close();
  }
  R.done();
})().catch(e => { console.error(e); process.exit(1); });
