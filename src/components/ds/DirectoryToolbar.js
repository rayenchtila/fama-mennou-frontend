import { useTranslation } from 'react-i18next';
import CategoryPills from './CategoryPills';
import SortSelect from './SortSelect';
import CountUp from './CountUp';

// Filters above the Freelancers and Clients lists: category chips (they scroll sideways on a phone), then
// "Sort by" and the live result count. The floating search (DirectoryStage) is what stays while scrolling.
export default function DirectoryToolbar({ category, onCategory, allCount, sortValue, onSort, sortOptions, count, countLabel }) {
  const { t } = useTranslation();
  return (
    <div className="mb-6 flex flex-col items-start justify-between gap-4 lg:mb-8">
      <CategoryPills variant="tonal" value={category} onChange={onCategory} allCount={allCount} label={t('Category')} className="-mx-5 w-[calc(100%+2.5rem)] min-w-0 px-5 md:mx-0 md:w-full md:px-0" />
      <div className="flex w-full flex-none items-center justify-between gap-4">
        <label className="flex items-center gap-2">
          <span className="whitespace-nowrap text-[13px] font-medium text-ds-mute">{t('ds.sort_by')}</span>
          <SortSelect variant="tonal" value={sortValue} onChange={onSort} options={sortOptions} label={t('ds.sort_by')} />
        </label>
        <span className="whitespace-nowrap text-[13px] font-medium text-ds-mute">
          <CountUp value={count} className="text-[15px] font-medium tabular-nums text-ds-ink" fallback="…" /> {countLabel}
        </span>
      </div>
    </div>
  );
}
