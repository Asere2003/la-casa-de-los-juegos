import type { Product } from '@/types'

export type ProductField = 'name' | 'slug' | 'sku' | 'price' | 'compare_price' | 'stock' | 'min_players' | 'max_players' | 'min_age' | 'duration_min' | 'category_id' | 'images'
export type ProductErrors = Partial<Record<ProductField, string>>

export type ExistingProductValues = Pick<Product, 'name' | 'slug' | 'price' | 'stock' | 'images'> & Partial<Pick<Product, 'sku' | 'compare_price' | 'min_players' | 'max_players' | 'min_age' | 'duration_min' | 'category_id'>>

export function validateProduct(formData: FormData, existing?: ExistingProductValues) {
  const errors: ProductErrors = {}
  const value = (key: string) => String(formData.get(key) ?? '').trim()
  const name = value('name')
  const slug = value('slug')
  const sku = value('sku')
  const categoryId = value('category_id')
  const price = Number(value('price'))
  const comparePrice = value('compare_price') ? Number(value('compare_price')) : null
  const stock = Number(value('stock'))
  const minPlayers = value('min_players') ? Number(value('min_players')) : null
  const maxPlayers = value('max_players') ? Number(value('max_players')) : null
  const minAge = value('min_age') ? Number(value('min_age')) : null
  const durationMin = value('duration_min') ? Number(value('duration_min')) : null

  if (!name) errors.name = 'Indica el nombre del producto.'
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) errors.slug = 'Usa letras minúsculas, números y guiones, sin espacios.'
  if (sku && !/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(sku)) errors.sku = 'Usa letras, números, puntos, guiones o guiones bajos.'
  if (!value('price') || !Number.isFinite(price) || price < 0 || !/^\d+(?:\.\d{1,2})?$/.test(value('price'))) errors.price = 'Indica un precio válido, no negativo y con hasta dos decimales.'
  if (comparePrice !== null && (!Number.isFinite(comparePrice) || comparePrice <= price || !/^\d+(?:\.\d{1,2})?$/.test(value('compare_price')))) errors.compare_price = 'El precio anterior debe superar al actual y tener hasta dos decimales.'
  if (!value('stock') || !Number.isSafeInteger(stock) || stock < 0) errors.stock = 'Indica un stock entero no negativo.'
  if (minPlayers !== null && (!Number.isSafeInteger(minPlayers) || minPlayers < 1)) errors.min_players = 'Indica un mínimo de jugadores válido.'
  if (maxPlayers !== null && (!Number.isSafeInteger(maxPlayers) || maxPlayers < 1 || (minPlayers !== null && maxPlayers < minPlayers))) errors.max_players = 'El máximo debe ser igual o mayor que el mínimo.'
  if (minAge !== null && (!Number.isSafeInteger(minAge) || minAge < 0)) errors.min_age = 'Indica una edad mínima entera no negativa.'
  if (durationMin !== null && (!Number.isSafeInteger(durationMin) || durationMin < 0)) errors.duration_min = 'Indica una duración entera no negativa.'
  if (!categoryId) errors.category_id = 'Selecciona una categoría.'
  let images: string[] = []
  try {
    const parsed: unknown = JSON.parse(value('images') || '[]')
    if (!Array.isArray(parsed)) throw new Error('images')
    images = parsed
    if (!parsed.every((url) => typeof url === 'string' && (() => { try { const u = new URL(url); return u.protocol === 'https:' || u.protocol === 'http:' } catch { return false } })())) throw new Error('images')
  } catch { errors.images = 'Las imágenes deben tener URLs HTTP o HTTPS válidas.' }
  if (existing) {
    const sameNumber = (current: number | null, old: number | null | undefined) => current === (old == null ? null : Number(old))
    const changed: Record<ProductField, boolean> = {
      name: name !== String(existing.name ?? '').trim(),
      slug: slug !== String(existing.slug ?? '').trim(),
      sku: sku !== String(existing.sku ?? '').trim(),
      price: price !== Number(existing.price),
      compare_price: !sameNumber(comparePrice, existing.compare_price),
      stock: stock !== Number(existing.stock),
      min_players: !sameNumber(minPlayers, existing.min_players),
      max_players: !sameNumber(maxPlayers, existing.max_players),
      min_age: !sameNumber(minAge, existing.min_age),
      duration_min: !sameNumber(durationMin, existing.duration_min),
      category_id: categoryId !== String(existing.category_id ?? ''),
      images: JSON.stringify(images) !== JSON.stringify(existing.images ?? []),
    }
    for (const field of Object.keys(errors) as ProductField[]) {
      const affected = field === 'compare_price' ? changed.price || changed.compare_price
        : field === 'max_players' ? changed.min_players || changed.max_players
        : changed[field]
      if (!affected) delete errors[field]
    }
  }
  return { errors, values: { name, slug, sku: sku || null, categoryId, price, comparePrice, stock, minPlayers, maxPlayers, minAge, durationMin, images } }
}
