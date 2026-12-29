import { useParams, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { v1AccountsListOptions, v1ProvidersRetrieveOptions } from '../../client/@tanstack/react-query.gen';
import type { AccountList } from '../../client/types.gen';
import ProviderAccountsHistory from './components/ProviderAccountsHistory';
import { AlertTriangle, ArrowLeft, DollarSign, Truck } from 'lucide-react';
import { cn } from '../../lib/utils';

const money = (value: number) =>
  `$${value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/**
 * What the company still owes this provider, like the customer page's
 * "Deuda Total Pendiente". Same window as there: the latest 100 purchases.
 * Purchases paid beyond their total are flagged too, since that is almost
 * always a mistyped amount (USD typed for a bolivar payment).
 */
function ProviderDebtCard({ providerId }: { providerId: string }) {
  const { data, isLoading } = useQuery({
    ...v1AccountsListOptions({
      // @ts-expect-error - provider_id and page_size are supported by the API
      query: { provider_id: providerId, page_size: 100 },
    }),
  });
  if (isLoading) return null;

  const accounts = (data?.results as AccountList[] | undefined) ?? [];
  const balance = (a: AccountList) => parseFloat(a.total_amount_usd || '0') - parseFloat(a.total_paid || '0');
  const owed = accounts.filter((a) => a.payment_status !== 'PAID' && balance(a) > 0);
  const debt = owed.reduce((acc, a) => acc + balance(a), 0);
  const overpaid = accounts.filter((a) => balance(a) < -0.009);
  const excess = overpaid.reduce((acc, a) => acc - balance(a), 0);

  return (
    <div className="flex flex-col gap-3 sm:flex-row">
      <div className="max-w-sm flex-1 rounded-xl border border-gray-100 bg-white p-6 shadow-sm">
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-sm font-medium uppercase tracking-wide text-gray-600">Deuda Total Pendiente</h2>
          <div className={cn('rounded-lg p-2', debt > 0 ? 'bg-red-50 text-red-600' : 'bg-emerald-50 text-emerald-600')}>
            <DollarSign className="h-5 w-5" aria-hidden="true" />
          </div>
        </div>
        <div className="flex items-baseline gap-1">
          <span className={cn('text-3xl font-bold tabular-nums', debt > 0 ? 'text-gray-900' : 'text-emerald-600')}>
            {money(debt)}
          </span>
          <span className="text-sm font-medium text-gray-600">USD</span>
        </div>
        <p className={cn('mt-2 text-xs font-medium', debt > 0 ? 'text-red-600' : 'text-emerald-700')}>
          {debt > 0 ? `Por pagar en ${owed.length} ${owed.length === 1 ? 'compra' : 'compras'}` : 'Al día'}
        </p>
      </div>

      {overpaid.length > 0 && (
        <div role="alert" className="flex max-w-sm flex-1 gap-3 rounded-xl border-2 border-amber-300 bg-amber-50 p-5 text-amber-900">
          <AlertTriangle className="mt-0.5 h-6 w-6 shrink-0" aria-hidden="true" />
          <div className="space-y-1 text-sm">
            <p className="text-base font-bold">Pagado de más: {money(excess)}</p>
            <p>
              En {overpaid.map((a) => `#${a.seq_number}`).join(', ')}. Si fue un monto mal escrito, usa
              «Pagos · Devolver» en esa compra.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

export default function ProviderAccountsPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const { data: provider, isLoading } = useQuery({
    ...v1ProvidersRetrieveOptions({
        path: { id: id! }
    }),
    enabled: !!id
  });

  if (!id) return <div>ID de proveedor no proporcionado</div>;

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4">
        <button 
          onClick={() => navigate('/contacts')}
          className="p-2 hover:bg-gray-100 rounded-full transition-colors"
        >
          <ArrowLeft className="h-6 w-6 text-gray-600" />
        </button>
        <div>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
            <Truck className="h-6 w-6 text-green-500" />
            Historial de Cuentas
          </h1>
          {isLoading ? (
            <div className="h-5 w-48 bg-gray-200 animate-pulse rounded mt-1"></div>
          ) : (
             <p className="text-gray-500">
              Proveedor: <span className="font-semibold text-gray-900">{provider?.name}</span>
            </p>
          )}
        </div>
      </div>

      <ProviderDebtCard providerId={id} />

      <div className="bg-white shadow rounded-lg p-6">
        <ProviderAccountsHistory providerId={id} />
      </div>
    </div>
  );
}
