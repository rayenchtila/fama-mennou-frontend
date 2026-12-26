import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import Icon from '../ds/Icon';
import CountUp from '../ds/CountUp';
import useScrollScene from '../home/useScrollScene';
import useMediaQuery from '../../hooks/useMediaQuery';
import { cldPortrait } from '../../utils/cloudinary';
import { firstWord } from '../../utils/names';
import { budgetLabel } from '../../utils/budget';
import { optionLabel } from '../../utils/projectOptions';
import './directory.css';

const API = process.env.REACT_APP_API_URL || 'https://api.famamennou.tn/api';
const isTest = v => /^\s*test\b/i.test(v || '');
// "Développeur Full Stack | Angular, FastAPI" → the trade alone.
const trade = title => String(title || '').split(/\s*[|•/,]\s*/)[0].trim();

// The moving pictures come from the public directory, once per visit; without data the panel stands alone.
function useRows(path) {
  const [rows, setRows] = useState([]);
  useEffect(() => {
    let off = false;
    fetch(`${API}${path}`).then(r => r.json()).then(d => { if (!off && Array.isArray(d?.rows)) setRows(d.rows); }).catch(() => {});
    return () => { off = true; };
  }, [path]);
  return rows;
}

function Tile({ f, tone }) {
  const [photo, setPhoto] = useState(!!f.photo);
  return (
    <Link to={`/profile/${encodeURIComponent(f.email)}`} tabIndex={-1} className="dir-tile" data-tone={tone || undefined} data-photo={photo || undefined}>
      {photo && <img src={cldPortrait(f.photo, 480)} alt="" loading="lazy" decoding="async" draggable="false" onError={() => setPhoto(false)} />}
      <strong dir="auto">{trade(f.title)}</strong>
      <span dir="auto"><b>{firstWord(f.name)}</b>{f.region}</span>
    </Link>
  );
}

/* What both scenes share: it rests while nobody can see it or after "pause", and there is always a way straight to the list. */
function useRest(ref, ready) {
  const [seen, setSeen] = useState(true);
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    if (!ref.current || typeof IntersectionObserver === 'undefined') return undefined;
    const io = new IntersectionObserver(([e]) => setSeen(e.isIntersecting));
    io.observe(ref.current);
    return () => io.disconnect();
  }, [ref, ready]);
  return { hold: seen && !paused ? '' : 'dir-hold', paused, toggle: () => setPaused(p => !p) };
}

function Controls({ rest, onSkip }) {
  const { t } = useTranslation();
  const label = t(rest.paused ? 'dir.play' : 'dir.pause');
  return (
    <div className="dir-controls">
      <button type="button" className="dir-skip" onClick={onSkip}>{t('dir.skip')} <Icon name="arrow_downward" size={19} /></button>
      <button type="button" className="dir-pause" aria-pressed={rest.paused} aria-label={label} title={label} onClick={rest.toggle}>
        <Icon name={rest.paused ? 'play_arrow' : 'pause'} size={20} />
      </button>
    </div>
  );
}

/* Freelancers. The wall is pinned to the whole screen; the panel lies on it and leaves with the scroll. From there the
   scroll itself drives the columns, one up and the next down, so that dozens of members go by. */
function TalentScene({ children, onSkip }) {
  const [ref] = useScrollScene();
  const rest = useRest(ref, true);
  const rows = useRows('/users/public/freelancers?page=1&limit=48&sort=rating');
  const phone = useMediaQuery('(max-width: 639px)');
  const wide = useMediaQuery('(min-width: 1024px)');
  // columns · tiles in one column at least · how many times a column is written (the loop has no seam, and never runs out)
  const [cols, least, copies] = phone ? [2, 14, 2] : wide ? [6, 8, 4] : [4, 10, 3];
  const columns = useMemo(() => {
    const people = rows.filter(f => trade(f.title) && !isTest(f.name) && !isTest(f.title));
    if (people.length < 6) return [];
    const long = Math.max(least, Math.ceil(people.length / cols));
    return [...Array(cols)].map((_, c) => [...Array(long)].map((__, i) => people[(c + i * cols) % people.length]));
  }, [rows, cols, least]);
  return (
    <section ref={ref} className={`dir-hero dir-hero-wall ${rest.hold}`}>
      <div className="dir-stage">
        <div className="dir-wall" aria-hidden="true" style={{ '--cols': cols, '--copies': copies }}>
          {columns.map((col, c) => (
            <div key={c} className="dir-col"><div>{[...Array(copies)].flatMap(() => col).map((f, i) => <Tile key={i} f={f} tone={(c + i) % 4 === 1} />)}</div></div>
          ))}
        </div>
        <Controls rest={rest} onSkip={onSkip} />
      </div>
      <div className="ds-wrap dir-over">{children}</div>
    </section>
  );
}

/* Clients. One project fills the screen, written on a sheet pegged to the line; the scroll pulls the line to the next one. */
const PROJECTS = 6;
const Wire = () => <svg viewBox="0 0 100 30" preserveAspectRatio="none"><path d="M0 4 Q50 34 100 4" vectorEffect="non-scaling-stroke" /></svg>;
const ends = side => [1, 2].map(i => <li key={side + i} className="dir-end"><Wire /></li>);   // the line goes on past the first and last sheet
function ProjectScene({ onSkip }) {
  const { t } = useTranslation();
  const rows = useRows('/projects/browse/open?page=1&limit=10&sort=newest&status=open');
  const open = useMemo(() => rows.filter(p => (p.status || 'open') === 'open' && !isTest(p.title)).slice(0, PROJECTS), [rows]);
  const n = open.length;
  const at = useMemo(() => [...Array(Math.max(0, n - 1))].map((_, i) => Number(((i + 1) / n).toFixed(3))), [n]);
  const [ref, beat] = useScrollScene({ at, watch: n });
  const rest = useRest(ref, n);
  if (!n) return null;
  return (
    <section ref={ref} className={`dir-line ${rest.hold}`} style={{ '--n': n, '--b': beat }}>
      <div className="dir-stage">
        <ul aria-hidden="true">
          {ends('a')}
          {open.map((p, i) => {
            const budget = budgetLabel(p.budget);
            return (
              <li key={p.id} data-on={beat === i || undefined}>
                <Wire />
                <article className="dir-sheet">
                  <p className="dir-sheet-top"><span dir="auto">{p.period ? String(optionLabel(t, 'period', p.period)).replace(/^de\s+/i, '') : ''}</span><span dir="ltr">{i + 1} / {n}</span></p>
                  <h2 dir="auto" data-short={p.title.trim().length < 24 || undefined}>{p.title}</h2>
                  {p.description && <p dir="auto" className="dir-sheet-text">{p.description}</p>}
                  <div className="dir-sheet-foot">
                    <b dir="auto">{budget || t('prp.budget_unset')}</b>
                    <Link to={`/project/${p.id}`} tabIndex={-1} className="ds-btn ds-btn-primary !rounded-[8px]">{t('cp.view_details')}</Link>
                  </div>
                </article>
              </li>
            );
          })}
          {ends('b')}
        </ul>
        <Controls rest={rest} onSkip={onSkip} />
      </div>
    </section>
  );
}

function SearchField({ value, onChange, placeholder, inputRef }) {
  const { t } = useTranslation();
  const own = useRef(null);
  const ref = inputRef || own;
  return (
    <label className="dir-field">
      <Icon name="search" size={20} className="flex-none text-ds-faint" />
      <input ref={ref} type="text" value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder}
        aria-label={placeholder} enterKeyHint="search" autoComplete="off" />
      {value && (
        <button type="button" className="ds-iconbtn !h-8 !w-8 flex-none" aria-label={t('Clear search')} onClick={() => { onChange(''); ref.current?.focus(); }}>
          <Icon name="close" size={17} />
        </button>
      )}
    </label>
  );
}

function RegionField({ region, className = '' }) {
  return (
    <label className={`dir-field ${className}`}>
      <Icon name="location_on" size={18} className="flex-none text-ds-faint" />
      <select value={region.value} onChange={e => region.onChange(e.target.value)} aria-label={region.label}>
        <option value="">{region.allLabel}</option>
        {region.options.map(r => <option key={r} value={r}>{r}</option>)}
      </select>
      <Icon name="expand_more" size={18} className="pointer-events-none flex-none text-ds-faint" />
    </label>
  );
}

/* scene = "wall" (Freelancers) | "line" (Clients).  region = { value, onChange, options, allLabel, label }.
   facts = [{ value, label, loading }], the live figures.
   onSubmit applies the search and brings the results into view; onSkip only brings them into view. */
export default function DirectoryStage({ scene, title, subtitle, search, onSearch, onSubmit, onSkip, placeholder, region, filterLabel, facts }) {
  const top = useRef(null);
  const [docked, setDocked] = useState(false);

  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return undefined;
    // The floating search arrives once the whole opening has gone by: nothing lies over the full-screen scene.
    const io = new IntersectionObserver(([e]) => setDocked(!e.isIntersecting && e.boundingClientRect.top < 0), { rootMargin: '-320px 0px 0px 0px' });
    io.observe(top.current);
    return () => io.disconnect();
  }, []);

  // Someone who arrives with a search from the Home page came for the results.
  const arrive = useRef(search ? onSubmit : null);
  useEffect(() => {
    if (!arrive.current) return undefined;
    const id = setTimeout(() => arrive.current?.(), 500);
    return () => clearTimeout(id);
  }, []);

  const submit = e => { e.preventDefault(); e.currentTarget.querySelector('input')?.blur(); onSubmit?.(); };

  const panel = (
    <div className="dir-panel">
      <div className="dir-title">
        <h1>{title}</h1>
        <p>{subtitle}</p>
      </div>
      <div className="dir-search">
        <form role="search" onSubmit={submit} className="dir-form dir-form-row">
          <SearchField value={search} onChange={onSearch} placeholder={placeholder} />
          <RegionField region={region} />
          <button type="submit" className="ds-btn ds-btn-primary min-h-[52px] !rounded-[10px] !px-5">{filterLabel}</button>
        </form>
        <p className="dir-facts">
          {facts.map(f => (
            <span key={f.label}><b><CountUp value={f.value} fallback={f.loading ? '…' : '—'} /></b> {f.label}</span>
          ))}
        </p>
      </div>
    </div>
  );

  return (
    <>
      <div ref={top}>
        {scene === 'wall' ? <TalentScene onSkip={onSkip}>{panel}</TalentScene> : (
          <>
            <section className="dir-hero dir-hero-line"><div className="ds-wrap">{panel}</div></section>
            <ProjectScene onSkip={onSkip} />
          </>
        )}
      </div>

      <div className="dir-dock" data-on={docked || undefined}>
        <form role="search" aria-label={filterLabel} onSubmit={submit}>
          <SearchField value={search} onChange={onSearch} placeholder={placeholder} />
          <RegionField region={region} className="dir-dock-region" />
          <button type="submit" className="ds-btn ds-btn-primary !min-h-11 flex-none !rounded-[10px] !px-3.5" aria-label={filterLabel}>
            <Icon name="arrow_forward" size={20} flip />
          </button>
        </form>
      </div>
    </>
  );
}
