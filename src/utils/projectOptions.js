// The choices a client picks when publishing a project. The STORED values are the French strings below —
// they are the data (projects.experience / projects.period hold exactly these), and PERIOD_DAYS reads them back —
// so they must never be translated at the source. optionLabel() gives the label in the visitor's language and
// falls back to the stored text for anything else (older or hand-typed values).

export const EXPERIENCE_OPTIONS = ['Débutant (0-1 an)', '1-2 ans', '3-5 ans', '5-10 ans', '10+ ans'];
export const PERIOD_OPTIONS     = ['De 1 à 3 jours', 'De 4 à 7 jours', 'De 1 à 2 semaines', 'De 2 à 4 semaines', 'De 1 à 3 mois', 'Plus de 3 mois'];
export const PERIOD_DAYS        = { 'De 1 à 3 jours': 2, 'De 4 à 7 jours': 5, 'De 1 à 2 semaines': 10, 'De 2 à 4 semaines': 21, 'De 1 à 3 mois': 60, 'Plus de 3 mois': 90 };

const KINDS = { experience: ['exp', EXPERIENCE_OPTIONS], period: ['per', PERIOD_OPTIONS] };

export function optionLabel(t, kind, value) {
  if (!value) return value;
  const [prefix, list] = KINDS[kind] || [];
  const i = list ? list.indexOf(value) : -1;
  return i < 0 ? value : t(`prp.opt.${prefix}${i}`, { defaultValue: value });
}
