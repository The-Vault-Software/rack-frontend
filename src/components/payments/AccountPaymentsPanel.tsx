import { useQuery } from '@tanstack/react-query';
import { v1AccountsPaymentsListOptions } from '../../client/@tanstack/react-query.gen';
import { useReverseAccountPayments } from '../../pages/accounts/hooks/useReverseAccountPayments';
import PaymentsPanel from './PaymentsPanel';

interface Props {
  accountId: string;
  seqNumber: number;
  totalUsd: number;
}

/** Payments made on one purchase, each reversible. */
export default function AccountPaymentsPanel({ accountId, seqNumber, totalUsd }: Props) {
  const { data, isLoading } = useQuery(v1AccountsPaymentsListOptions({ path: { account_id: accountId } }));
  const { mutateAsync, isPending } = useReverseAccountPayments();

  return (
    <PaymentsPanel
      payments={data}
      isLoading={isLoading}
      totalUsd={totalUsd}
      documentLabel={`la compra #${seqNumber}`}
      isReversing={isPending}
      onReverse={(id, reason) => mutateAsync({ body: { payment_ids: [id], ...(reason ? { reason } : {}) } })}
    />
  );
}
