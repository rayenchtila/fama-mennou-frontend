import { useTranslation } from 'react-i18next';
import Icon from '../ds/Icon';

// The five steps of a client's project, filled only by real state (see utils/projectProgress.js).
// Hairline rail, one node per step. "Payment verified" carries the design system's verified glow
// (ds-verified) once it is done — the same mark the directory uses for "this was checked by the team".
// Wide screens label every step; a phone shows the step counter instead, so five labels never wrap.
// The same rail serves the freelancer's mission view: pass that view's own label prefix ("fl.step_") and name.
export default function ProjectRail({ steps, labelPrefix = 'cdash.step_', ariaLabelKey = 'cdash.rail_label' }) {
  const { t } = useTranslation();
  if (!steps) return null;
  const currentIdx = Math.max(0, steps.findIndex(s => s.state === 'current'));
  const currentLabel = t(`${labelPrefix}${steps[currentIdx].key}`);

  return (
    <div>
      <ol className="m-0 flex list-none items-start p-0" aria-label={t(ariaLabelKey)}>
        {steps.map((s, i) => {
          const done = s.state === 'done';
          const current = s.state === 'current';
          return (
            <li key={s.key} aria-current={current ? 'step' : undefined}
              className="relative flex min-w-0 flex-1 flex-col items-center text-center">
              {i > 0 && (
                <span aria-hidden="true"
                  className={`absolute top-[9px] h-px w-full start-[-50%] ${s.state === 'todo' ? 'bg-ds-line' : 'bg-ds-accent'}`} />
              )}
              <span
                className={`relative z-10 flex h-5 w-5 items-center justify-center rounded-full ${
                  done
                    ? `bg-ds-accent text-ds-on-accent ${s.key === 'paid' ? 'ds-verified' : ''}`  /* "payment verified" carries the system's verified glow */
                    : current
                      ? 'border-2 border-ds-accent bg-ds-canvas'
                      : 'border border-ds-line-strong bg-ds-canvas'
                }`}>
                {done && <Icon name="check" size={14} />}
                {current && <span className="h-2 w-2 rounded-full bg-ds-accent" />}
                <span className="sr-only">{t(`cdash.state_${s.state}`)}</span>
              </span>
              <span className={`mt-2 hidden px-0.5 text-[11px] font-semibold leading-4 sm:block ${
                current ? 'text-ds-ink' : done ? 'text-ds-ink-2' : 'text-ds-faint'}`}>
                {t(`${labelPrefix}${s.key}`)}
              </span>
            </li>
          );
        })}
      </ol>
      <p className="m-0 mt-2.5 text-[12px] font-semibold text-ds-mute sm:hidden">
        {t('cdash.step_counter', { n: currentIdx + 1, total: steps.length, label: currentLabel })}
      </p>
    </div>
  );
}
