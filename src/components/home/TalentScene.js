import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import Icon from '../ds/Icon';
import { cldImg, cldPortrait } from '../../utils/cloudinary';
import { firstWord } from '../../utils/names';
import { loadFreelancerStats } from '../../utils/liveStats';
import useScrollScene from './useScrollScene';
import './talentScene.css';

/* The page holds still for three beats — a question, an answer, a line-up — told with real members.

     0  "Vous cherchez un talent ?"   nobody yet
     1  "Fama mennou."                members arrive around the sentence
     2  "80 freelancers vérifiés"     they line up, and the way in to the directory appears

   The browser keeps doing the scrolling (position: sticky, nothing is hijacked). The scroll only
   decides which beat we are on; the CSS plays the move between two beats by itself.
   The photos are the ones members publish in the public directory. They are loaded before the scene
   exists: without enough of them there is no scene at all, never an empty screen to scroll through. */
const API = process.env.REACT_APP_API_URL || 'https://api.famamennou.tn/api';
export const PEOPLE = 8;
const loads = src => new Promise(res => { const im = new Image(); im.onload = () => res(src); im.onerror = () => res(null); im.src = src; });
// The face crop first; the plain photo if the CDN refuses crops.
const withPhoto = async f => { const src = await loads(cldPortrait(f.photo, 480)) || await loads(cldImg(f.photo)); return src && { ...f, src }; };
const isTest = f => [f.name, f.title].some(v => /^\s*test\b/i.test(v || ''));
const BEATS = [0.2, 0.6];

export default function TalentScene() {
  const { t } = useTranslation();
  const [people, setPeople] = useState([]);
  const [count, setCount] = useState(null);
  const ready = people.length > 0;
  const [ref, beat] = useScrollScene({ at: BEATS, watch: ready });

  useEffect(() => {
    let off = false;
    fetch(`${API}/users/public/freelancers?page=1&limit=24&sort=rating`)
      .then(r => r.json())
      .then(async d => {
        const rows = (d?.rows || []).filter(r => r.photo && !isTest(r));
        const ok = [];
        for (let i = 0; i < rows.length && ok.length < PEOPLE && !off; i += PEOPLE) ok.push(...(await Promise.all(rows.slice(i, i + PEOPLE).map(withPhoto))).filter(Boolean));
        if (!off && ok.length >= PEOPLE) setPeople(ok.slice(0, PEOPLE));
      })
      .catch(() => {});
    loadFreelancerStats().then(s => { if (!off) setCount(s?.verified || null); }).catch(() => {});
    return () => { off = true; };
  }, []);

  if (!ready) return null;
  const last = count ? t('home.scene.last_n', { n: count }) : t('home.scene.last');

  return (
    <section ref={ref} className="fm-scene" data-beat={beat} aria-label={last}>
      <div className="fm-scene-stage">
        <div className="fm-scene-people" aria-hidden="true">
          {people.map((f, i) => (
            <figure key={f.id} className="fm-person" style={{ '--i': i }}>
              <div className="fm-person-drift">
                <img src={f.src} alt="" decoding="async" draggable="false" />
                <figcaption dir="auto">
                  <b>{firstWord(f.name)}</b>
                  {f.title && <span>{f.title}</span>}
                </figcaption>
              </div>
            </figure>
          ))}
        </div>
        <p className="fm-line home-h1" data-on={beat === 0 || undefined}>{t('home.scene.ask')}</p>
        <p className="fm-line home-h1" data-on={beat === 1 || undefined}>{t('home.scene.answer')}</p>
        <div className="fm-line fm-line-last" data-on={beat === 2 || undefined}>
          <h2 className="home-h2 m-0 text-ds-ink">{last}</h2>
          <Link to="/freelancers" className="ds-btn ds-btn-accent ds-btn-lg mt-7">
            {t('home.scene.cta')} <Icon name="arrow_forward" size={18} flip />
          </Link>
        </div>
      </div>
    </section>
  );
}
