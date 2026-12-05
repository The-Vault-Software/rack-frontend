import { describe, it, expect, vi } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { AuthContext } from '../../context/AuthContext'
import { BottomNavigationBar } from './BottomNavigationBar'
import { NAV_ITEMS, isNavActive } from './navItems'

function Where() {
  return <p data-testid="where">{useLocation().pathname}</p>
}

function setup({ path = '/sales', superuser = false } = {}) {
  const logout = vi.fn()
  render(
    <AuthContext.Provider value={{ user: { email: 'ana@x.com', first_name: 'Ana', is_superuser: superuser } as never, isLoading: false, isAuthenticated: true, logout }}>
      <MemoryRouter initialEntries={[path]}>
        <Routes><Route path="*" element={<><Where /><BottomNavigationBar /></>} /></Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  )
  return { logout }
}

const bar = () => screen.getByRole('navigation', { name: 'Navegación principal' })
const openMore = () => userEvent.click(within(bar()).getByRole('button', { name: 'Más' }))

describe('phone navigation', () => {
  it('keeps the four agreed sections in the bar, plus Más', () => {
    setup()
    const labels = within(bar()).getAllByRole('link').map((a) => a.textContent)
    expect(labels).toEqual(['Ventas', 'Cuentas', 'Inventario', 'Contactos'])
    expect(within(bar()).getByRole('button', { name: 'Más' })).toBeInTheDocument()
  })

  it('reaches every non-admin section of the desktop menu', async () => {
    setup()
    // Collected first: while the sheet is open the page behind it is inert.
    const inBar = within(bar()).getAllByRole('link').map((a) => a.getAttribute('href'))
    await openMore()
    const inSheet = within(await screen.findByRole('dialog')).getAllByRole('link').map((a) => a.getAttribute('href'))
    const reachable = [...inBar, ...inSheet]
    for (const item of NAV_ITEMS.filter((i) => !i.superuserOnly)) expect(reachable).toContain(item.href)
    expect(reachable).not.toContain('/admin/licenses')
  })

  it('shows Licencias to superusers only', async () => {
    setup({ superuser: true })
    await openMore()
    expect(within(await screen.findByRole('dialog')).getByRole('link', { name: 'Licencias' })).toHaveAttribute('href', '/admin/licenses')
  })

  it('navigates from the sheet and closes it', async () => {
    setup()
    await openMore()
    await userEvent.click(within(await screen.findByRole('dialog')).getByRole('link', { name: 'Ajustes' }))
    expect(screen.getByTestId('where')).toHaveTextContent('/adjustments')
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })

  it('lights Más while inside one of its sections', () => {
    setup({ path: '/adjustments/new' })
    expect(within(bar()).getByRole('button', { name: 'Más' }).querySelector('.text-blue-600')).not.toBeNull()
    expect(within(bar()).getByRole('link', { name: 'Ventas' })).not.toHaveAttribute('aria-current')
  })

  it('logs out from the sheet', async () => {
    const { logout } = setup()
    await openMore()
    await userEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: /Cerrar sesión/ }))
    expect(logout).toHaveBeenCalledOnce()
  })

  it('matches whole path segments only', () => {
    expect(isNavActive('/adjustments/new', '/adjustments')).toBe(true)
    expect(isNavActive('/sales', '/sales')).toBe(true)
    expect(isNavActive('/salesman', '/sales')).toBe(false)
  })
})
