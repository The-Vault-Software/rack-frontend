import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { BarChart3, Package, Wallet } from 'lucide-react'
import { MobileTabGrid } from './MobileTabGrid'

const TABS = [
  { key: 'sales', label: 'Ventas', icon: BarChart3 },
  { key: 'accounts', label: 'Cuentas', icon: Wallet },
  { key: 'inventory', label: 'Inventario', icon: Package },
] as const

describe('MobileTabGrid', () => {
  it('shows every tab at once, marks the active one and reports changes', async () => {
    const onChange = vi.fn()
    render(<MobileTabGrid tabs={[...TABS]} active="sales" onChange={onChange} label="Tipo de análisis" />)
    const nav = screen.getByRole('navigation', { name: 'Tipo de análisis' })
    expect(nav).toHaveClass('grid-cols-3')
    expect(screen.getByRole('button', { name: 'Ventas' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('button', { name: 'Cuentas' })).not.toHaveAttribute('aria-current')
    await userEvent.click(screen.getByRole('button', { name: 'Inventario' }))
    expect(onChange).toHaveBeenCalledWith('inventory')
  })
})
