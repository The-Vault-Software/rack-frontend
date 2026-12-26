import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  v1AccountPaymentsReverseCreateMutation,
  v1AccountsPaymentsListQueryKey,
  v1AccountsRetrieveQueryKey,
} from '../../../client/@tanstack/react-query.gen';
import { extractErrorDetail } from '../../contacts/hooks/useReversePayments';

/**
 * Reverses purchase (provider) payments. Same shape as useReversePayments on
 * the sales side: no optimistic update, the totals come from other queries.
 */
export function useReverseAccountPayments() {
  const queryClient = useQueryClient();

  return useMutation({
    ...v1AccountPaymentsReverseCreateMutation(),
    onSuccess: (data) => {
      // Broad key: matches both the flat and the infinite account lists.
      queryClient.invalidateQueries({ queryKey: [{ _id: 'v1AccountsList' }] });
      data.affected_accounts.forEach(({ account_id }) => {
        queryClient.invalidateQueries({ queryKey: v1AccountsRetrieveQueryKey({ path: { id: account_id } }) });
        queryClient.invalidateQueries({ queryKey: v1AccountsPaymentsListQueryKey({ path: { account_id } }) });
      });
      toast.success('Pago devuelto correctamente');
    },
    onError: (error) => {
      toast.error(extractErrorDetail(error) ?? 'Error al devolver el pago');
    },
  });
}
