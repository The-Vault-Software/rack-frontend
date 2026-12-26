import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { motion } from 'motion/react';
import { RefreshCw, AlertCircle } from 'lucide-react';
import { 
  v1SalesCreateMutation, 
  v1SalesPaymentsCreateMutation, 
  v1SalesListQueryKey, 
  v1ProductBranchStockListQueryKey,
} from '../../../client/@tanstack/react-query.gen';
import { zSalePaymentRequestWritable } from '../../../client/zod.gen';
import type { Sale, SalePaymentRequestWritable, SaleRequestWritable } from '../../../client/types.gen';
import { usePaymentCalculations, type PaymentFormValues } from '../../accounts/hooks/usePaymentCalculations';
import PaymentConfirmation from '../../accounts/components/PaymentConfirmation';
import PaymentFormFields from '../../accounts/components/PaymentFormFields';
import Modal from '../../../components/ui/Modal';
import ActionConfirmationModal from '../../../components/ui/ActionConfirmationModal';

// Redefine interfaces to avoid circular imports or import if exported
interface SellingUnit {
  id: string;
  name: string;
  unit_conversion_factor: string;
  measurement_unit: string;
}

interface CartItem {
  product: { id: string; name: string; cost_price_usd?: string; selling_price_usd?: string; IVA?: boolean };
  quantity: number;
  customPrice?: string;
  selectedSellingUnit?: SellingUnit;
}

interface SaleProcessModalProps {
  isOpen: boolean;
  onClose: () => void;
  cart: CartItem[];
  customerId: string;
  branchId: string;
  totalAmount: number; // In USD
  onSuccess: () => void;
}

export default function SaleProcessModal({ 
  isOpen, 
  onClose, 
  cart, 
  customerId, 
  branchId, 
  totalAmount, 
  onSuccess 
}: SaleProcessModalProps) {
  const queryClient = useQueryClient();
  const [isPayLaterConfirmOpen, setIsPayLaterConfirmOpen] = useState(false);
  const [isCancelConfirmOpen, setIsCancelConfirmOpen] = useState(false);

  const form = useForm<PaymentFormValues>({
    resolver: zodResolver(zSalePaymentRequestWritable),
    defaultValues: {
      currency: 'VES',
      payment_method: 'PAGO_MOVIL',
      amount: '0.00',
      discount: '0.00'
    }
  });

  const { handleSubmit, formState: { isSubmitting } } = form;
  const calculations = usePaymentCalculations(form, totalAmount);
  const { currency, adjustmentType, rates } = calculations;
  // Values waiting for the user to confirm the amount; null while editing.
  const [toConfirm, setToConfirm] = useState<PaymentFormValues | null>(null);

  // Mutations
  const createSaleMutation = useMutation({
    ...v1SalesCreateMutation(),
    onSuccess: () => {
      // Invalidation handled after flow completion usually, but good to ensure freshness
      queryClient.invalidateQueries({ queryKey: v1SalesListQueryKey() });
      queryClient.invalidateQueries({ queryKey: v1ProductBranchStockListQueryKey() });
    }
  });

  const salePaymentMutation = useMutation({
    ...v1SalesPaymentsCreateMutation(),
  });

  const handleRegisterAndPay = async (data: PaymentFormValues) => {
    let sale: Sale;
    try {
      // 1. Create Sale
      const salePayload: SaleRequestWritable = {
        branch: branchId,
        customer: customerId || null,
        details: cart.map((item) => {
          const factor = item.selectedSellingUnit ? parseFloat(item.selectedSellingUnit.unit_conversion_factor) : 1;
          return {
            product: item.product.id,
            quantity: item.quantity * factor,
            ...(item.customPrice !== undefined ? { unit_price: item.customPrice } : {})
          };
        })
      };

      sale = await createSaleMutation.mutateAsync({ body: salePayload });
    } catch (error) {
      console.error(error);
      toast.error('Error al registrar la venta');
      return;
    }

    // 2. Register Payment. From here on the sale exists and its stock is
    // deducted, so a failure must NOT leave the modal open with the cart
    // intact: retrying "Registrar y Cobrar" or "Pagar Después" created the
    // sale a second time, and "Cancelar" claimed nothing had been saved.
    const finalDiscount = (currency === 'USD' && adjustmentType !== 'off') ? data.discount : '0.00';
    const paymentPayload: SalePaymentRequestWritable = {
      amount: data.amount,
      currency: data.currency,
      payment_method: data.payment_method,
      discount: finalDiscount || '0.00'
    };

    try {
      await salePaymentMutation.mutateAsync({
        path: { sale_id: sale.id },
        body: paymentPayload
      });
      toast.success('Venta y cobro registrados exitosamente');
    } catch (error) {
      console.error(error);
      toast.error(`Venta #${sale.seq_number} registrada, pero el cobro no pudo procesarse. Regístralo desde el historial de ventas.`);
    }
    onSuccess();
  };

  const handlePayLater = async () => {
    try {
      const salePayload: SaleRequestWritable = {
        branch: branchId,
        customer: customerId || null,
        details: cart.map((item) => {
          const factor = item.selectedSellingUnit ? parseFloat(item.selectedSellingUnit.unit_conversion_factor) : 1;
          return {
            product: item.product.id,
            quantity: item.quantity * factor,
            ...(item.customPrice !== undefined ? { unit_price: item.customPrice } : {})
          };
        })
      };

      await createSaleMutation.mutateAsync({ body: salePayload });
      toast.success('Venta registrada como crédito');
      setIsPayLaterConfirmOpen(false);
      onSuccess();
    } catch (error) {
      console.error(error);
      toast.error('Error al registrar la venta');
    }
  };

  const handleAttemptClose = () => {
    // Dismissal Protection
    setIsCancelConfirmOpen(true);
  };

  const handleCancelConfirm = () => {
    setIsCancelConfirmOpen(false);
    onClose();
  };

  return (
    <>
      <Modal
        isOpen={isOpen}
        onClose={handleAttemptClose}
        title="Finalizar Venta"
        maxWidth="max-w-2xl"
      >
        {toConfirm ? (
          <PaymentConfirmation
            values={{
              ...toConfirm,
              discount: (currency === 'USD' && adjustmentType !== 'off') ? toConfirm.discount : '0.00',
            }}
            pendingUsd={totalAmount}
            bcvRate={parseFloat(rates?.bcv_rate ?? '0')}
            type="sale"
            isPending={isSubmitting || createSaleMutation.isPending || salePaymentMutation.isPending}
            onBack={() => setToConfirm(null)}
            onConfirm={() => handleRegisterAndPay(toConfirm)}
            confirmLabel="Sí, registrar y cobrar"
          />
        ) : (
        <div className="space-y-6">
          <PaymentFormFields 
            form={form} 
            type="sale" 
            pendingAmount={totalAmount} 
            calculations={calculations}
          />

          <div className="grid grid-cols-2 gap-3 pt-4 border-t">
            {/* Pay Later - Left */}
            <button
              type="button"
              onClick={() => setIsPayLaterConfirmOpen(true)}
              disabled={isSubmitting || createSaleMutation.isPending}
              className="px-4 py-3 border-2 border-orange-100 bg-orange-50 text-orange-700 rounded-xl text-sm font-bold hover:bg-orange-100 transition-colors flex items-center justify-center gap-2 cursor-pointer"
            >
              <AlertCircle className="h-4 w-4" />
              Pagar Después / Crédito
            </button>

            {/* Register and Pay - Right */}
            <button
              type="button"
              onClick={handleSubmit((data) => setToConfirm(data))}
              disabled={isSubmitting || createSaleMutation.isPending || salePaymentMutation.isPending}
              className="px-4 py-3 bg-green-600 text-white rounded-xl text-sm font-bold shadow-lg shadow-green-200 hover:bg-green-700 disabled:opacity-50 transition-all flex items-center justify-center gap-2 cursor-pointer"
            >
              {(isSubmitting || createSaleMutation.isPending || salePaymentMutation.isPending) ? (
                <motion.div
                  animate={{ rotate: 360 }}
                  transition={{ repeat: Infinity, duration: 1, ease: 'linear' }}
                >
                  <RefreshCw className="h-4 w-4" />
                </motion.div>
              ) : 'Registrar y Cobrar'}
            </button>

            {/* Cancel - Bottom, Full Width */}
            <button
              type="button"
              onClick={handleAttemptClose} // Trigger confirmation
              className="col-span-2 px-4 py-3 text-gray-400 hover:text-gray-600 font-medium text-sm hover:bg-gray-50 rounded-lg transition-colors cursor-pointer"
            >
              Cancelar y Volver al Carrito
            </button>
          </div>
        </div>
        )}
      </Modal>

      {/* Confirmation for Pay Later */}
      <ActionConfirmationModal
        isOpen={isPayLaterConfirmOpen}
        onClose={() => setIsPayLaterConfirmOpen(false)}
        onConfirm={handlePayLater}
        title="¿Registrar Venta a Crédito?"
        description="La venta se registrará sin pago asociado y quedará como cuenta por cobrar. ¿Desea continuar?"
        confirmText="Sí, Registrar a Crédito"
        cancelText="Volver"
        variant="warning"
      />

       {/* Confirmation for Cancel */}
       <ActionConfirmationModal
        isOpen={isCancelConfirmOpen}
        onClose={() => setIsCancelConfirmOpen(false)}
        onConfirm={handleCancelConfirm}
        title="¿Cancelar Venta?"
        description="Si sales ahora, la venta no se guardará y volverás al carrito. ¿Estás seguro?"
        confirmText="Sí, Cancelar"
        cancelText="Continuar con la Venta"
        variant="danger"
      />
    </>
  );
}
