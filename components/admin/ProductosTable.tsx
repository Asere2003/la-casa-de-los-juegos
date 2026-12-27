'use client'

import { borrarProducto, toggleActivo, toggleDestacado } from '@/actions/admin'
import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { productListUrl, readProductListState } from '@/lib/admin/productListUrl'

import Image from 'next/image'
import Link from 'next/link'
import type { Product } from '@/types'

interface Props {
    products: Product[]
    locale: string
}

export default function ProductosTable({ products, locale }: Props) {
    const tableRef = useRef<HTMLDivElement>(null)
    const [loading, setLoading] = useState<string | null>(null)
    const busy = useRef(new Set<string>())
    const [message, setMessage] = useState<string | null>(null)
    useEffect(() => {
        const saved = sessionStorage.getItem('product-save-success')
        if (saved) { setMessage(saved); sessionStorage.removeItem('product-save-success') }
    }, [])
    const [lista, setLista] = useState(products)
    const searchParams = useSearchParams()
    const { search, category: filterCategory, page: requestedPage } = readProductListState(new URLSearchParams(searchParams.toString()))
    function updateUrl(changes: Parameters<typeof productListUrl>[1], mode: 'push' | 'replace' = 'replace') {
        const next = productListUrl(window.location.href, changes)
        window.history[mode === 'push' ? 'pushState' : 'replaceState'](null, '', next)
    }
    const PER_PAGE = 8
    const [pendingScroll, setPendingScroll] = useState(false)


    const categoryOptions = Array.from(new Map(
        products.filter(p => p.category?.slug).map(p => [p.category!.slug, p.category!.name])
    ), ([slug, name]) => ({ slug, name }))

    const filtered = lista.filter(p => {
        const matchSearch = p.name.toLowerCase().includes(search.toLowerCase()) ||
            p.slug.toLowerCase().includes(search.toLowerCase())
        const matchCategory = filterCategory ? p.category?.slug === filterCategory : true
        return matchSearch && matchCategory
    })

    const totalPages = Math.ceil(filtered.length / PER_PAGE)
    const page = Math.min(requestedPage, Math.max(1, totalPages))
    useEffect(() => {
        if (page !== requestedPage) window.history.replaceState(null, '', productListUrl(window.location.href, { page }))
    }, [page, requestedPage])
    const paginated = filtered.slice((page - 1) * PER_PAGE, page * PER_PAGE)

    async function changeProductFlag(id: string, field: 'active' | 'featured', current: boolean) {
        if (busy.current.has(id)) return
        busy.current.add(id)
        setLoading(id + '-' + field)
        setMessage(null)
        try {
            const result = field === 'active' ? await toggleActivo(id, !current) : await toggleDestacado(id, !current)
            if (result.error) { setMessage(result.error); return }
            const saved = field === 'active' ? ('active' in result ? result.active : current) : ('featured' in result ? result.featured : current)
            setLista(prev => prev.map(p => p.id === id ? { ...p, [field]: saved } : p))
        } catch {
            setMessage('No se pudo guardar el cambio. Inténtalo de nuevo.')
        } finally {
            busy.current.delete(id)
            setLoading(null)
        }
    }

    async function handleBorrar(id: string, name: string) {
        if (busy.current.has(id) || !confirm(`¿Borrar "${name}"? Esta acción no se puede deshacer.`)) return
        busy.current.add(id)
        setLoading(id + '-borrar')
        setMessage(null)
        try {
            const result = await borrarProducto(id)
            if (result.error) setMessage(result.error)
            else setLista(prev => prev.filter(p => p.id !== id))
        } catch { setMessage('No se pudo borrar el producto. Inténtalo de nuevo.') }
        finally { busy.current.delete(id); setLoading(null) }
    }

    function changePage(newPage: number) {
        if (newPage === page) return
        updateUrl({ page: newPage }, 'push')
        setPendingScroll(true)
    }

useEffect(() => {
  if (pendingScroll) {
    if (window.innerWidth < 768) {
      const top = (tableRef.current?.getBoundingClientRect().top ?? 0) + window.scrollY - 170
      window.scrollTo({ top, behavior: 'smooth' })
    }
    setPendingScroll(false)
  }
}, [pendingScroll])

    return (
        <div ref={tableRef}>
            {loading && <span role="status" className="sr-only">Guardando cambio del producto</span>}
            {message && <p role="status" className="mb-4 text-sm text-[#2c1810] border border-[#c0c9bc] bg-white p-3">{message}</p>}
            {/* ── FILTROS ── */}
            <div className="flex flex-col sm:flex-row gap-3 mb-6">
                <input
                    type="text"
                    placeholder="Buscar por nombre o slug..."
                    value={search}
                    onChange={e => updateUrl({ search: e.target.value, page: 1 })}
                    className="input-base flex-1"
                />
                <select
                    value={filterCategory}
                    onChange={e => updateUrl({ category: e.target.value, page: 1 })}
                    className="input-base sm:w-48"
                >
                    <option value="">Todas las categorías</option>
                    {categoryOptions.map(cat => (
                        <option key={cat.slug} value={cat.slug}>{cat.name}</option>
                    ))}
                </select>
                {(search || filterCategory) && (
                    <button
                        onClick={() => updateUrl({ search: '', category: '', page: 1 })}
                        className="btn-outline px-4 text-sm"
                    >
                        Limpiar
                    </button>
                )}
            </div>

            {filtered.length === 0 && (
                <div className="text-center py-20 text-[#2c1810]/40">
                    {lista.length === 0 ? <>
                        No hay productos todavía.{' '}
                        <Link href={`/${locale}/admin/productos/nuevo`} className="text-[#004317] underline">Crea el primero</Link>
                    </> : 'No hay productos que coincidan con los filtros.'}
                </div>
            )}
            {filtered.length > 0 && <>
            {/* ── VISTA MÓVIL (tarjetas) ── */}
            <div className="md:hidden space-y-3">
                {paginated.map(product => (
                    <div key={product.id} className="bg-white border border-[#2c1810]/10 rounded p-4">
                        <div className="flex items-center gap-3 mb-3">
                            <div className="w-12 h-12 bg-[#004317]/10 rounded flex-shrink-0 overflow-hidden">
                                {product.images?.[0] ? (
                                    <Image
                                        src={product.images[0]}
                                        alt={product.name}
                                        width={48}
                                        height={48}
                                        className="object-cover w-full h-full"
                                    />
                                ) : (
                                    <div className="w-full h-full flex items-center justify-center text-[#004317]/30 text-xl">🎲</div>
                                )}
                            </div>
                            <div className="flex-1 min-w-0">
                                <p className="font-medium text-[#2c1810] truncate">{product.name}</p>
                                <p className="text-xs text-[#2c1810]/40">{product.category?.name ?? '—'}</p>
                            </div>
                            <div className="flex items-center gap-2 flex-shrink-0">
                                <button
                                    onClick={() => changeProductFlag(product.id, 'featured', product.featured)}
                                    disabled={loading !== null || busy.current.has(product.id) || loading === product.id + '-destacado'}
                                    className={`text-lg ${product.featured ? 'opacity-100' : 'opacity-20'}`}
                                >⭐</button>
                                <button
                                    onClick={() => changeProductFlag(product.id, 'active', product.active)}
                                    disabled={loading !== null || busy.current.has(product.id) || loading === product.id + '-activo'}
                                    className={`w-9 h-5 rounded-full transition-colors relative flex-shrink-0 ${product.active ? 'bg-[#004317]' : 'bg-[#2c1810]/20'
                                        }`}
                                >
                                    <span
                                        className="absolute top-0.5 left-0.5 w-4 h-4 bg-white rounded-full shadow transition-transform"
                                        style={{ transform: product.active ? 'translateX(16px)' : 'translateX(0)' }}
                                    />
                                </button>
                            </div>
                        </div>

                        <div className="flex items-center justify-between">
                            <div>
                                <span className="font-medium text-[#004317]">{product.price.toFixed(2)} €</span>
                                {product.compare_price && (
                                    <span className="ml-2 text-xs text-[#2c1810]/40 line-through">{product.compare_price.toFixed(2)} €</span>
                                )}
                                <span className={`ml-3 text-sm font-medium ${product.stock <= 3 ? 'text-red-600' : 'text-[#2c1810]'}`}>
                                    Stock: {product.stock}
                                    {product.stock <= 3 && product.stock > 0 && (
                                        <span className="ml-1 text-xs bg-red-100 text-red-600 px-1.5 py-0.5 rounded">bajo</span>
                                    )}
                                    {product.stock === 0 && (
                                        <span className="ml-1 text-xs bg-red-100 text-red-600 px-1.5 py-0.5 rounded">agotado</span>
                                    )}
                                </span>
                            </div>
                            <div className="flex gap-2">
                                <Link
                                    href={`/${locale}/admin/productos/${product.id}`}
                                    className="text-xs text-[#004317] border border-[#004317]/30 px-3 py-1.5 rounded hover:bg-[#004317]/5 transition-colors"
                                >
                                    Editar
                                </Link>
                                <button
                                    onClick={() => handleBorrar(product.id, product.name)}
                                    disabled={loading !== null || busy.current.has(product.id) || loading === product.id + '-borrar'}
                                    className="text-xs text-red-600 border border-red-200 px-3 py-1.5 rounded hover:bg-red-50 transition-colors disabled:opacity-50"
                                >
                                    Borrar
                                </button>
                            </div>
                        </div>
                    </div>
                ))}
            </div>

            {/* ── VISTA DESKTOP (tabla) ── */}
            <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-sm">
                    <thead>
                        <tr className="border-b-2 border-[#004317]/20 text-left">
                            <th className="pb-3 pr-4 text-[#2c1810]/50 font-medium uppercase tracking-wider text-xs">Producto</th>
                            <th className="pb-3 pr-4 text-[#2c1810]/50 font-medium uppercase tracking-wider text-xs">Categoría</th>
                            <th className="pb-3 pr-4 text-[#2c1810]/50 font-medium uppercase tracking-wider text-xs">Precio</th>
                            <th className="pb-3 pr-4 text-[#2c1810]/50 font-medium uppercase tracking-wider text-xs">Stock</th>
                            <th className="pb-3 pr-4 text-[#2c1810]/50 font-medium uppercase tracking-wider text-xs">Activo</th>
                            <th className="pb-3 pr-4 text-[#2c1810]/50 font-medium uppercase tracking-wider text-xs">Destacado</th>
                            <th className="pb-3 text-[#2c1810]/50 font-medium uppercase tracking-wider text-xs">Acciones</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-[#2c1810]/10">
                        {paginated.map(product => (
                            <tr key={product.id} className="hover:bg-[#004317]/5 transition-colors">
                                <td className="py-3 pr-4">
                                    <div className="flex items-center gap-3">
                                        <div className="w-10 h-10 bg-[#004317]/10 rounded flex-shrink-0 overflow-hidden">
                                            {product.images?.[0] ? (
                                                <Image
                                                    src={product.images[0]}
                                                    alt={product.name}
                                                    width={40}
                                                    height={40}
                                                    className="object-cover w-full h-full"
                                                />
                                            ) : (
                                                <div className="w-full h-full flex items-center justify-center text-[#004317]/30 text-lg">🎲</div>
                                            )}
                                        </div>
                                        <div>
                                            <p className="font-medium text-[#2c1810]">{product.name}</p>
                                            <p className="text-xs text-[#2c1810]/40">{product.slug}</p>
                                        </div>
                                    </div>
                                </td>
                                <td className="py-3 pr-4 text-[#2c1810]/60">{product.category?.name ?? '—'}</td>
                                <td className="py-3 pr-4">
                                    <span className="font-medium text-[#004317]">{product.price.toFixed(2)} €</span>
                                    {product.compare_price && (
                                        <span className="ml-2 text-xs text-[#2c1810]/40 line-through">{product.compare_price.toFixed(2)} €</span>
                                    )}
                                </td>
                                <td className="py-3 pr-4">
                                    <span className={`font-medium ${product.stock <= 3 ? 'text-red-600' : 'text-[#2c1810]'}`}>
                                        {product.stock}
                                    </span>
                                    {product.stock <= 3 && product.stock > 0 && (
                                        <span className="ml-2 text-xs bg-red-100 text-red-600 px-1.5 py-0.5 rounded">bajo</span>
                                    )}
                                    {product.stock === 0 && (
                                        <span className="ml-2 text-xs bg-red-100 text-red-600 px-1.5 py-0.5 rounded">agotado</span>
                                    )}
                                </td>
                                <td className="py-3 pr-4">
                                    <button
                                        onClick={() => changeProductFlag(product.id, 'active', product.active)}
                                        disabled={loading !== null || busy.current.has(product.id) || loading === product.id + '-activo'}
                                        className={`w-9 h-5 rounded-full transition-colors relative flex-shrink-0 ${product.active ? 'bg-[#004317]' : 'bg-[#2c1810]/20'
                                            }`}
                                    >
                                        <span className={`absolute top-0.5 left-0.5 w-4 h-4 bg-white rounded-full shadow transition-transform ${product.active ? 'translate-x-4' : 'translate-x-0'
                                            }`} />
                                    </button>
                                </td>
                                <td className="py-3 pr-4">
                                    <button
                                        onClick={() => changeProductFlag(product.id, 'featured', product.featured)}
                                        disabled={loading !== null || busy.current.has(product.id) || loading === product.id + '-destacado'}
                                        className={`text-lg transition-opacity ${product.featured ? 'opacity-100' : 'opacity-20 hover:opacity-50'
                                            }`}
                                    >⭐</button>
                                </td>
                                <td className="py-3">
                                    <div className="flex items-center gap-2">
                                        <Link
                                            href={`/${locale}/admin/productos/${product.id}`}
                                            className="text-xs text-[#004317] border border-[#004317]/30 px-3 py-1 rounded hover:bg-[#004317]/5 transition-colors"
                                        >
                                            Editar
                                        </Link>
                                        <button
                                            onClick={() => handleBorrar(product.id, product.name)}
                                            disabled={loading !== null || busy.current.has(product.id) || loading === product.id + '-borrar'}
                                            className="text-xs text-red-600 border border-red-200 px-3 py-1 rounded hover:bg-red-50 transition-colors disabled:opacity-50"
                                        >
                                            Borrar
                                        </button>
                                    </div>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
            </>}
            {/* ── RESULTADOS Y PAGINACIÓN ── */}
            <div className="mt-8 border-t border-[#2c1810]/10 pt-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <p className="text-xs text-[#2c1810]/50" role="status">
                    Mostrando {filtered.length === 0 ? 0 : (page - 1) * PER_PAGE + 1}–{Math.min(page * PER_PAGE, filtered.length)} de {filtered.length} productos
                </p>
                {totalPages > 1 && <div className="flex items-center justify-center gap-2">
                    <button
                        onClick={() => changePage(Math.max(1, page - 1))}
                        disabled={page === 1}
                        className="btn-outline px-4 py-2 text-sm disabled:opacity-30"
                    >
                        ← Anterior
                    </button>

                    <div className="flex gap-1">
                        {Array.from({ length: totalPages }, (_, i) => i + 1).map(n => (
                            <button
                                key={n}
                                onClick={() => changePage(n)}
                                className={`w-8 h-8 text-sm rounded transition-colors ${page === n
                                        ? 'bg-[#004317] text-white'
                                        : 'text-[#2c1810]/60 hover:bg-[#004317]/10'
                                    }`}
                            >
                                {n}
                            </button>
                        ))}
                    </div>

                    <button
                        onClick={() => changePage(Math.min(totalPages, page + 1))}
                        disabled={page === totalPages}
                        className="btn-outline px-4 py-2 text-sm disabled:opacity-30"
                    >
                        Siguiente →
                    </button>
                </div>}
            </div>
        </div>
    )
}
