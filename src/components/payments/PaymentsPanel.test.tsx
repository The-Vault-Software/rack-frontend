import { describe, it, expect, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import PaymentsPanel, { type PanelPayment } from './PaymentsPanel'

const base = {
  currency: 'VES', payment_method: 'PAGO_MOVIL', payment_date: '2026-12-26T13:54:00Z',
  reverses: null, reversal_reason: null, is_reversed: false,
}
// Bs 5.000 typed for a Bs 400 debt: the sale is $4, the payment $50.
const wrong: PanelPayment = { ...base, id: 'p1', total_amount_usd: '50.00', total_amount_ves: '5000.00' }

function setup(payments: PanelPayment[], onReverse = vi.fn().mockResolvedValue(undefined)) {
  render(
    <PaymentsPanel payments={payments} isLoading={false} totalUsd={4} documentLabel="la venta #7"
      onReverse={onReverse} isReversing={false} />,
  )
  return onReverse
}

describe('PaymentsPanel', () => {
  it('reverses a payment after confirming, with the reason', async () => {
    const onReverse = setup([wrong])
    await userEvent.click(screen.getByRole('button', { name: 'Devolver' }))

    const confirm = screen.getByRole('group', { name: 'Confirmar devolución' })
    expect(confirm).toHaveTextContent('$50.00')
    expect(confirm).toHaveTextContent('Bs. 5.000,00')
    // Paid $50 on a $4 sale: after the reversal it owes the full $4 again.
    expect(confirm).toHaveTextContent('la venta #7 vuelve a deber $4.00')

    await userEvent.type(screen.getByLabelText('Motivo (opcional)'), 'monto equivocado')
    await userEvent.click(screen.getByRole('button', { name: 'Sí, devolver pago' }))
    expect(onReverse).toHaveBeenCalledWith('p1', 'monto equivocado')
  })

  it('backs out without reversing', async () => {
    const onReverse = setup([wrong])
    await userEvent.click(screen.getByRole('button', { name: 'Devolver' }))
    await userEvent.click(screen.getByRole('button', { name: 'No, volver' }))
    expect(onReverse).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'Devolver' })).toBeInTheDocument()
  })

  it('offers no second reversal and labels both rows', () => {
    setup([
      { ...wrong, id: 'p2', total_amount_usd: '-50.00', total_amount_ves: '-5000.00', reverses: 'p1', reversal_reason: 'monto equivocado' },
      { ...wrong, is_reversed: true },
    ])
    expect(screen.queryByRole('button', { name: 'Devolver' })).toBeNull()
    const [reversal, original] = screen.getAllByRole('listitem')
    expect(within(reversal).getByText('Anula un pago')).toBeInTheDocument()
    expect(within(reversal).getByText('Motivo: monto equivocado')).toBeInTheDocument()
    expect(within(original).getByText('Devuelto')).toBeInTheDocument()
    expect(screen.getByText('$0.00')).toBeInTheDocument()
  })
})
