import type { SupabaseClient } from '@supabase/supabase-js'
import type { Product } from '@/types'

export interface ProductQueryFilters {
  category?: string
  categoryId?: string
  difficulty?: string
  minPrice?: number
  maxPrice?: number
  players?: number
  search?: string
  sort?: string
  featured?: boolean
  limit?: number
  inStock?: boolean
}

export async function getProductsWithClient(
  supabase: SupabaseClient,
  filters?: ProductQueryFilters
): Promise<Product[]> {
  let query = supabase
    .from('products_with_stats')
    .select('*, category:categories(*)')
    .eq('active', true)

  if (filters?.categoryId) {
    query = query.eq('category_id', filters.categoryId)
  } else if (filters?.category) {
    const { data: category } = await supabase
      .from('categories')
      .select('id')
      .eq('slug', filters.category)
      .single()
    if (category) query = query.eq('category_id', category.id)
  }
  if (filters?.difficulty) query = query.eq('difficulty', filters.difficulty)
  if (filters?.minPrice) query = query.gte('price', filters.minPrice)
  if (filters?.maxPrice) query = query.lte('price', filters.maxPrice)
  if (filters?.featured) query = query.eq('featured', true)
  if (filters?.search) query = query.ilike('name', `%${filters.search}%`)
  if (filters?.players) {
    query = query
      .lte('min_players', filters.players)
      .gte('max_players', filters.players)
  }
  if (filters?.inStock) query = query.gt('stock', 0)
  if (filters?.limit) query = query.limit(filters.limit)

  switch (filters?.sort) {
    case 'price_asc': query = query.order('price', { ascending: true }); break
    case 'price_desc': query = query.order('price', { ascending: false }); break
    case 'popular': query = query.order('featured', { ascending: false }); break
    default: query = query.order('created_at', { ascending: false })
  }

  const { data, error } = await query
  if (error) { console.error('getProducts:', error); return [] }
  return data ?? []
}
