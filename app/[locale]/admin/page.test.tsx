import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import AdminPage from './page'

describe('portada del administrador', () => {
  it.each(['es', 'en', 'cat'])('enlaza el historial en el idioma %s', async locale => {
    render(await AdminPage({ params: Promise.resolve({ locale }) }))
    expect(screen.getByRole('link', { name: /Historial de actividad/ }))
      .toHaveAttribute('href', `/${locale}/admin/historial`)
    expect(screen.getAllByRole('link')).toHaveLength(6)
  })
})
