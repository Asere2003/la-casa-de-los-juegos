'use client'

import { useCallback, useState } from 'react'

import ActiveFilters from '@/components/catalogo/ActiveFilters'
import type { CatalogFilters } from '@/types/catalog'
import CatalogHeader from '@/components/catalogo/CatalogHeader'
import FilterSidebar from '@/components/catalogo/FilterSidebar'
import type { Product } from '@/types'
import ProductGrid from '@/components/catalogo/ProductGrid'
import SortSelect from '@/components/catalogo/SortSelect'
import { Link, useRouter } from '@/i18n/navigation'
import { localizedCategoryName } from '@/lib/i18n/product'
import { useLocale } from 'next-intl'
import { useTranslations } from 'next-intl'

interface SearchParams {
  category?: string
  difficulty?: string
  players?: string
  search?: string
  sort?: string
  minPrice?: string
  maxPrice?: string
}

interface Props {
  initialSearchParams: SearchParams
  initialProducts: Product[]
  categoryPages: { slug: string; name: string; name_en: string; name_cat: string }[]
  userId?: string | null     
  favoriteIds?: string[]       
}

const DEFAULT_FILTERS: CatalogFilters = {
  category: '', minPrice: 0, maxPrice: 500,
  difficulty: '', players: '', search: '', sort: 'newest',
}

export default function CatalogoContent({ initialSearchParams, initialProducts, categoryPages, userId = null, favoriteIds = [] }: Props) {
  const router = useRouter()
  const locale = useLocale()
  const tCategoryPages = useTranslations('category_pages')
  const tCatalogue = useTranslations('catalogue')

  const [filters, setFilters] = useState<CatalogFilters>({
    category:   initialSearchParams.category   || '',
    minPrice:   Number(initialSearchParams.minPrice)  || 0,
    maxPrice:   Number(initialSearchParams.maxPrice)  || 500,
    difficulty: initialSearchParams.difficulty || '',
    players:    initialSearchParams.players    || '',
    search:     initialSearchParams.search     || '',
    sort:       initialSearchParams.sort       || 'newest',
  })

  const [sidebarOpen, setSidebarOpen] = useState(false)

  const updateFilters = useCallback((newFilters: Partial<CatalogFilters>) => {
    const updated = { ...filters, ...newFilters }
    setFilters(updated)
    const params = new URLSearchParams()
    if (updated.category)          params.set('category',   updated.category)
    if (updated.difficulty)        params.set('difficulty', updated.difficulty)
    if (updated.players)           params.set('players',    updated.players)
    if (updated.search)            params.set('search',     updated.search)
    if (updated.sort !== 'newest') params.set('sort',       updated.sort)
    if (updated.minPrice > 0)      params.set('minPrice',   String(updated.minPrice))
    if (updated.maxPrice < 500)    params.set('maxPrice',   String(updated.maxPrice))
    router.push(`/catalogo?${params.toString()}`, { scroll: false })
  }, [filters, router])

  const clearFilter = (key: keyof CatalogFilters) => updateFilters({ [key]: DEFAULT_FILTERS[key] })
  const clearAll    = () => { setFilters(DEFAULT_FILTERS); router.push('/catalogo', { scroll: false }) }

  const activeFilterCount = [
    filters.category, filters.difficulty, filters.players, filters.search,
    filters.minPrice > 0 || filters.maxPrice < 500 ? 'price' : '',
  ].filter(Boolean).length

  return (
    <div className="min-h-screen bg-[#fff8f6]">
      <CatalogHeader
        total={initialProducts.length}
        search={filters.search}
        onSearch={val => updateFilters({ search: val })}
        filterCount={activeFilterCount}
        onOpenFilters={() => setSidebarOpen(true)}
      />
      <div className="max-w-7xl mx-auto px-5 md:px-10 py-8 flex md:gap-10">
        <FilterSidebar
          filters={filters}
          onChange={updateFilters}
          onClear={clearAll}
          isOpen={sidebarOpen}
          onClose={() => setSidebarOpen(false)}
        />
        <section className="flex-1 min-w-0" aria-label={tCatalogue('product_list')}>
          {categoryPages.length > 0 && (
            <nav aria-label={tCategoryPages('browse')} className="flex flex-wrap items-center gap-2 mb-6">
              <span className="font-mono text-[9px] uppercase tracking-wide text-[#717a6f] mr-1">{tCategoryPages('browse')}</span>
              {categoryPages.map((category) => (
                <Link
                  key={category.slug}
                  href={`/categoria/${category.slug}`}
                  className="font-mono text-[9px] uppercase tracking-wide px-3 py-1.5 border border-[#c0c9bc]/60 text-[#2a170f] hover:border-[#004317] hover:text-[#004317] focus-visible:ring-2 focus-visible:ring-[#c9a84c]"
                  style={{ borderRadius: '2px' }}
                >
                  {localizedCategoryName(category, locale)}
                </Link>
              ))}
            </nav>
          )}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
            <ActiveFilters filters={filters} onRemove={clearFilter} onClearAll={clearAll} />
            <SortSelect value={filters.sort} onChange={val => updateFilters({ sort: val })} />
          </div>
  <ProductGrid
  products={initialProducts}
  loading={false}
  userId={userId}              // ← nuevo
  favoriteIds={favoriteIds}    // ← nuevo
/>
          {initialProducts.length > 0 && (
            <div className="mt-14 flex justify-center">
              <button
                className="flex items-center gap-3 border border-[#c0c9bc]/60 text-[#2a170f] font-headline italic px-10 py-4 hover:border-[#004317] hover:text-[#004317] hover:bg-[#fff1ec] transition-all focus-visible:ring-2 focus-visible:ring-[#c9a84c]"
                style={{ borderRadius: '2px' }}
              >
                Cargar más productos
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  <path d="M6 9l6 6 6-6"/>
                </svg>
              </button>
            </div>
          )}
        </section>
      </div>
      <div className="h-20 md:h-0" aria-hidden="true" />
    </div>
  )
}
