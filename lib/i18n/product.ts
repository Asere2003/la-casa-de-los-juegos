import type { Category, Product } from '@/types'

type CategoryNames = Pick<Category, 'name' | 'name_en' | 'name_cat'>

export function localizedCategoryName(category: CategoryNames, locale: string): string {
  if (locale === 'en') return category.name_en?.trim() || category.name
  if (locale === 'cat') return category.name_cat?.trim() || category.name
  return category.name
}

export function localizedProduct(product: Product, locale: string) {
  const name = locale === 'en' ? product.name_en?.trim() || product.name
    : locale === 'cat' ? product.name_cat?.trim() || product.name : product.name
  const description = locale === 'en' ? product.description_en?.trim() || product.description
    : locale === 'cat' ? product.description_cat?.trim() || product.description : product.description

  return {
    name,
    description,
    categoryName: product.category ? localizedCategoryName(product.category, locale) : null,
  }
}
