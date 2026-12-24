import { describe, expect, it } from 'vitest'
import { validateProduct } from './validateProduct'

function form(overrides: Record<string, string> = {}) {
  const data = new FormData()
  for (const [key, value] of Object.entries({ name: 'Juego', slug: 'juego', sku: 'J-1', price: '12.50', compare_price: '20', stock: '3', category_id: 'category-1', images: '["https://example.com/image.jpg"]', ...overrides })) data.set(key, value)
  return data
}

describe('product server validation', () => {

  const legacy = {
    name: 'Catan Ingles', slug: 'catan-ingles', sku: 'CAT-1', price: 50,
    compare_price: 39.99, stock: 3, min_players: 4, max_players: 2,
    category_id: 'category-1', images: ['https://example.com/image.jpg'],
  }
  it('allows unchanged historical prices while editing other fields', () => {
    const data = form({ name: 'Catan Ingles revisado', slug: legacy.slug, sku: legacy.sku, price: '50', compare_price: '39.99', min_players: '4', max_players: '2' })
    expect(validateProduct(data, legacy).errors).toEqual({})
  })
  it('requires correcting or clearing the old price when either price changes', () => {
    const base = { name: legacy.name, slug: legacy.slug, sku: legacy.sku, price: '50', compare_price: '39.99', min_players: '4', max_players: '2' }
    expect(validateProduct(form({ ...base, price: '51' }), legacy).errors.compare_price).toBeTruthy()
    expect(validateProduct(form({ ...base, compare_price: '45' }), legacy).errors.compare_price).toBeTruthy()
    expect(validateProduct(form({ ...base, compare_price: '' }), legacy).errors).toEqual({})
    expect(validateProduct(form({ ...base, compare_price: '60' }), legacy).errors).toEqual({})
  })
  it('still rejects inconsistent prices on creation', () => {
    expect(validateProduct(form({ price: '50', compare_price: '39.99' })).errors.compare_price).toBeTruthy()
  })
  it('does not block unchanged legacy fields but validates changes to them', () => {
    const base = { name: legacy.name, slug: legacy.slug, sku: legacy.sku, price: '50', compare_price: '39.99', min_players: '4', max_players: '2' }
    expect(validateProduct(form({ ...base, name: 'Otro nombre' }), legacy).errors).toEqual({})
    expect(validateProduct(form({ ...base, min_players: '5' }), legacy).errors.max_players).toBeTruthy()
    expect(validateProduct(form({ ...base, max_players: '5' }), legacy).errors).toEqual({})
  })
  it('accepts a coherent product', () => expect(validateProduct(form()).errors).toEqual({}))
  it.each([
    [{ price: '-1' }, 'price'], [{ price: 'oops' }, 'price'],
    [{ compare_price: '10' }, 'compare_price'], [{ stock: '1.5' }, 'stock'],
    [{ min_players: '4', max_players: '2' }, 'max_players'],
    [{ slug: 'Mal Slug' }, 'slug'], [{ sku: 'bad sku' }, 'sku'],
    [{ category_id: '' }, 'category_id'], [{ images: '["javascript:alert(1)"]' }, 'images'],
    [{ name: '' }, 'name'],
  ] as const)('rejects invalid %s', (change, field) => {
    expect(validateProduct(form(change)).errors[field]).toBeTruthy()
  })
})
