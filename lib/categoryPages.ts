export const categoryLandingPages = [
  { slug: 'juegos-mesa', key: 'boardgames' },
  { slug: 'ajedrez', key: 'chess' },
  { slug: 'puzzles', key: 'puzzles' },
] as const

export type CategoryLandingSlug = (typeof categoryLandingPages)[number]['slug']

export function isCategoryLandingSlug(slug: string): slug is CategoryLandingSlug {
  return categoryLandingPages.some((category) => category.slug === slug)
}
