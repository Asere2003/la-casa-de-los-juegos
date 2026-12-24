export const categoryLandingPages = [
  { slug: 'juegos-mesa', key: 'boardgames' },
  { slug: 'ajedrez', key: 'chess' },
  { slug: 'puzzles', key: 'puzzles' },
] as const

export type CategoryLandingSlug = (typeof categoryLandingPages)[number]['slug']

export function isCategoryLandingSlug(slug: string): slug is CategoryLandingSlug {
  return categoryLandingPages.some((category) => category.slug === slug)
}

// Generic copy only for categories without an editorial landing page.
export function genericCategoryCopy(name: string, locale: string) {
  if (locale === 'en') return {
    title: name,
    description: `Explore ${name} at La Casa de los Juegos. Browse the products in this category.`,
    intro: `Explore the products in our ${name} category.`,
  }
  if (locale === 'cat') return {
    title: name,
    description: `Descobreix ${name} a La Casa de los Juegos. Consulta els productes d'aquesta categoria.`,
    intro: `Descobreix els productes de la categoria ${name}.`,
  }
  return {
    title: name,
    description: `Descubre ${name} en La Casa de los Juegos. Consulta los productos de esta categoría.`,
    intro: `Descubre los productos de la categoría ${name}.`,
  }
}
