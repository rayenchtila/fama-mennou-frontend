import { Children } from 'react';

// Small pieces shared by the client and freelancer dashboards, so the two screens are built from the same parts.

// A text link in a section header. The negative margin keeps the header's height while the link's own box is
// 40 px tall — a comfortable touch target instead of a 20 px line of text.
export const SECTION_LINK = 'inline-flex min-h-10 items-center -my-2.5 text-[13px] font-semibold text-ds-accent hover:underline';

// A section title on a hairline rule, with an optional link or control at the far end.
export function SectionHead({ title, aside, id }) {
  return (
    <div className="mb-3 flex items-baseline justify-between gap-3 border-b border-ds-line pb-2.5">
      <h2 id={id} className="m-0 text-[15px] font-bold text-ds-ink">{title}</h2>
      {aside}
    </div>
  );
}

// One figure of an overview. A figure that asks for the person's attention is set in the accent.
//   value  a count (also what `attention` looks at)
//   text   something shown instead of the count, e.g. an amount or "—"
//   unit   a unit set small beside `text` ("TND"): an amount reads "470.00 TND" without the unit eating the width
export function Figure({ value, label, attention, text, unit }) {
  const shown = text !== undefined ? text : value;
  return (
    <div className="min-w-0 bg-ds-card p-4 md:p-5">
      <span className={`block truncate font-extrabold leading-none tabular-nums ${unit ? 'text-[24px] md:text-[26px]' : 'text-[28px] md:text-[32px]'} ${attention && value > 0 ? 'text-ds-accent' : 'text-ds-ink'}`}>
        {shown}{unit && <>{' '}<span className="text-[14px] font-bold text-ds-mute">{unit}</span></>}
      </span>
      <span className="mt-2 block text-[12px] font-semibold leading-snug text-ds-mute">{label}</span>
    </div>
  );
}

// The strip of figures. Four sit two-by-two on a phone and in a row from tablet up; three sit in a column on a phone and
// a row from small tablets — so the strip never ends with an empty cell.
export function FigureGrid({ children, label }) {
  const three = Children.toArray(children).length === 3;
  return (
    <section aria-label={label}>
      <div className={`grid gap-px overflow-hidden rounded-2xl border border-ds-line bg-ds-line ${three ? 'grid-cols-1 sm:grid-cols-3' : 'grid-cols-2 md:grid-cols-4'}`}>{children}</div>
    </section>
  );
}
