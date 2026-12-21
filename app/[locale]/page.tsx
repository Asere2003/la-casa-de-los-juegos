import { getCategories, getFeaturedProducts, getProductsNewCuriosities } from '@/lib/supabase/queries'

import AudienceGrid from '@/components/home/AudienceGrid'
import BestsellersSection from '@/components/home/BestsellersSection'
import CategoryScroller from '@/components/home/CategoryScroller'
import EditorialBanner from '@/components/home/EditorialBanner'
import HeroSection from '@/components/home/HeroSection'
import NewArrivalsSection from '@/components/home/NewArrivalsSection'
import { createClient } from '@/lib/supabase/server'
import { getLocale, getTranslations } from 'next-intl/server'
import type { Metadata } from 'next'
import { localizedProduct } from '@/lib/i18n/product'

export async function generateMetadata(
  { params }: { params: Promise<{ locale: string }> }
): Promise<Metadata> {
  const { locale } = await params
  const t = await getTranslations({ locale, namespace: 'home' })
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? 'https://lacasadelosjuegos.com'
  const description = t('hero_subtitle')
  return {
    title: 'La Casa de los Juegos — Granada',
    description,
    alternates: {
      canonical: `${siteUrl}/${locale}`,
      languages: {
        es: `${siteUrl}/es`,
        en: `${siteUrl}/en`,
        ca: `${siteUrl}/cat`,
      },
    },
    openGraph: {
      title: 'La Casa de los Juegos — Granada',
      description,
      url: `${siteUrl}/${locale}`,
      locale: locale === 'cat' ? 'ca_ES' : locale === 'en' ? 'en_GB' : 'es_ES',
      images: [{ url: `${siteUrl}/og-image.jpg`, width: 1200, height: 630, alt: 'La Casa de los Juegos' }],
    },
    twitter: {
      card: 'summary_large_image' as const,
      title: 'La Casa de los Juegos — Granada',
      description,
      images: [`${siteUrl}/og-image.jpg`],
    },
  }
}

export default async function HomePage() {
  const locale = await getLocale()
  const tHome = await getTranslations('home')
  const tCommon = await getTranslations('common')
  const tCatalogue = await getTranslations('catalogue')
  const tProduct = await getTranslations('product')
  const badgeLabels: Record<string, string> = {
    nuevo: tCommon('new'),
    agotandose: tProduct('low_stock'),
    'ultimas-unidades': tCatalogue('last_units'),
    oferta: tCommon('sale'),
  }

  const [newArrivalsRaw, bestsellersRaw, categories] = await Promise.all([
    getProductsNewCuriosities({ sort: 'newest', limit: 4 }),
    getFeaturedProducts(3),
    getCategories(),
  ])

  // Usuario y favoritos
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  let favoriteIds: string[] = []
  if (user) {
    const { data } = await supabase
      .from('favorites')
      .select('product_id')
      .eq('user_id', user.id)
    favoriteIds = (data ?? []).map(f => f.product_id)
  }

  const newArrivals = newArrivalsRaw.map(p => {
    const display = localizedProduct(p, locale)
    return {
      id: p.id,
      name: display.name,
      slug: p.slug,
      price: p.price,
      category: display.categoryName ?? '',
      badgeBg: getCategoryColor(p.category?.slug ?? ''),
      tag: p.badge ? badgeLabels[p.badge] ?? null : null,
      description: display.description ?? '',
      image: p.images?.[0] ?? '',
      avg_rating: p.avg_rating ?? 0,
      review_count: p.review_count ?? 0,
    }
  })

  const bestsellers = bestsellersRaw.map(p => {
    const display = localizedProduct(p, locale)
    return {
      id: p.id,
      name: display.name,
      slug: p.slug,
      price: p.price,
      description: display.description ?? '',
      tag: p.badge ? badgeLabels[p.badge] ?? null : null,
      tagBg: p.badge === 'ultimas-unidades' ? '#ba1a1a' : undefined,
      featured: p.featured,
      image: p.images?.[0] ?? '',
      avg_rating: p.avg_rating ?? 0,
      review_count: p.review_count ?? 0,
    }
  })

  const audienceGroups = [
    { label: tHome('age_kids'),   sub: tHome('age_kids_sub'),   borderColor: '#755b00', emoji: '👶' },
    { label: tHome('age_family'), sub: tHome('age_family_sub'), borderColor: '#1a5c2a', emoji: '👨‍👩‍👧' },
    { label: tHome('age_adults'), sub: tHome('age_adults_sub'), borderColor: '#805533', emoji: '🧠' },
    { label: tHome('age_expert'), sub: tHome('age_expert_sub'), borderColor: '#2c1810', emoji: '🏆' },
  ]

  return (
    <>
      <HeroSection image="inicio/fondo_new" />
      <CategoryScroller items={categories} />
      <NewArrivalsSection
        items={newArrivals}
        userId={user?.id ?? null}
        favoriteIds={favoriteIds}
      />
      <EditorialBanner image="inicio/hero-tienda" />
      <BestsellersSection
        items={bestsellers}
        userId={user?.id ?? null}
        favoriteIds={favoriteIds}
      />
      <AudienceGrid items={audienceGroups} />
    </>
  )
}

function getCategoryColor(slug: string): string {
  const colors: Record<string, string> = {
    'ajedrez':     '#1c1c1c',
    'puzzles':     '#1a3a5c',
    'juegos-mesa': '#1a5c2a',
    'rol':         '#3d1a5c',
    'clasicos':    '#5c3d1a',
    'del-mundo':   '#1a4a5c',
    'cartas':      '#5c1a1a',
    'habilidad':   '#4a5c1a',
  }
  return colors[slug] ?? '#2a170f'
}
