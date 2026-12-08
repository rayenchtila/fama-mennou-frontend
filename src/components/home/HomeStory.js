import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import './homeMotion.css';

// The Home hero story — "Famma mennou ?" told once, in four small scenes (see homeMotion.css for the
// motion language). One shared clock, authored here as a schedule in seconds:
//
//    0.2  a client's brief is written ................ violet · clients
//    2.2  somebody answers: typing dots → a tick ....... the signature "answer" bubble
//    6.0  the payment is secured (a stamp) ............. yellow · trust
//    6.4  a freelancer starts to work (a curve is drawn) teal · freelancers
//    7.9  a learner finishes a lesson and joins ........ orange · learners
//
// Threads join the stations (wide screens); three small beads then travel along them every ~13 s.
// No invented names, figures or text: bars stand for text. Nothing is decoration for its own sake —
// every movement is a step of the story.
const TS = 0.85; // one knob for the whole tempo
const sec = s => `${(s * TS).toFixed(2)}s`;
const at = (s, dur) => ({ '--at': sec(s), ...(dur ? { '--dur': sec(dur) } : null) });

// ── the four scenes (all 280 × 200, same flat style: ink outline, white face, solid colour plate) ──────────────
function ArtBrief() {
  const rows = [{ cy: 98, w: 128, a: 1.3 }, { cy: 128, w: 98, a: 1.8 }, { cy: 158, w: 114, a: 2.3 }];
  return (
    <svg viewBox="0 0 280 200" className="fm-svg fm-ca" focusable="false">
      <rect className="fm-plate" x="23" y="19" width="252" height="180" rx="16" />
      <rect className="fm-face" x="14" y="10" width="252" height="180" rx="16" />
      <rect className="fm-tile" x="34" y="28" width="30" height="30" rx="9" />
      <path className="fm-stroke" d="M49 36.5v13M42.5 43h13" />
      <rect className="fm-bar fm-grow" x="76" y="33" width="104" height="8" rx="4" style={at(0.8, 0.5)} />
      <rect className="fm-bar-s fm-grow" x="76" y="48" width="66" height="6" rx="3" style={at(1.0, 0.45)} />
      <rect className="fm-pill fm-pop" x="196" y="32" width="54" height="22" rx="11" style={at(1.1)} />
      <rect className="fm-solid-soft fm-pop" x="210" y="40" width="26" height="6" rx="3" style={at(1.2)} />
      <path className="fm-rule" d="M34 74H246" />
      {rows.map(r => (
        <g key={r.cy}>
          <rect className="fm-box" x="34" y={r.cy - 9} width="18" height="18" rx="6" />
          <rect className="fm-bar fm-grow" x="64" y={r.cy - 4} width={r.w} height="8" rx="4" style={at(r.a - 0.35, 0.5)} />
          <path className="fm-draw fm-t fm-draw-a" pathLength="1" d={`M38.5 ${r.cy}l4 4.5 7-8.5`} style={at(r.a, 0.4)} />
        </g>
      ))}
      <g className="fm-stamped" style={at(6.0)}>
        <path className="fm-shield" d="M226 120l22 8.5v14c0 13-9.5 21.5-22 25.5-12.5-4-22-12.5-22-25.5v-14z" />
        <path className="fm-shield-tick" d="M216 143l7 7 13-15" />
      </g>
    </svg>
  );
}

function ArtChat() {
  return (
    <svg viewBox="0 0 280 200" className="fm-svg fm-ca" focusable="false">
      <rect className="fm-plate" x="23" y="19" width="252" height="180" rx="16" />
      <rect className="fm-face" x="14" y="10" width="252" height="180" rx="16" />
      {/* the question */}
      <g className="fm-pop" style={at(3.0)}>
        <path className="fm-bubble" d="M50 30H156A16 16 0 0 1 172 46V62A16 16 0 0 1 156 78H72L46 92L52 78H50A16 16 0 0 1 34 62V46A16 16 0 0 1 50 30Z" />
        <rect className="fm-bar" x="50" y="45" width="96" height="7" rx="3.5" />
        <rect className="fm-bar-s" x="50" y="59" width="62" height="6" rx="3" />
      </g>
      {/* the answer: three dots while somebody types, then a tick */}
      <g className="fm-cb">
        <g className="fm-pop" style={at(3.6)}>
          <path className="fm-bubble fm-bubble-final fm-solidify" style={at(5.6)} d="M122 104H224A18 18 0 0 1 242 122V142A18 18 0 0 1 224 160H216L240 176L194 160H122A18 18 0 0 1 104 142V122A18 18 0 0 1 122 104Z" />
          <g className="fm-typing" style={{ ...at(3.9), '--len': sec(1.7) }}>
            {[0, 1, 2].map(k => <circle key={k} className="fm-dot" style={{ '--k': k }} cx={146 + k * 27} cy="132" r="5" />)}
          </g>
          <path className="fm-draw fm-tick-white fm-draw-a" pathLength="1" d="M158 133l10 10 22-22" style={at(5.7, 0.4)} />
        </g>
      </g>
    </svg>
  );
}

function ArtLaptop() {
  const curve = 'M94 114C116 92 140 124 168 100S204 92 214 78';
  return (
    <svg viewBox="0 0 280 200" className="fm-svg fm-cb" focusable="false">
      <rect className="fm-plate" x="43" y="23" width="212" height="136" rx="12" />
      <rect className="fm-face" x="34" y="14" width="212" height="136" rx="12" />
      <rect className="fm-well" x="46" y="26" width="188" height="112" rx="6" />
      <rect className="fm-tile" x="54" y="38" width="14" height="14" rx="4" />
      <rect className="fm-bar-s" x="54" y="60" width="14" height="14" rx="4" />
      <rect className="fm-bar-s" x="54" y="82" width="14" height="14" rx="4" />
      <rect className="fm-artboard" x="82" y="36" width="140" height="92" rx="6" />
      <circle className="fm-tile fm-pop" cx="112" cy="66" r="14" style={at(7.0)} />
      <rect className="fm-bar fm-grow" x="138" y="58" width="62" height="8" rx="4" style={at(7.2, 0.5)} />
      <rect className="fm-bar-s fm-grow" x="138" y="72" width="44" height="6" rx="3" style={at(7.4, 0.45)} />
      <path className="fm-draw fm-curve fm-draw-a" pathLength="1" d={curve} style={at(7.1, 1.7)} />
      <path className="fm-pen" pathLength="1" d={curve} style={at(7.1, 1.7)} />
      <rect className="fm-face" x="18" y="148" width="244" height="10" rx="5" />
      <rect className="fm-bar-s" x="112" y="148" width="56" height="5" rx="2.5" />
    </svg>
  );
}

function ArtLearn() {
  return (
    <svg viewBox="0 0 280 200" className="fm-svg fm-cc" focusable="false">
      <rect className="fm-plate" x="23" y="19" width="252" height="180" rx="16" />
      <rect className="fm-face" x="14" y="10" width="252" height="180" rx="16" />
      <rect className="fm-well" x="30" y="26" width="220" height="98" rx="10" />
      <circle className="fm-tile" cx="140" cy="75" r="22" />
      <path className="fm-solid" d="M133 64l19 11-19 11z" />
      <g className="fm-hop" style={at(10.8)}>
        <path className="fm-tile" d="M222 36l22 9-22 9-22-9z" />
        <path className="fm-stroke" d="M208 50v7c0 4 28 4 28 0v-7M244 45v10" />
        <circle className="fm-solid" cx="244" cy="58" r="2.4" />
      </g>
      <rect className="fm-bar-s" x="30" y="136" width="220" height="6" rx="3" />
      <rect className="fm-solid fm-grow" x="30" y="136" width="220" height="6" rx="3" style={at(8.6, 1.8)} />
      <rect className="fm-box" x="32" y="155" width="14" height="14" rx="7" />
      <path className="fm-draw fm-t fm-draw-a" pathLength="1" d="M35.5 162l2.8 3 5-6" style={at(9.2, 0.4)} />
      <rect className="fm-bar" x="54" y="158" width="118" height="8" rx="4" />
      <rect className="fm-box" x="32" y="173" width="14" height="14" rx="7" />
      <path className="fm-draw fm-t fm-draw-a" pathLength="1" d="M35.5 180l2.8 3 5-6" style={at(10.0, 0.4)} />
      <rect className="fm-bar" x="54" y="176" width="88" height="8" rx="4" />
      <g className="fm-stamped" style={at(10.5)}>
        <rect className="fm-cert" x="206" y="152" width="40" height="30" rx="5" />
        <path className="fm-stroke" d="M214 161h24M214 168h14" />
        <circle className="fm-solid" cx="237" cy="175" r="5" />
      </g>
    </svg>
  );
}

const SCENES = [
  { id: 'brief', pos: 'fm-pos-brief', from: 'fm-from-s', at: 0.2, Art: ArtBrief },
  { id: 'chat', pos: 'fm-pos-chat', from: 'fm-from-s', at: 2.2, Art: ArtChat },
  { id: 'laptop', pos: 'fm-pos-laptop', from: 'fm-from-e', at: 6.4, Art: ArtLaptop },
  { id: 'learn', pos: 'fm-pos-learn', from: 'fm-from-e', at: 7.9, Art: ArtLearn },
];

// ── plumbing ────────────────────────────────────────────────────────────────────────────────────────────────────
/** Wide screens get the framed story with threads; everything else gets the grid. */
function useWide(query = '(min-width: 1360px)') {
  const read = () => typeof window !== 'undefined' && !!window.matchMedia?.(query).matches;
  const [wide, setWide] = useState(read);
  useEffect(() => {
    const mq = window.matchMedia?.(query);
    if (!mq) return undefined;
    const on = () => setWide(mq.matches);
    on();
    mq.addEventListener ? mq.addEventListener('change', on) : mq.addListener(on);
    return () => (mq.removeEventListener ? mq.removeEventListener('change', on) : mq.removeListener(on));
  }, [query]);
  return wide;
}

/** The story plays only while it is on screen; out of view it is paused and costs nothing. */
function useLive() {
  const ref = useRef(null);
  const [live, setLive] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    if (typeof IntersectionObserver === 'undefined') { setLive(true); return undefined; }
    const io = new IntersectionObserver(([entry]) => setLive(entry.isIntersecting), { threshold: 0.05 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return [ref, live];
}

// ── the threads (wide only): up the first column, over the form card, down the second ───────────────────────────
function buildThreads(frame, els) {
  const box = el => ({ x: el.offsetLeft, y: el.offsetTop, w: el.offsetWidth, h: el.offsetHeight });
  const brief = box(els.brief), chat = box(els.chat), laptop = box(els.laptop), learn = box(els.learn);
  const r = n => Math.round(n * 10) / 10;
  const bx = brief.x + brief.w / 2, cx = chat.x + chat.w / 2, lx = laptop.x + laptop.w / 2, nx = learn.x + learn.w / 2;
  const peak = 26;                                              // how high the arc rises above the form card
  const ctrl = (8 * peak - chat.y - laptop.y) / 6;
  return {
    a: `M${r(bx)} ${r(brief.y)}L${r(cx)} ${r(chat.y + chat.h)}`,
    b: `M${r(cx)} ${r(chat.y)}C${r(cx)} ${r(ctrl)} ${r(lx)} ${r(ctrl)} ${r(lx)} ${r(laptop.y)}`,
    c: `M${r(lx)} ${r(laptop.y + laptop.h)}L${r(nx)} ${r(learn.y)}`,
    cx: r(cx), lx: r(lx), ly1: r(laptop.y + laptop.h), ly2: r(learn.y),
  };
}

function Threads({ geo }) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const gb = `fmb${uid}`, gc = `fmc${uid}`;
  return (
    <svg className="fm-threads" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={gb} gradientUnits="userSpaceOnUse" x1={geo.cx} y1="0" x2={geo.lx} y2="0">
          <stop offset="0" style={{ stopColor: 'rgb(var(--fm-a))' }} />
          <stop offset="1" style={{ stopColor: 'rgb(var(--fm-b))' }} />
        </linearGradient>
        <linearGradient id={gc} gradientUnits="userSpaceOnUse" x1="0" y1={geo.ly1} x2="0" y2={geo.ly2}>
          <stop offset="0" style={{ stopColor: 'rgb(var(--fm-b))' }} />
          <stop offset="1" style={{ stopColor: 'rgb(var(--fm-c))' }} />
        </linearGradient>
      </defs>
      <path className="fm-thread" pathLength="1" d={geo.a} style={{ ...at(1.0, 1.2), stroke: 'rgb(var(--fm-a))' }} />
      <path className="fm-thread" pathLength="1" d={geo.b} style={{ ...at(5.6, 1.5), stroke: `url(#${gb})` }} />
      <path className="fm-thread" pathLength="1" d={geo.c} style={{ ...at(7.0, 1.0), stroke: `url(#${gc})` }} />
      <path className="fm-bead" pathLength="1" d={geo.a} style={at(12.5)} />
      <path className="fm-bead" pathLength="1" d={geo.b} style={at(14.5)} />
      <path className="fm-bead" pathLength="1" d={geo.c} style={at(16.5)} />
    </svg>
  );
}

function Frame() {
  const [ref, live] = useLive();
  const els = useRef({});
  const [geo, setGeo] = useState(null);
  useLayoutEffect(() => {
    const root = ref.current;
    if (!root) return undefined;
    const measure = () => {
      if (!SCENES.every(s => els.current[s.id])) return;
      const next = buildThreads(root, els.current);
      setGeo(prev => (prev && JSON.stringify(prev) === JSON.stringify(next) ? prev : next));
    };
    measure();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
    ro?.observe(root);
    window.addEventListener('resize', measure);
    return () => { ro?.disconnect(); window.removeEventListener('resize', measure); };
  }, [ref]);

  return (
    <div ref={ref} className="fm-story fm-frame" data-live={live ? '1' : '0'} aria-hidden="true">
      {geo && <Threads geo={geo} />}
      {SCENES.map(({ id, pos, from, at: t0, Art }) => (
        <div key={id} ref={el => { els.current[id] = el; }} className={`fm-scene ${pos} ${from}`} style={at(t0)}><Art /></div>
      ))}
    </div>
  );
}

function Strip() {
  const [ref, live] = useLive();
  return (
    <div ref={ref} className="fm-story fm-strip" data-live={live ? '1' : '0'} aria-hidden="true">
      {SCENES.map(({ id, at: t0, Art }) => (
        <div key={id} className="fm-scene fm-from-b" style={at(t0)}><Art /></div>
      ))}
    </div>
  );
}

/** Behind and beside the add-project form, from 1360px: four stations joined by a thread. */
export function HomeStoryFrame() { return useWide() ? <Frame /> : null; }
/** Narrower screens: the same four scenes in a grid at the end of the hero. */
export function HomeStoryStrip() { return useWide() ? null : <Strip />; }
