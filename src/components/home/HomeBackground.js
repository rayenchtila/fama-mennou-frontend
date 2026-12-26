import { useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import './homeMotion.css';
import './homeBackground.css';

// "Allô ?" — the Home background is one small story, told by the scroll.
//
//   A person stands on a rooftop at the end of the night, phone to the ear, looking for a talented 3D and motion
//   designer. Across the roofs a freelancer is already at the desk (a bouncing ball on the monitor, a cube turning,
//   a glass of mint tea). The more the page is scrolled, the further the story goes: the sky leaves the night, the
//   sun rises, somebody answers — "Famma mennou !" — and the shoulders of the caller come down.
//
// Printed, not rendered: flat spot inks on paper, halftone dots for shade, a little misregistration, paper grain.
// No gradients, glows, sparkles or generated imagery; every shape is drawn here, as SVG. One number drives everything:
// `--p`, the progress through the page (0 → 1), eased so that the picture follows the scroll a moment late, the way a
// hand would. Everything else is CSS reading `--p` (homeBackground.css), so a scroll costs one style write per frame
// and only compositor properties move.
//
// Wide screens (≥ 1440px) get it fixed behind the whole page, standing in the margins of a narrower column.
// Narrower screens get the paper and the sky changing behind the page, and the scene itself after the hero:
// it takes the whole screen and stays there while the scroll tells the story (a plain band on very low screens).

// ── plumbing ──────────────────────────────────────────────────────────────────────────────────────────────────────
const WIDE = '(min-width: 1440px)';
const REDUCED = '(prefers-reduced-motion: reduce)';

function useMedia(query) {
  const read = () => typeof window !== 'undefined' && !!window.matchMedia?.(query).matches;
  const [on, setOn] = useState(read);
  useEffect(() => {
    const mq = window.matchMedia?.(query);
    if (!mq) return undefined;
    const sync = () => setOn(mq.matches);
    sync();
    mq.addEventListener ? mq.addEventListener('change', sync) : mq.addListener(sync);
    return () => (mq.removeEventListener ? mq.removeEventListener('change', sync) : mq.removeListener(sync));
  }, [query]);
  return on;
}

/** Where the story is, 0 → 1. `page`: how far the page has been scrolled. `band`: how far the held scene has been
 *  scrolled, starting while it is still arriving; where it is not held, how far it has travelled through the screen. */
export function storyTarget(kind, el) {
  if (kind === 'band' && el) {
    const vh = window.innerHeight;
    const hold = el.closest?.('.fm-call')?.getBoundingClientRect();
    if (hold && hold.height > vh * 1.5) return Math.min(1, Math.max(0, (vh * 0.4 - hold.top) / ((hold.height - vh) * 0.92 + vh * 0.4)));
    const r = el.getBoundingClientRect();
    return Math.min(1, Math.max(0, (window.innerHeight - r.top) / (window.innerHeight + r.height)));
  }
  const max = document.documentElement.scrollHeight - window.innerHeight;
  return max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
}

/** Writes `--p` on the stage. The picture eases toward the scroll position (it never jumps) and the loop stops by itself when it arrives. */
function useStory(ref, kind) {
  const reduced = useMedia(REDUCED);
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    if (reduced) { el.style.setProperty('--p', kind === 'band' ? '.7' : '.62'); return undefined; } // still, and already answered
    let cur = storyTarget(kind, el), raf = 0, visible = true, last = 0;
    el.style.setProperty('--p', cur.toFixed(4));
    const step = (now) => {
      raf = 0;
      if (!visible) return;
      const to = storyTarget(kind, el);
      if (now - last >= 24) {                         // about 40 updates a second is plenty for a slow picture, and half the work per scroll
        last = now;
        cur += (to - cur) * 0.14;
        if (Math.abs(to - cur) < 0.0008) cur = to;
        el.style.setProperty('--p', cur.toFixed(4));
      }
      if (cur !== to) { el.setAttribute('data-scrolling', ''); raf = requestAnimationFrame(step); }   // the small endless loops rest meanwhile (CSS)
      else el.removeAttribute('data-scrolling');
    };
    const wake = () => { if (!raf && visible) raf = requestAnimationFrame(step); };
    // the band is only worked on while it is on screen; the page-wide stage is always in view
    const io = kind === 'band' && typeof IntersectionObserver !== 'undefined'
      ? new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; if (visible) wake(); }, { rootMargin: '120px 0px' })
      : null;
    io?.observe(el);
    window.addEventListener('scroll', wake, { passive: true });
    window.addEventListener('resize', wake);
    return () => { io?.disconnect(); window.removeEventListener('scroll', wake); window.removeEventListener('resize', wake); if (raf) cancelAnimationFrame(raf); };
  }, [ref, kind, reduced]);
}

// ── the city: white cube houses, blue doors, a few domes (drawn once, from a fixed seed, so it never changes) ─────────
function buildCity() {
  let s = 11;
  const rnd = () => (s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296;
  const houses = [];
  let x = -30;
  while (x < 1640) {
    const w = 66 + Math.floor(rnd() * 54), h = 74 + Math.floor(rnd() * 112);
    houses.push({ x, w, h, dome: rnd() < 0.2, door: rnd() < 0.75, windows: 1 + Math.floor(rnd() * 2), lit: rnd(), tower: false });
    x += w + (rnd() < 0.3 ? 12 : -2);
  }
  houses[Math.floor(houses.length * 0.62)].tower = true;
  return houses;
}
const CITY = buildCity();

function Skyline({ kind }) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  return (
    <svg className={`fm-city fm-city-${kind}`} viewBox="0 0 1600 260" preserveAspectRatio="xMidYMax slice" focusable="false">
      <defs>
        <pattern id={`d${id}`} width="5" height="5" patternUnits="userSpaceOnUse"><circle cx="2.5" cy="2.5" r="1.05" className="fm-dot-ink" /></pattern>
      </defs>
      {CITY.map((b, i) => {
        const top = 260 - b.h;
        return (
          <g key={i}>
            {b.tower && <g><rect className="fm-bld" x={b.x + b.w / 2 - 11} y={top - 86} width="22" height="90" /><path className="fm-bld" d={`M${b.x + b.w / 2 - 15} ${top - 86}a15 15 0 0 1 30 0z`} /></g>}
            <rect className="fm-bld" x={b.x} y={top} width={b.w} height={b.h + 4} />
            <rect className="fm-bld fm-bld-top" x={b.x - 3} y={top - 6} width={b.w + 6} height="7" rx="1.5" />
            {b.dome && <path className="fm-bld" d={`M${b.x + b.w * 0.24} ${top - 6}a${b.w * 0.26} ${b.w * 0.26} 0 0 1 ${b.w * 0.52} 0z`} />}
            <rect className="fm-shade" x={b.x + b.w * 0.7} y={top} width={b.w * 0.3} height={b.h + 4} fill={`url(#d${id})`} />
            {b.door && <path className="fm-door" d={`M${b.x + b.w * 0.2} 262v-30a10 10 0 0 1 20 0v30z`} />}
            {Array.from({ length: b.windows }, (_, k) => (
              <rect key={k} className={`fm-win ${b.lit > 0.35 ? 'fm-win-lit' : ''}`} x={b.x + b.w * (0.5 + k * 0.22)} y={top + 18 + k * 6} width="13" height="17" rx="6.5" />
            ))}
          </g>
        );
      })}
    </svg>
  );
}

// ── the sun, misregistered like a two-ink print ────────────────────────────────────────────────────────────────────
function Sun() {
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  return (
    <svg className="fm-art" viewBox="0 0 320 320" focusable="false">
      <defs><pattern id={`s${id}`} width="7" height="7" patternUnits="userSpaceOnUse"><circle cx="3.5" cy="3.5" r="1.5" className="fm-dot-sun" /></pattern></defs>
      <circle cx="160" cy="160" r="152" fill={`url(#s${id})`} className="fm-sun-ring" />
      <circle cx="152" cy="168" r="108" className="fm-sun-y" />
      <circle cx="160" cy="160" r="108" className="fm-sun-o" />
    </svg>
  );
}

// ── the caller (faceless, flat, built from thick strokes like a paper doll) ──────────────────────────────────────────
function Caller() {
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  return (
    <svg className="fm-art" viewBox="0 0 260 430" focusable="false">
      <defs><pattern id={`c${id}`} width="5" height="5" patternUnits="userSpaceOnUse"><circle cx="2.5" cy="2.5" r="1.1" className="fm-dot-ink" /></pattern></defs>
      <g className="fm-roof"><rect x="-70" y="402" width="400" height="16" rx="2" /><rect className="fm-roof-body" x="-70" y="418" width="400" height="900" /><rect x="-70" y="380" width="40" height="22" /></g>
      <ellipse className="fm-floor" cx="132" cy="403" rx="86" ry="6" />
      {/* legs + shoes */}
      <path className="fm-limb fm-jeans" d="M110 250L102 378" />
      <path className="fm-limb fm-jeans" d="M146 250L158 378" />
      <path className="fm-shoe" d="M80 380h40q12 0 12 12v10H80z" />
      <path className="fm-shoe" d="M140 380h42q12 0 12 12v10h-54z" />
      {/* hoodie */}
      <path className="fm-hood" d="M80 124C80 104 96 96 128 96C160 96 176 104 176 124L168 262C148 270 108 270 88 262Z" />
      <path className="fm-hood-shade" d="M80 124C80 104 96 96 110 96L108 266C100 266 94 264 88 262Z" fill={`url(#c${id})`} />
      <path className="fm-hood-dark" d="M98 104C102 88 154 88 158 104C152 116 104 116 98 104Z" />
      <path className="fm-pocket" d="M102 210h54l-6 34h-42z" />
      <path className="fm-string" d="M121 112v34M135 112v30" />
      {/* head: tilts as the mood changes */}
      <g className="fm-head">
        <rect className="fm-skin" x="120" y="88" width="16" height="16" rx="6" />
        <ellipse className="fm-skin" cx="129" cy="62" rx="25" ry="29" />
        <path className="fm-hair" d="M103 64C100 36 118 26 132 28C152 30 156 48 154 62C146 50 130 46 114 52C108 56 105 60 103 64Z" />
        <ellipse className="fm-skin-d" cx="114" cy="68" rx="5" ry="8" />
        <path className="fm-skin" d="M153 66q9 4 0 10z" />
        <g transform="rotate(-8 106 66)"><rect className="fm-phone" x="99" y="50" width="13" height="31" rx="4" /><rect className="fm-phone-edge" x="99" y="50" width="13" height="31" rx="4" /></g>
        <circle className="fm-skin" cx="106" cy="82" r="9" />
      </g>
      {/* far arm: hand at the jaw while it is worrying, hanging down as the call goes well */}
      <g className="fm-farm">
        <g className="fm-arm-u"><path className="fm-limb fm-sleeve" d="M158 128L158 202" />
          <g className="fm-arm-f"><path className="fm-limb fm-sleeve" d="M158 202L158 288" /><circle className="fm-skin" cx="158" cy="295" r="10" /></g>
        </g>
      </g>
      {/* near arm, holding the phone */}
      <path className="fm-limb fm-sleeve" d="M100 128L84 186L104 90" />
      <circle className="fm-skin" cx="105" cy="84" r="9" />
      {/* the voice */}
      <g className="fm-voice"><path d="M82 52q-10 8 0 16" /><path d="M72 46q-18 14 0 28" /></g>
    </svg>
  );
}

// ── the freelancer's open-air studio ───────────────────────────────────────────────────────────────────────────────
function Desk() {
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  const stripes = [0, 1, 2, 3, 4, 5, 6];
  return (
    <svg className="fm-art" viewBox="0 0 340 300" focusable="false">
      <defs><pattern id={`k${id}`} width="5" height="5" patternUnits="userSpaceOnUse"><circle cx="2.5" cy="2.5" r="1.1" className="fm-dot-ink" /></pattern></defs>
      {/* awning */}
      {stripes.map(i => <path key={i} className={i % 2 ? 'fm-awn-a' : 'fm-awn-b'} d={`M${24 + i * 41.4} 30h41.4v40h-41.4z`} />)}
      <path className="fm-awn-edge" d="M24 70h292" />
      <path className="fm-pole" d="M32 70V278M308 70V278" />
      <g className="fm-roof"><rect x="-50" y="284" width="440" height="16" rx="2" /><rect className="fm-roof-body" x="-50" y="300" width="440" height="1400" /><rect x="352" y="262" width="50" height="22" /></g>
      {/* the front of the house under the desk: only seen on a tall screen, where the studio stands on the higher roof */}
      <g className="fm-front">
        <rect className="fm-shade" x="318" y="301" width="72" height="1398" fill={`url(#k${id})`} />
        {[[196, 392, 1], [278, 392, 0], [196, 502, 0], [278, 502, 1], [196, 612, 1]].map(([x, y, lit]) => (
          <g key={`${x}-${y}`}><path className={lit ? 'fm-pane fm-pane-lit' : 'fm-pane'} d={`M${x} ${y + 58}v-38a20 20 0 0 1 40 0v38z`} /><path className="fm-sill" d={`M${x - 6} ${y + 58}h52`} /></g>
        ))}
        <path className="fm-pane-door" d="M272 1690V638a26 26 0 0 1 52 0V1690z" />
      </g>
      {/* desk */}
      <rect className="fm-wood" x="26" y="230" width="288" height="14" rx="3" />
      <rect className="fm-wood-d" x="48" y="244" width="12" height="40" />
      <rect className="fm-wood-d" x="280" y="244" width="12" height="40" />
      {/* monitor */}
      <path className="fm-stand" d="M150 220h28l7 12h-42z" />
      <rect className="fm-screen-frame" x="66" y="96" width="196" height="126" rx="9" />
      <rect className="fm-screen" x="74" y="104" width="180" height="110" rx="5" />
      <g className="fm-timeline">
        <path className="fm-track" d="M84 198H244M84 188H244" />
        {[104, 138, 176, 214].map(x => <rect key={x} className="fm-key" x={x - 4} y="184" width="8" height="8" transform={`rotate(45 ${x} 188)`} />)}
        <g className="fm-playhead"><path d="M0 178V206" /><path className="fm-head-tri" d="M-5 174h10l-5 8z" /></g>
      </g>
      <path className="fm-ground" d="M92 172H236" />
      <g className="fm-ball-move">
        <ellipse className="fm-ball-shadow" cx="164" cy="173" rx="15" ry="2.6" />
        <g className="fm-ball-squash"><circle className="fm-ball" cx="164" cy="158" r="14" /><circle className="fm-ball-hi" cx="159" cy="152" r="3.6" /></g>
      </g>
      <path className="fm-layer" d="M196 116h46M196 126h30M196 136h38" />
      {/* headphones on the monitor */}
      <path className="fm-phones" d="M58 120q-6 -28 22 -26" />
      <rect className="fm-cup" x="52" y="118" width="12" height="22" rx="5" />
      {/* a glass of mint tea, as it should be */}
      <path className="fm-glass" d="M284 204h22l-3 26h-16z" />
      <path className="fm-tea" d="M286 214h18l-1.6 16h-14.8z" />
      <path className="fm-glass-rim" d="M283 204h24" />
      <path className="fm-mint" d="M294 210q-8-14 -2-20q8 6 2 20zM294 210q10-10 14-6q-2 8 -14 6z" />
      <g className="fm-steam"><path d="M290 196q-6-9 0-18t0-16" /><path d="M300 194q6-9 0-17t0-14" /></g>
    </svg>
  );
}

/** A real cube (CSS 3D, flat faces): it turns slowly by itself and a little more with every scroll. */
function Cube() {
  return (
    <div className="fm-cube-wrap">
      <div className="fm-cube-scroll"><div className="fm-cube">
        <i className="fm-f fm-f1" /><i className="fm-f fm-f2" /><i className="fm-f fm-f3" />
        <i className="fm-f fm-f4" /><i className="fm-f fm-f5" /><i className="fm-f fm-f6" />
      </div></div>
      <span className="fm-cube-shadow" />
    </div>
  );
}

// ── the three lines of the call ────────────────────────────────────────────────────────────────────────────────────
function Words({ side }) {
  const { t } = useTranslation();
  if (side === 'left') {
    return (<>
      <p className="fm-say fm-say-q">{t('home.call.q')}</p>
      <p className="fm-say fm-say-thanks">{t('home.call.thanks')}</p>
    </>);
  }
  return (<>
    <p className="fm-say fm-say-dots" aria-hidden="true"><span className="fm-ellipsis"><i style={{ '--k': 0 }} /><i style={{ '--k': 1 }} /><i style={{ '--k': 2 }} /></span></p>
    <p className="fm-say fm-say-a"><strong>{t('home.call.a')}</strong><span>{t('home.call.a_note')}</span></p>
  </>);
}

// ── the stage ──────────────────────────────────────────────────────────────────────────────────────────────────────
//   fixed: wide screens, behind the whole page · wash: narrower screens, only the paper and the sky behind the page
//   band:  narrower screens, the scene itself, full screen after the hero
function Stage({ mode }) {
  const ref = useRef(null);
  useStory(ref, mode === 'band' ? 'band' : 'page');
  const scene = mode !== 'wash';
  return (
    <div ref={ref} className={`fm-stage fm-stage-${mode}`} aria-hidden="true">
      <div className="fm-sky fm-sky-0" /><div className="fm-sky fm-sky-1" /><div className="fm-sky fm-sky-2" />
      {scene && (<>
        <div className="fm-par fm-par-sun"><Sun /></div>
        <div className="fm-par fm-par-city"><Skyline kind="night" /><Skyline kind="day" /></div>
        <div className="fm-par fm-par-left"><Words side="left" /><div className="fm-caller"><Caller /></div></div>
        <div className="fm-par fm-par-right"><Words side="right" /><div className="fm-desk"><Desk /><Cube /></div></div>
      </>)}
      <div className="fm-grain" />
    </div>
  );
}

/** Behind the whole page. */
export default function HomeBackground() {
  const wide = useMedia(WIDE);
  return <Stage mode={wide ? 'fixed' : 'wash'} />;
}
/** After the hero, on screens too narrow for the margins. */
export function HomeCallBand() {
  const wide = useMedia(WIDE);
  return wide ? null : <div className="fm-call"><Stage mode="band" /></div>;
}
