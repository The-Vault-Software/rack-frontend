import { useState } from 'react';
import { format } from 'date-fns';
import { AlertTriangle, Info, RefreshCw, Undo2, Wallet } from 'lucide-react';
import { cn } from '../../lib/utils';

/** The fields a sale payment and a purchase payment share. */
export interface PanelPayment {
  id: string;
  currency: string;
  payment_method: string;
  payment_date: string;
  total_amount_usd: string;
  total_amount_ves: string;
  discount?: string;
  REF?: string | null;
  reverses: string | null;
  reversal_reason: string | null;
  is_reversed: boolean;
}

const METHOD_LABELS: Record<string, string> = {
  PAGO_MOVIL: 'Pago Móvil',
  CASH: 'Efectivo',
  TRANSFER: 'Transferencia',
  DEBIT: 'Tarjeta Débito',
  ZELLE: 'Zelle',
};

const REASON_MAX_LENGTH = 255;

const usd = (value: number) => `${value < 0 ? '−' : ''}$${Math.abs(value).toFixed(2)}`;
const bs = (value: number) =>
  `${value < 0 ? '−' : ''}Bs. ${Math.abs(value).toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

type Kind = 'active' | 'reversed' | 'reversal';
const kindOf = (p: PanelPayment): Kind => (p.reverses ? 'reversal' : p.is_reversed ? 'reversed' : 'active');

interface Props {
  payments: PanelPayment[] | undefined;
  isLoading: boolean;
  /** The document's total in USD; what is owed is derived from the payments. */
  totalUsd: number;
  /** "la venta #12" / "la compra #3", for the confirmation text. */
  documentLabel: string;
  onReverse: (paymentId: string, reason: string) => Promise<unknown>;
  isReversing: boolean;
}

/**
 * The payments of one sale or purchase, each with a way to undo it. A
 * mistyped amount (Bs 5.000 for Bs 400) settles the document; this is where
 * it gets undone, from the same screens where money is collected or paid.
 */
export default function PaymentsPanel({
  payments, isLoading, totalUsd, documentLabel, onReverse, isReversing,
}: Props) {
  const [target, setTarget] = useState<PanelPayment | null>(null);
  const [reason, setReason] = useState('');
  // Reversals are negative rows, so the plain sum is what has been paid.
  const net = (payments ?? []).reduce((acc, p) => acc + parseFloat(p.total_amount_usd), 0);

  if (isLoading) {
    return (
      <div className="flex flex-col items-center justify-center space-y-3 py-12">
        <div className="h-8 w-8 animate-spin rounded-full border-b-2 border-blue-600" />
        <p className="text-sm text-gray-600">Cargando pagos…</p>
      </div>
    );
  }

  if (target) {
    const amountUsd = parseFloat(target.total_amount_usd);
    const amountVes = parseFloat(target.total_amount_ves);
    const confirm = async () => {
      try {
        await onReverse(target.id, reason.trim());
        setTarget(null);
        setReason('');
      } catch {
        // The mutation already showed the error; stay so the user can retry.
      }
    };
    return (
      <div className="space-y-5" role="group" aria-label="Confirmar devolución">
        <div className="rounded-2xl border-2 border-red-200 bg-red-50 p-5 text-center">
          <p className="text-sm font-semibold text-red-800">¿Devolver este pago?</p>
          <p className="mt-1 text-4xl font-black text-gray-900 tabular-nums">{usd(amountUsd)}</p>
          <p className="text-base font-semibold text-gray-700 tabular-nums">{bs(amountVes)}</p>
          <p className="mt-1 text-sm text-gray-600">
            {METHOD_LABELS[target.payment_method] ?? target.payment_method} · {format(new Date(target.payment_date), 'dd/MM/yyyy HH:mm')}
          </p>
        </div>

        <p className="flex gap-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>
            El pago queda anulado y {documentLabel} vuelve a deber{' '}
            <strong>{usd(Math.max(0, totalUsd - (net - amountUsd)))}</strong>. No se puede deshacer.
          </span>
        </p>

        <div>
          <label htmlFor="reverse-reason" className="mb-1 block text-sm font-bold text-gray-700">
            Motivo (opcional)
          </label>
          <input
            id="reverse-reason"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            maxLength={REASON_MAX_LENGTH}
            placeholder="Ej.: monto equivocado"
            className="block w-full rounded-xl border border-gray-300 px-3 py-3 text-base"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => { setTarget(null); setReason(''); }}
            disabled={isReversing}
            className="min-h-12 rounded-xl border border-gray-300 px-4 py-3 text-base font-bold text-gray-700 hover:bg-gray-50 disabled:opacity-50 cursor-pointer"
          >
            No, volver
          </button>
          <button
            type="button"
            onClick={confirm}
            disabled={isReversing}
            className="flex min-h-12 items-center justify-center gap-2 rounded-xl bg-red-600 px-4 py-3 text-base font-bold text-white hover:bg-red-700 disabled:opacity-50 cursor-pointer"
          >
            {isReversing && <RefreshCw className="h-4 w-4 animate-spin" aria-hidden="true" />}
            Sí, devolver pago
          </button>
        </div>
      </div>
    );
  }

  if (!payments || payments.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center rounded-3xl border-2 border-dashed border-gray-200 bg-gray-50 py-16">
        <div className="mb-4 rounded-full bg-gray-100 p-4">
          <Info className="h-8 w-8 text-gray-400" aria-hidden="true" />
        </div>
        <p className="text-sm font-medium text-gray-600">No hay pagos registrados.</p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <ul className="space-y-3">
        {payments.map((p) => {
          const kind = kindOf(p);
          const amountUsd = parseFloat(p.total_amount_usd);
          const amountVes = parseFloat(p.total_amount_ves);
          const discount = parseFloat(p.discount || '0');
          // The rate actually applied, from the stored totals.
          const rate = amountUsd !== 0 ? Math.abs(amountVes / amountUsd) : 0;
          return (
            <li
              key={p.id}
              className={cn(
                'space-y-3 rounded-2xl border p-4',
                kind === 'reversal' ? 'border-red-100 bg-red-50/50' : 'border-gray-100 bg-white',
              )}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-center gap-2">
                  <div className={cn('rounded-xl p-2', kind === 'reversal' ? 'bg-red-100 text-red-700' : 'bg-blue-50 text-blue-600')}>
                    {kind === 'reversal' ? <Undo2 className="h-4 w-4" aria-hidden="true" /> : <Wallet className="h-4 w-4" aria-hidden="true" />}
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-gray-900">
                      {kind === 'reversal' ? 'Devolución' : METHOD_LABELS[p.payment_method] ?? p.payment_method}
                    </p>
                    <p className="text-xs text-gray-600">{format(new Date(p.payment_date), 'dd/MM/yyyy HH:mm')}</p>
                  </div>
                </div>
                <div className={cn('text-right tabular-nums', kind === 'reversed' && 'text-gray-400 line-through')}>
                  <p className={cn('text-base font-black', kind === 'reversal' ? 'text-red-700' : kind === 'reversed' ? '' : 'text-blue-700')}>
                    {usd(amountUsd)}
                  </p>
                  <p className="text-xs text-gray-600">{bs(amountVes)}</p>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-gray-600">
                <span>
                  {p.currency}
                  {rate > 0 && <> · tasa {rate.toFixed(2)}</>}
                  {discount > 0 && <> · ajuste {discount.toFixed(2)}%</>}
                  {p.REF && <> · ref. {p.REF}</>}
                </span>
                {kind === 'active' ? (
                  <button
                    type="button"
                    onClick={() => setTarget(p)}
                    className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-red-200 bg-white px-3 text-sm font-bold text-red-700 hover:bg-red-50 cursor-pointer"
                  >
                    <Undo2 className="h-4 w-4" aria-hidden="true" />
                    Devolver
                  </button>
                ) : (
                  <span className={cn(
                    'rounded-lg px-2 py-1 text-[11px] font-bold',
                    kind === 'reversal' ? 'bg-red-100 text-red-800' : 'bg-gray-100 text-gray-700',
                  )}>
                    {kind === 'reversal' ? 'Anula un pago' : 'Devuelto'}
                  </span>
                )}
              </div>
              {kind === 'reversal' && p.reversal_reason && (
                <p className="text-xs text-gray-700">Motivo: {p.reversal_reason}</p>
              )}
            </li>
          );
        })}
      </ul>

      <div className="flex items-center justify-between rounded-2xl bg-emerald-600 p-4 text-white">
        <span className="text-xs font-black uppercase tracking-widest">Total pagado</span>
        <span className="text-xl font-black tabular-nums">{usd(net)}</span>
      </div>
    </div>
  );
}
