import type { PaymentFormValues } from '../hooks/usePaymentCalculations';

/**
 * How much debt, in USD, a payment settles. Mirrors the backend: VES is
 * converted at the BCV rate, and a USD exchange adjustment (`discount`)
 * makes each dollar cover `1 + discount/100` dollars of debt.
 */
export function coveredUsd(values: Pick<PaymentFormValues, 'amount' | 'currency' | 'discount'>, bcvRate: number): number {
  const amount = parseFloat(values.amount || '0');
  if (!Number.isFinite(amount) || amount <= 0) return 0;
  if (values.currency === 'VES') return bcvRate > 0 ? amount / bcvRate : 0;
  const discount = parseFloat(values.discount || '0');
  return amount * (1 + (Number.isFinite(discount) ? discount : 0) / 100);
}
