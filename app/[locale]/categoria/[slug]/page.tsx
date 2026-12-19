import type { Metadata } from 'next'
import { cache } from 'react'
import { getTranslations } from 'next-intl/server'
import { notFound } from 'next/navigation'

import ProductGrid from '@/components/catalogo/ProductGrid'
import { Link } from '@/i18n/navigation'
import { categoryLandingPages, isCategoryLandingSlug } from '@/lib/categoryPages'
import { getProductsWithClient } from '@/lib/supabase/productQuery'
import { createClient } from '@/lib/supabase/server'

type Props = {
  params: Promise<{ locale: string; slug: string }>
}

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? 'https://lacasadelosjuegos.com'

const getCategoryData = cache(async (slug: string) => {
  if (!isCategoryLandingSlug(slug)) return null

  const supabase = await createClient()
  const { data: category, error } = await supabase
    .from('categories')
    .select('id, slug, name, name_en, name_cat')
    .eq('slug', slug)
    .maybeSingle()

  if (error || !category) return null

  const products = await getProductsWithClient(supabase, { categoryId: category.id })
  if (products.length === 0) return null

  return { category, products }
})

function categoryName(category: NonNullable<Awaited<ReturnType<typeof getCategoryData>>>['category'], locale: string) {
  if (locale === 'en') return category.name_en || category.name
  if (locale === 'cat') return category.name_cat || category.name
  return category.name
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, slug } = await params
  const data = await getCategoryData(slug)
  if (!data || !isCategoryLandingSlug(slug)) notFound()

  const page = categoryLandingPages.find((category) => category.slug === slug)!
  const t = await getTranslations({ locale, namespace: 'category_pages' })
  const title = t(`${page.key}_title`)
  const description = t(`${page.key}_description`)
  const canonical = `${siteUrl}/${locale}/categoria/${slug}`

  return {
    title,
    description,
    alternates: {
      canonical,
      languages: {
        es: `${siteUrl}/es/categoria/${slug}`,
        en: `${siteUrl}/en/categoria/${slug}`,
        ca: `${siteUrl}/cat/categoria/${slug}`,
      },
    },
    openGraph: { title, description, url: canonical },
  }
}

export default async function CategoryPage({ params }: Props) {
  const { locale, slug } = await params
  const data = await getCategoryData(slug)
  if (!data || !isCategoryLandingSlug(slug)) notFound()

  const page = categoryLandingPages.find((category) => category.slug === slug)!
  const t = await getTranslations({ locale, namespace: 'category_pages' })
  const tNav = await getTranslations({ locale, namespace: 'nav' })
  const name = categoryName(data.category, locale)
  const title = t(`${page.key}_title`)
  const products = data.products.map((product) => ({
    ...product,
    name: locale === 'en' ? product.name_en || product.name
      : locale === 'cat' ? product.name_cat || product.name : product.name,
    description: locale === 'en' ? product.description_en || product.description
      : locale === 'cat' ? product.description_cat || product.description : product.description,
    category: product.category ? {
      ...product.category,
      name: locale === 'en' ? product.category.name_en || product.category.name
        : locale === 'cat' ? product.category.name_cat || product.category.name : product.category.name,
    } : undefined,
  }))

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  let favoriteIds: string[] = []
  if (user) {
    const { data: favorites } = await supabase
      .from('favorites')
      .select('product_id')
      .eq('user_id', user.id)
    favoriteIds = (favorites ?? []).map((favorite) => favorite.product_id)
  }

  const breadcrumb = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: tNav('home'), item: `${siteUrl}/${locale}` },
      { '@type': 'ListItem', position: 2, name: tNav('catalogue'), item: `${siteUrl}/${locale}/catalogo` },
      { '@type': 'ListItem', position: 3, name, item: `${siteUrl}/${locale}/categoria/${slug}` },
    ],
  }

  return (
    <div className="min-h-screen bg-[#fff8f6]">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumb).replace(/</g, '\\u003c') }}
      />
      <div className="border-b border-[#c0c9bc]/20">
        <div className="max-w-7xl mx-auto px-5 md:px-10 py-8">
          <nav aria-label={t('breadcrumb')} className="flex items-center gap-1.5 text-xs font-body italic text-[#717a6f] mb-5">
            <Link href="/" className="hover:text-[#004317] focus-visible:ring-2 focus-visible:ring-[#c9a84c] rounded">{tNav('home')}</Link>
            <span aria-hidden="true">›</span>
            <Link href="/catalogo" className="hover:text-[#004317] focus-visible:ring-2 focus-visible:ring-[#c9a84c] rounded">{tNav('catalogue')}</Link>
            <span aria-hidden="true">›</span>
            <span aria-current="page" className="text-[#2a170f] font-semibold">{name}</span>
          </nav>
          <p className="font-mono text-[9px] section-label uppercase tracking-[0.22em] text-[#805533] mb-2">{t('label')}</p>
          <h1 className="text-2xl text-primary font-bold font-headline md:text-4xl">{title}</h1>
          <p className="font-body italic text-[#40493f] max-w-3xl mt-5">{t(`${page.key}_intro`)}</p>
          <p className="font-mono text-[10px] uppercase tracking-wide text-[#717a6f] mt-4">{t('found', { count: products.length })}</p>
        </div>
      </div>
      <section className="max-w-7xl mx-auto px-5 md:px-10 py-8" aria-label={t('product_list', { category: name })}>
        <ProductGrid products={products} loading={false} userId={user?.id ?? null} favoriteIds={favoriteIds} />
      </section>
    </div>
  )
}
