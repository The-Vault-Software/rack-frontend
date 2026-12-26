import { AlertTriangle, CheckCircle2, RefreshCw } from 'lucide-react';
import { cn } from '../../../lib/utils';
import { coveredUsd } from '../utils/coveredUsd';
import type { PaymentFormValues } from '../hooks/usePaymentCalculations';

const METHOD_LABELS: Record<string, string> = {
  PAGO_MOVIL: 'Pago Móvil',
  CASH: 'Efectivo',
  TRANSFER: 'Transferencia',
  DEBIT: 'Tarjeta Débito',
  ZELLE: 'Zelle',
};

/** Differences under a cent are rounding, not an overpayment. */
const TOLERANCE_USD = 0.01;

const formatBs = (value: number) =>
  `Bs. ${value.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const formatUsd = (value: number) => `$${value.toFixed(2)}`;

interface Props {
  values: PaymentFormValues;
  /** Debt the payment is meant for, in USD. */
  pendingUsd: number;
  bcvRate: number;
  type: 'account' | 'sale';
  isPending: boolean;
  onBack: () => void;
  onConfirm: () => void;
  confirmLabel?: string;
}

/**
 * Second step of every payment form: the amount once more, large, next to
 * what is owed, before anything is saved. A typo in the amount (5.000 for
 * 400) used to go straight through and settle sales nobody meant to pay.
 */
export default function PaymentConfirmation({
  values, pendingUsd, bcvRate, type, isPending, onBack, onConfirm, confirmLabel,
}: Props) {
  const amount = parseFloat(values.amount || '0');
  const covered = coveredUsd(values, bcvRate);
  const excess = covered - pendingUsd;
  const isOver = pendingUsd > 0 && excess > TOLERANCE_USD;
  const remaining = pendingUsd - covered;
  const isPartial = remaining > TOLERANCE_USD;
  const verb = type === 'account' ? 'pagar' : 'cobrar';
  const typed = values.currency === 'VES' ? formatBs(amount) : formatUsd(amount);

  return (
    <div className="space-y-5" role="group" aria-label="Confirmar monto">
      <div className="rounded-2xl border border-gray-100 bg-gray-50 p-5 text-center">
        <p className="text-sm font-semibold text-gray-600">Vas a {verb}</p>
        <p className="mt-1 break-all text-4xl font-black text-gray-900 tabular-nums" data-testid="confirm-amount">
          {typed}
        </p>
        <p className="mt-1 text-sm text-gray-600">
          {METHOD_LABELS[values.payment_method] ?? values.payment_method}
          {values.currency === 'VES' && bcvRate > 0 && <> · equivale a {formatUsd(covered)}</>}
          {values.currency === 'USD' && bcvRate > 0 && <> · equivale a {formatBs(covered * bcvRate)}</>}
        </p>
      </div>

      <dl className="grid grid-cols-2 gap-3 text-sm">
        <div className="rounded-xl border border-gray-100 p-3">
          <dt className="text-xs font-bold uppercase text-gray-500">Deuda</dt>
          <dd className="font-bold text-gray-900 tabular-nums">{formatUsd(pendingUsd)}</dd>
          {bcvRate > 0 && <dd className="text-xs text-gray-600 tabular-nums">{formatBs(pendingUsd * bcvRate)}</dd>}
        </div>
        <div className="rounded-xl border border-gray-100 p-3">
          <dt className="text-xs font-bold uppercase text-gray-500">Quedará pendiente</dt>
          <dd className="font-bold text-gray-900 tabular-nums">{formatUsd(Math.max(0, remaining))}</dd>
          {bcvRate > 0 && <dd className="text-xs text-gray-600 tabular-nums">{formatBs(Math.max(0, remaining) * bcvRate)}</dd>}
        </div>
      </dl>

      {isOver ? (
        <div role="alert" className="flex gap-3 rounded-xl border-2 border-red-300 bg-red-50 p-4 text-red-800">
          <AlertTriangle className="mt-0.5 h-6 w-6 shrink-0" aria-hidden="true" />
          <div className="space-y-1">
            <p className="text-base font-black">Es más de lo que se debe</p>
            <p className="text-sm">
              Sobran <strong>{formatUsd(excess)}</strong>
              {bcvRate > 0 && <> ({formatBs(excess * bcvRate)})</>}. Revisa si el monto tiene un cero o una coma de más.
            </p>
          </div>
        </div>
      ) : isPartial ? (
        <p className="flex items-center gap-2 rounded-xl bg-amber-50 p-3 text-sm font-semibold text-amber-800">
          <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
          Es un abono: la deuda no queda saldada.
        </p>
      ) : (
        <p className="flex items-center gap-2 rounded-xl bg-emerald-50 p-3 text-sm font-semibold text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          Salda la deuda completa.
        </p>
      )}

      <div className="grid grid-cols-2 gap-3">
        <button
          type="button"
          onClick={onBack}
          disabled={isPending}
          className="min-h-12 rounded-xl border border-gray-300 px-4 py-3 text-base font-bold text-gray-700 hover:bg-gray-50 disabled:opacity-50 cursor-pointer"
        >
          Corregir
        </button>
        <button
          type="button"
          onClick={onConfirm}
          disabled={isPending}
          className={cn(
            'flex min-h-12 items-center justify-center gap-2 rounded-xl px-4 py-3 text-base font-bold text-white disabled:opacity-50 cursor-pointer',
            isOver ? 'bg-red-600 hover:bg-red-700' : 'bg-blue-600 hover:bg-blue-700',
          )}
        >
          {isPending ? <RefreshCw className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
          {confirmLabel ?? (isOver ? 'Registrar igual' : `Sí, ${verb}`)}
        </button>
      </div>
    </div>
  );
}
