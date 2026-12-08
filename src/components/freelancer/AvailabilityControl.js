import { useId } from 'react';
import { useTranslation } from 'react-i18next';

// Available / Busy / Unavailable. This is the `availability` field the backend already stores for every freelancer and
// that the directory already reads (the status pill on each card, "available first" sorting and the availability filter) —
// until now no screen let a freelancer set it. Native radio buttons: one tab stop, arrow keys, announced as a group.
const OPTIONS = [
  { value: 'available',   labelKey: 'Available',   dot: 'bg-ds-ok' },
  { value: 'busy',        labelKey: 'Busy',        dot: 'bg-ds-warn' },
  { value: 'unavailable', labelKey: 'Unavailable', dot: 'bg-ds-bad' },
];

export default function AvailabilityControl({ value = 'available', onChange, disabled = false }) {
  const { t } = useTranslation();
  const name = useId();
  return (
    <fieldset className="m-0 min-w-0 border-0 p-0" disabled={disabled}>
      <legend className="mb-2 p-0 text-[13px] font-bold text-ds-ink">{t('fl.avail_title')}</legend>
      <div className="flex flex-wrap gap-2">
        {OPTIONS.map(o => (
          <label key={o.value} className="relative cursor-pointer">
            <input type="radio" name={name} value={o.value} checked={value === o.value}
              onChange={() => onChange(o.value)} className="peer sr-only" />
            <span className="inline-flex min-h-10 items-center gap-2 rounded-full border border-ds-line px-3.5 text-[13px] font-semibold text-ds-mute transition-colors hover:text-ds-ink peer-checked:border-ds-accent peer-checked:bg-ds-accent-soft peer-checked:text-ds-ink peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ds-accent peer-disabled:opacity-60">
              <span aria-hidden="true" className={`h-2 w-2 rounded-full ${o.dot}`} />
              {t(o.labelKey)}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
