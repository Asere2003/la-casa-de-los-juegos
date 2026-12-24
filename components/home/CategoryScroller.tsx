import type { Category } from '@/types/index'
import CategoryPill from '@/components/home/CategoryPill'
import { getLocale, getTranslations } from 'next-intl/server'
import { localizedCategoryName } from '@/lib/i18n/product'

type CategoryScrollerProps = {
  items: Category[]
}

export default async function CategoryScroller({ items }: CategoryScrollerProps) {
  const tCat      = await getTranslations('categories')
  const locale = await getLocale()
  const tCatalogue = await getTranslations('catalogue')

  return (
    <section className="py-14 bg-[var(--color-surface)] border-b border-[var(--color-outline-var)]/20" aria-label={tCatalogue('category')}>
      <div className="px-6 max-w-7xl mx-auto">
        <p className="section-label mb-6 text-center">{tCatalogue('category')}</p>
        <div className="flex overflow-x-auto no-scrollbar gap-5 pb-3 items-start justify-start md:justify-center">
          {items.map(item => (
            <CategoryPill
              key={item.slug}
              item={item}
              label={tCat.has(item.key) ? tCat(item.key as never) : localizedCategoryName(item, locale)}
            />
          ))}
        </div>
      </div>
    </section>
  )
}