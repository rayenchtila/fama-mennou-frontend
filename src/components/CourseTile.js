import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import Icon from './ds/Icon';
import { CATEGORY_ICON } from './ds/categories';
import { cldImg } from '../utils/cloudinary';
import { firstWord, getInitials } from '../utils/names';
import { emailName } from '../utils/memberId';

/* The inside of a course card, shared by the catalogue and the Home page: picture set into the card, who teaches,
   title, one line of facts, then one label and the price. The parent draws the card itself (`ds-card`, position relative).
   Everything shown is a field the course really has; a label is only given when it is true. */
const DAY = 86400000;
const POPULAR_FROM = 10; // learners

export function fmtDuration(min) { // 570 min → "9h30", 45 min → "45 min"
  const m = Math.round(Number(min) || 0);
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60), rest = m % 60;
  return rest ? `${h}h${String(rest).padStart(2, '0')}` : `${h}h`;
}

export function coursePrice(c) {
  const full = Number(c.full_price || 0), pct = Number(c.discount_pct || 0);
  const final = pct > 0 ? full * (1 - pct / 100) : full;
  return { full, pct: full > 0 ? pct : 0, final, free: final === 0 };
}

function labelOf(c, price) {
  if (price.pct > 0) return { text: `-${price.pct}%`, icon: 'sell', tone: 'bg-ds-accent-soft text-ds-accent' };
  if (Number(c.total_students || 0) >= POPULAR_FROM) return { key: 'csp.tag_popular', icon: 'trending_up', tone: 'bg-ds-accent-soft text-ds-accent' };
  if (c.created_at && Date.now() - new Date(c.created_at) < 30 * DAY) return { key: 'home.ff.new', tone: 'border border-ds-line text-ds-ink-2' };
  return null;
}

/** A photo that may be missing or refuse to load: what is underneath then stays visible. */
function Photo({ src, className }) {
  const [bad, setBad] = useState(false);
  return src && !bad ? <img src={cldImg(src)} alt="" loading="lazy" onError={() => setBad(true)} className={className} /> : null;
}

/** `row`: on a phone the picture sits beside the text (for a list); otherwise it is always on top. */
export default function CourseTile({ course: c, row = false }) {
  const { t } = useTranslation();
  const teacher = firstWord(c.instructor_name) || emailName(c.creator_email, '') || t('csp.instructor');
  const price = coursePrice(c);
  const label = labelOf(c, price);
  const rating = Number(c.avg_rating || 0);
  const facts = [
    t('csp.kind'),
    Number(c.lesson_count) > 0 && t('csp.chapters', { count: Number(c.lesson_count) }),
    Number(c.total_duration_min) > 0 && `\u2068${fmtDuration(c.total_duration_min)}\u2069`, // isolated: "25 min" must not turn round in Arabic
  ].filter(Boolean);

  return (
    <div className={`flex h-full min-w-0 ${row ? 'gap-3 sm:flex-col sm:gap-0' : 'flex-col'}`}>
      <div className={`relative flex flex-none items-center justify-center overflow-hidden rounded-[10px] bg-ds-accent-soft ${row ? 'h-24 w-24 sm:aspect-video sm:h-auto sm:w-full' : 'aspect-video w-full'}`}>
        <Icon name={CATEGORY_ICON[c.category] || 'school'} size={row ? 34 : 40} className="text-ds-accent" />
        <Photo src={c.thumbnail_url} className="absolute inset-0 h-full w-full object-cover" />
      </div>

      <div className={`flex min-w-0 flex-1 flex-col ${row ? 'sm:px-2 sm:pb-2 sm:pt-3' : 'px-2 pb-2 pt-3'}`}>
        <p className={`m-0 flex min-w-0 items-center gap-2 text-[14px] text-ds-ink-2 ${row ? 'max-sm:pe-9' : ''}`}>
          <span className="relative flex h-7 w-7 flex-none items-center justify-center overflow-hidden rounded-md border border-ds-line bg-ds-high text-[11px] font-medium text-ds-ink-2" aria-hidden="true">
            {getInitials(teacher)}
            <Photo src={c.instructor_photo} className="absolute inset-0 h-full w-full object-cover" />
          </span>
          <span dir="auto" className="truncate">{teacher}</span>
        </p>
        <h3 dir="auto" className="m-0 mt-2 line-clamp-2 text-[17px] font-medium leading-[1.3] text-ds-ink [text-wrap:pretty] sm:line-clamp-3">
          {/* the link covers the whole card */}
          <Link to={`/courses/${c.id}`} className="after:absolute after:inset-0 after:rounded-[inherit] after:content-['']">{c.title}</Link>
        </h3>
        <p className="m-0 mt-1.5 flex flex-wrap items-center gap-x-1.5 text-[13px] text-ds-mute">
          {rating > 0 && (
            <span className="inline-flex items-center gap-1 text-ds-ink">
              <Icon name="star" size={14} fill />
              <span className="tabular-nums">{rating.toFixed(1)}</span>
              {Number(c.review_count) > 0 && <span className="tabular-nums text-ds-mute">({c.review_count})</span>}
              <span aria-hidden="true" className="text-ds-mute">·</span>
            </span>
          )}
          {facts.join(' · ')}
        </p>
        <div className="mt-auto flex min-h-[2.25rem] flex-wrap items-end justify-between gap-x-3 gap-y-1.5 pt-3">
          {label ? (
            <span className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[13px] font-medium leading-5 ${label.tone}`}>
              {label.icon && <Icon name={label.icon} size={14} />}<bdi>{label.key ? t(label.key) : label.text}</bdi>
            </span>
          ) : <span />}
          <span className="inline-flex items-baseline gap-1.5 whitespace-nowrap">
            {price.pct > 0 && <s className="text-[13px] tabular-nums text-ds-mute">{price.full.toFixed(0)}</s>}
            <bdi className="text-[16px] font-medium tabular-nums text-ds-ink">{price.free ? t('cc.free') : `${price.final.toFixed(0)} TND`}</bdi>
          </span>
        </div>
      </div>
    </div>
  );
}
