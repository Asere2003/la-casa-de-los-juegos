import type { Metadata } from 'next'
import { cache } from 'react'
import { getTranslations } from 'next-intl/server'
import { notFound } from 'next/navigation'

import ProductGrid from '@/components/catalogo/ProductGrid'
import { Link } from '@/i18n/navigation'
import { categoryLandingPages, genericCategoryCopy } from '@/lib/categoryPages'
import { getProductsWithClient } from '@/lib/supabase/productQuery'
import { createClient } from '@/lib/supabase/server'
import { localizedCategoryName } from '@/lib/i18n/product'

type Props = {
  params: Promise<{ locale: string; slug: string }>
}

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? 'https://lacasadelosjuegos.com'

const getCategoryData = cache(async (slug: string) => {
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

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, slug } = await params
  const data = await getCategoryData(slug)
  if (!data) notFound()

  const page = categoryLandingPages.find((category) => category.slug === slug)
  const t = await getTranslations({ locale, namespace: 'category_pages' })
  const copy = genericCategoryCopy(localizedCategoryName(data.category, locale), locale)
  const title = page ? t(`${page.key}_title`) : copy.title
  const description = page ? t(`${page.key}_description`) : copy.description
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
    openGraph: {
      title,
      description,
      url: canonical,
      siteName: 'La Casa de los Juegos',
      locale: locale === 'cat' ? 'ca_ES' : locale === 'en' ? 'en_GB' : 'es_ES',
      images: [{ url: `${siteUrl}/og-image.jpg`, width: 1200, height: 630, alt: title }],
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: [`${siteUrl}/og-image.jpg`],
    },
  }
}

export default async function CategoryPage({ params }: Props) {
  const { locale, slug } = await params
  const data = await getCategoryData(slug)
  if (!data) notFound()

  const page = categoryLandingPages.find((category) => category.slug === slug)
  const t = await getTranslations({ locale, namespace: 'category_pages' })
  const tNav = await getTranslations({ locale, namespace: 'nav' })
  const name = localizedCategoryName(data.category, locale)
  const copy = genericCategoryCopy(name, locale)
  const title = page ? t(`${page.key}_title`) : copy.title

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
          <p className="font-body italic text-[#40493f] max-w-3xl mt-5">{page ? t(`${page.key}_intro`) : copy.intro}</p>
          <p className="font-mono text-[10px] uppercase tracking-wide text-[#717a6f] mt-4">{t('found', { count: data.products.length })}</p>
        </div>
      </div>
      <section className="max-w-7xl mx-auto px-5 md:px-10 py-8" aria-label={t('product_list', { category: name })}>
        <ProductGrid products={data.products} loading={false} userId={user?.id ?? null} favoriteIds={favoriteIds} />
      </section>
    </div>
  )
}
