import { useQuery } from '@tanstack/react-query';
import { v1SalesPaymentsListOptions } from '../../client/@tanstack/react-query.gen';
import { useReversePayments } from '../../pages/contacts/hooks/useReversePayments';
import PaymentsPanel from './PaymentsPanel';

interface Props {
  saleId: string;
  seqNumber: number;
  customerId: string | null | undefined;
  totalUsd: number;
}

/** Payments of one sale, each reversible. */
export default function SalePaymentsPanel({ saleId, seqNumber, customerId, totalUsd }: Props) {
  const { data, isLoading } = useQuery(v1SalesPaymentsListOptions({ path: { sale_id: saleId } }));
  const { mutateAsync, isPending } = useReversePayments(customerId ?? undefined);

  return (
    <PaymentsPanel
      payments={data}
      isLoading={isLoading}
      totalUsd={totalUsd}
      documentLabel={`la venta #${seqNumber}`}
      isReversing={isPending}
      onReverse={(id, reason) => mutateAsync({ body: { payment_ids: [id], ...(reason ? { reason } : {}) } })}
    />
  );
}
