import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { GalleryPhotoAdmin } from '@/types/gallery'
import { AdminGaleriaClient } from './AdminGaleriaClient'

vi.mock('next/image', () => ({ default: ({ alt }: { alt: string }) => <span role="img" aria-label={alt} /> }))
vi.mock('@/components/galeria/GalleryUploadModal', () => ({ GalleryUploadModal: () => null }))

const photo: GalleryPhotoAdmin = {
  id: 'photo-1', url: '/photo.jpg', thumbnail_url: null, width: 100, height: 100,
  caption: null, alt_text: 'Foto', category: 'general', tags: [], featured: false,
  display_order: 0, created_at: '2026-12-01T00:00:00Z', uploaded_by: null,
  source_role: 'admin', visible: true, updated_at: '2026-12-01T00:00:00Z',
}

afterEach(() => vi.unstubAllGlobals())

describe('guardado de galería', () => {
  it('indica espera y bloquea el botón mientras se destaca una foto', async () => {
    let finish!: (value: { ok: boolean }) => void
    vi.stubGlobal('fetch', vi.fn(() => new Promise(resolve => { finish = resolve })))
    render(<AdminGaleriaClient initialPhotos={[photo]} />)

    fireEvent.click(screen.getByTitle('Destacar'))
    expect(screen.getByTitle('Destacar')).toBeDisabled()
    expect(screen.getByRole('status')).toHaveTextContent('Guardando cambio en la galería')

    finish({ ok: true })
    await waitFor(() => expect(screen.getByTitle('Quitar destacada')).toBeEnabled())
  })
})
