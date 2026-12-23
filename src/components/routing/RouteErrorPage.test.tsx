import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import RouteErrorPage from './RouteErrorPage'

function Broken(): never {
  throw new Error('insertBefore')
}

describe('RouteErrorPage', () => {
  it('replaces a crashed nested page with a Spanish message and a way to reload', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    const router = createMemoryRouter([
      { errorElement: <RouteErrorPage />, children: [{ path: '/', element: <Broken /> }] },
    ])
    render(<RouterProvider router={router} />)

    expect(await screen.findByText('Algo salió mal')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Recargar página' })).toBeInTheDocument()
    expect(screen.queryByText(/insertBefore/)).toBeNull()
    log.mockRestore()
  })
})
