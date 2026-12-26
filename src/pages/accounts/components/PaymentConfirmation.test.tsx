import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import PaymentConfirmation from './PaymentConfirmation'
import { coveredUsd } from '../utils/coveredUsd'

const BCV = 100

function setup(amount: string, currency = 'VES', pendingUsd = 4) {
  const onConfirm = vi.fn()
  const onBack = vi.fn()
  render(
    <PaymentConfirmation
      values={{ amount, currency, payment_method: 'PAGO_MOVIL', discount: '0.00' }}
      pendingUsd={pendingUsd}
      bcvRate={BCV}
      type="sale"
      isPending={false}
      onBack={onBack}
      onConfirm={onConfirm}
    />,
  )
  return { onConfirm, onBack }
}

describe('PaymentConfirmation', () => {
  it('warns loudly when the amount is far above the debt (Bs 5.000 typed for Bs 400)', async () => {
    const { onConfirm } = setup('5000')
    expect(screen.getByTestId('confirm-amount')).toHaveTextContent('Bs. 5.000,00')
    const alert = screen.getByRole('alert')
    expect(alert).toHaveTextContent('Es más de lo que se debe')
    expect(alert).toHaveTextContent('$46.00')
    expect(alert).toHaveTextContent('Bs. 4.600,00')
    await userEvent.click(screen.getByRole('button', { name: 'Registrar igual' }))
    expect(onConfirm).toHaveBeenCalledOnce()
  })

  it('says when the payment settles the debt exactly', () => {
    setup('400')
    expect(screen.queryByRole('alert')).toBeNull()
    expect(screen.getByText('Salda la deuda completa.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Sí, cobrar' })).toBeInTheDocument()
  })

  it('marks a smaller amount as a partial payment and shows what remains', () => {
    setup('100')
    expect(screen.getByText('Es un abono: la deuda no queda saldada.')).toBeInTheDocument()
    expect(screen.getByText('$3.00')).toBeInTheDocument()
  })

  it('goes back to the form without saving', async () => {
    const { onConfirm, onBack } = setup('5000')
    await userEvent.click(screen.getByRole('button', { name: 'Corregir' }))
    expect(onBack).toHaveBeenCalledOnce()
    expect(onConfirm).not.toHaveBeenCalled()
  })

  it('converts like the backend: VES at BCV, USD with its exchange adjustment', () => {
    expect(coveredUsd({ amount: '400', currency: 'VES' }, BCV)).toBe(4)
    expect(coveredUsd({ amount: '10', currency: 'USD', discount: '20' }, BCV)).toBe(12)
    expect(coveredUsd({ amount: '', currency: 'USD' }, BCV)).toBe(0)
  })
})
