import CatalogoContent from './CatalogoContent'
import type { Metadata } from 'next'
import { Suspense } from 'react'
import { getTranslations } from 'next-intl/server'
import { createClient } from '@/lib/supabase/server'
import { getProductsWithClient } from '@/lib/supabase/productQuery'
import { categoryLandingPages } from '@/lib/categoryPages'

interface Props {
  params: Promise<{ locale: string }>
  searchParams: Promise<{
    category?: string
    difficulty?: string
    players?: string
    search?: string
    sort?: string
    minPrice?: string
    maxPrice?: string
  }>
}

export async function generateMetadata(
  { params }: { params: Promise<{ locale: string }> }
): Promise<Metadata> {
  const { locale } = await params
  const t = await getTranslations({ locale, namespace: 'seo' })
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? 'https://lacasadelosjuegos.com'
  const canonical = `${siteUrl}/${locale}/catalogo`
  const title = t('catalogue_title')
  const description = t('catalogue_description')

  return {
    title,
    description,
    alternates: {
      canonical,
      languages: {
        es: `${siteUrl}/es/catalogo`,
        en: `${siteUrl}/en/catalogo`,
        ca: `${siteUrl}/cat/catalogo`,
      },
    },
    openGraph: {
      title,
      description,
      url: canonical,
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

export default async function CatalogoPage({ params: routeParams, searchParams }: Props) {
  const { locale } = await routeParams
  const params = await searchParams
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? 'https://lacasadelosjuegos.com'
  const t = await getTranslations({ locale, namespace: 'common' })
  const tNav = await getTranslations({ locale, namespace: 'nav' })

  const supabase = await createClient()
  const initialProducts = await getProductsWithClient(supabase, {
    category: params.category || undefined,
    difficulty: params.difficulty || undefined,
    minPrice: Number(params.minPrice) || undefined,
    maxPrice: (Number(params.maxPrice) || 500) < 500 ? Number(params.maxPrice) : undefined,
    players: params.players ? Number.parseInt(params.players) : undefined,
    search: params.search || undefined,
    sort: params.sort || 'newest',
  })
  const { data: landingCategories } = await supabase
    .from('categories_with_count')
    .select('slug, product_count')
    .in('slug', categoryLandingPages.map((category) => category.slug))
  const categoryPageSlugs = (landingCategories ?? [])
    .filter((category) => category.product_count > 0)
    .map((category) => category.slug)
  const { data: { user } } = await supabase.auth.getUser()

  let favoriteIds: string[] = []
  if (user) {
    const { data } = await supabase
      .from('favorites')
      .select('product_id')
      .eq('user_id', user.id)
    favoriteIds = (data ?? []).map(f => f.product_id)
  }

  const breadcrumbJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      {
        '@type': 'ListItem',
        position: 1,
        name: tNav('home'),
        item: `${siteUrl}/${locale}`,
      },
      {
        '@type': 'ListItem',
        position: 2,
        name: tNav('catalogue'),
        item: `${siteUrl}/${locale}/catalogo`,
      },
    ],
  }

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />
      <Suspense fallback={
        <div className="min-h-screen bg-[#fff8f6] flex items-center justify-center">
          <p className="font-headline italic text-[#717a6f] text-xl">{t('loading')}</p>
        </div>
      }>
        <CatalogoContent
          key={JSON.stringify(params)}
          initialSearchParams={params}
          initialProducts={initialProducts}
          categoryPageSlugs={categoryPageSlugs}
          userId={user?.id ?? null}
          favoriteIds={favoriteIds}
        />
      </Suspense>
    </>
  )
}
