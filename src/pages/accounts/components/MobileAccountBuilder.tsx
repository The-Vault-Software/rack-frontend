import { useState, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  v1ProductListOptions,
  v1ProvidersListOptions,
  v1AccountsCreateMutation,
  v1AccountsListQueryKey,
  v1MeasurementListOptions,
  v1ProductRetrieveOptions,
  v1ProductListQueryKey,
  v1CategoryListOptions,
} from '../../../client/@tanstack/react-query.gen';
import { v1ProductPartialUpdate } from '../../../client/sdk.gen';
import { useExchangeRates } from '../../../hooks/useExchangeRates';
import { useBranch } from '../../../context/BranchContext';
import {
  ShoppingCart, Plus, Minus, Trash2, Search, Truck,
  ArrowRight, Layers, X, ChevronRight, Info, PlusCircle, UserPlus
} from 'lucide-react';
import { toast } from 'sonner';
import type {
  ProductMaster, AccountRequestWritable, Provider,
  Account, MeasurementUnit, Category
} from '../../../client/types.gen';
import Modal from '../../../components/ui/Modal';
import PaymentForm from './PaymentForm';
import ActionConfirmationModal from '../../../components/ui/ActionConfirmationModal';
import ProductForm from '../../../components/inventory/ProductForm';
import ProviderForm from '../../../components/providers/ProviderForm';
import { cn } from '../../../lib/utils';
import { useIncrementalList } from '../../../hooks/useIncrementalList';

interface SellingUnit {
  id: string;
  name: string;
  unit_conversion_factor: string;
  measurement_unit: string;
}

interface CartItem {
  product: ProductMaster;
  quantity: number;
  customPrice?: string;
  sellingUnits?: SellingUnit[];
  selectedSellingUnit?: SellingUnit;
  measurementUnitDetail?: MeasurementUnit;
  loadingDetails?: boolean;
}

export default function MobileAccountBuilder() {
  const { selectedBranch } = useBranch();
  const queryClient = useQueryClient();
  const [cart, setCart] = useState<CartItem[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedProviderId, setSelectedProviderId] = useState<string>('');
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false);
  const [createdAccount, setCreatedAccount] = useState<Account | null>(null);
  const [isConfirmCloseOpen, setIsConfirmCloseOpen] = useState(false);
  const [isProductModalOpen, setIsProductModalOpen] = useState(false);
  const [isProviderModalOpen, setIsProviderModalOpen] = useState(false);

  const { data: products = [] } = useQuery(v1ProductListOptions());
  const { data: providers = [] } = useQuery(v1ProvidersListOptions());
  const { data: categories = [] } = useQuery(v1CategoryListOptions());

  const { rates } = useExchangeRates();
  const { data: measurementUnits = [] } = useQuery(v1MeasurementListOptions());

  const createAccountMutation = useMutation({
    ...v1AccountsCreateMutation(),
    onSuccess: (data: Account) => {
      queryClient.invalidateQueries({ queryKey: v1AccountsListQueryKey() });
      toast.success('Compra registrada con éxito');
      setCart([]);
      setSelectedProviderId('');
      setCreatedAccount(data);
      setIsCartOpen(false);
      setIsPaymentModalOpen(true);
    },
    onError: () => {
      toast.error('Error al registrar la compra');
    }
  });

  const getCategoryName = (id?: string | null) => {
    if (!id) return '';
    const cat = (categories as Category[]).find((c) => c.id === id);
    return cat?.name || '';
  };

  const filteredProducts = useMemo(() => {
    if (!searchTerm) return products;
    const term = searchTerm.toLowerCase();
    return products.filter((p: ProductMaster) =>
      p.name.toLowerCase().includes(term) ||
      p.sku?.toLowerCase().includes(term) ||
      getCategoryName(p.category).toLowerCase().includes(term)
    );
  }, [products, searchTerm, categories]);

  // Render the list in growing pages instead of capping it: the list used to
  // stop at the first 20 products (50 when searching) with no way to see more.
  const { visibleItems: visibleProducts, hasMore, sentinelRef } =
    useIncrementalList(filteredProducts as ProductMaster[], 30, searchTerm);

  const total = useMemo(() => {
    return cart.reduce((acc: number, item: CartItem) => {
      const baseCost = parseFloat(item.customPrice ?? item.product.cost_price_usd ?? '0');
      const factor = item.selectedSellingUnit ? parseFloat(item.selectedSellingUnit.unit_conversion_factor) : 1;
      return acc + (baseCost * item.quantity * factor);
    }, 0);
  }, [cart]);

  const addToCart = async (product: ProductMaster) => {
    const existingItem = cart.find((item: CartItem) => item.product.id === product.id);
    
    if (existingItem) {
      updateQuantity(product.id, 1);
      return;
    }

    const newItem: CartItem = { product, quantity: 1, loadingDetails: true };
    setCart([...cart, newItem]);
    toast.success(`${product.name} añadido`);

    try {
      const fullProduct = await queryClient.fetchQuery({
        ...v1ProductRetrieveOptions({ path: { id: product.id } }),
        retry: 2, // fetchQuery does not retry by default; phones drop requests
      });
      const sellingUnits = (fullProduct.selling_units || []) as SellingUnit[];
      const unitDetail = measurementUnits.find((u: MeasurementUnit) => u.id === fullProduct.measurement_unit);

      setCart(current => current.map(item => 
        item.product.id === product.id 
          ? { ...item, loadingDetails: false, sellingUnits, measurementUnitDetail: unitDetail }
          : item
      ));
    } catch {
      // Without the detail there are no units to choose from: say so.
      toast.error(`No se pudieron cargar las unidades de ${product.name}. Quítalo y agrégalo de nuevo.`);
      setCart(current => current.map(item => 
        item.product.id === product.id ? { ...item, loadingDetails: false } : item
      ));
    }
  };

  const removeFromCart = (productId: string) => {
    setCart(cart.filter((item: CartItem) => item.product.id !== productId));
  };

  const updateQuantity = (productId: string, delta: number) => {
    const item = cart.find((i: CartItem) => i.product.id === productId);
    if (!item) return;

    const baseStep = item.measurementUnitDetail?.decimals ? 0.1 : 1;
    const newQty = item.quantity + (delta * baseStep);

    if (newQty <= 0) {
      removeFromCart(productId);
    } else {
      setCart(cart.map((i: CartItem) => 
        i.product.id === productId ? { ...i, quantity: parseFloat(newQty.toFixed(3)) } : i
      ));
    }
  };

  const handleManualQuantityChange = (productId: string, value: string) => {
    const item = cart.find(i => i.product.id === productId);
    if (!item) return;

    let numValue = parseFloat(value);
    if (isNaN(numValue)) numValue = 0;
    if (!item.measurementUnitDetail?.decimals) numValue = Math.floor(numValue);

    setCart(cart.map(i => 
      i.product.id === productId ? { ...i, quantity: numValue } : i
    ));
  };

  const handleSelectSellingUnit = (productId: string, sellingUnitId: string) => {
    setCart(cart.map(item => {
      if (item.product.id !== productId) return item;
      const sellingUnit = item.sellingUnits?.find(u => u.id === sellingUnitId);
      return { ...item, selectedSellingUnit: sellingUnit };
    }));
  };

  const handlePriceChange = (productId: string, value: string) => {
    setCart(cart.map(i =>
      i.product.id === productId ? { ...i, customPrice: value } : i
    ));
  };

  const handleCheckout = async () => {
    if (!selectedBranch) {
      toast.error('Seleccione una sucursal');
      return;
    }
    if (!selectedProviderId) {
      toast.error('Seleccione un proveedor');
      return;
    }
    if (cart.length === 0) return;

    // Step 1: Update prices for items with custom prices
    const itemsWithCustomPrice = cart.filter(
      (item) => item.customPrice !== undefined && item.customPrice !== item.product.cost_price_usd
    );
    if (itemsWithCustomPrice.length > 0) {
      const results = await Promise.allSettled(
        itemsWithCustomPrice.map((item) =>
          v1ProductPartialUpdate({ path: { id: item.product.id }, body: { cost_price_usd: item.customPrice! } })
        )
      );
      const failed = results
        .map((r, i) => (r.status === 'rejected' ? itemsWithCustomPrice[i].product.name : null))
        .filter(Boolean) as string[];
      if (failed.length > 0) {
        toast.warning(`No se pudo actualizar el precio de: ${failed.join(', ')}`);
      }
      queryClient.invalidateQueries({ queryKey: v1ProductListQueryKey() });
    }

    // Step 2: Create account
    const payload: AccountRequestWritable = {
      branch: selectedBranch.id,
      provider: selectedProviderId,
      details: cart.map((item: CartItem) => {
        const factor = item.selectedSellingUnit ? parseFloat(item.selectedSellingUnit.unit_conversion_factor) : 1;
        return { product: item.product.id, quantity: item.quantity * factor };
      })
    };
    createAccountMutation.mutate({ body: payload });
  };

  const confirmClosePayment = () => {
    setIsConfirmCloseOpen(false);
    setIsPaymentModalOpen(false);
    setCreatedAccount(null);
  };

  return (
    <div className="flex flex-col h-full bg-gray-50 pb-24">
      {/* Header & Search */}
      <div className="sticky top-0 z-20 bg-white shadow-sm p-4 space-y-4">
        <div className="flex gap-2">
            <div className="flex-1 relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-gray-400" />
                <input
                    type="text"
                    placeholder="Buscar productos por nombre o SKU..."
                    className="w-full pl-10 pr-4 py-3 bg-gray-100 border-none rounded-2xl focus:ring-2 focus:ring-blue-500 transition-all text-sm"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                />
                {searchTerm && (
                    <button 
                        onClick={() => setSearchTerm('')}
                        className="absolute right-3 top-1/2 -translate-y-1/2 p-1 bg-gray-200 rounded-full"
                    >
                        <X className="h-3 w-3 text-gray-500" />
                    </button>
                )}
            </div>
            <button
                onClick={() => setIsProductModalOpen(true)}
                aria-label="Nuevo producto"
                className="p-3 bg-blue-50 text-blue-600 rounded-2xl active:scale-95 transition-all"
            >
                <PlusCircle className="h-6 w-6" />
            </button>
        </div>
      </div>

      {/* Main Content: Product List */}
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3">
        {visibleProducts.map(product => {
          const costPrice = parseFloat(product.cost_price_usd || '0');
          const inCart = cart.find(i => i.product.id === product.id);

          return (
            <div 
              key={product.id}
              className={cn(
                "bg-white p-4 rounded-2xl shadow-sm border border-gray-100 flex items-center justify-between transition-all active:scale-[0.98]",
                inCart && "border-blue-200 bg-blue-50/30"
              )}
            >
              <div className="flex-1 min-w-0 mr-4">
                <h3 className="font-bold text-gray-900 truncate">{product.name}</h3>
                {product.sku && <p className="text-[10px] text-gray-400 font-mono -mt-0.5 mb-0.5">SKU: {product.sku}</p>}
                <div className="flex items-center gap-2 mt-1">
                  <span className="text-gray-500 text-xs uppercase font-bold tracking-widest">Costo:</span>
                  <span className="text-blue-600 font-extrabold">${costPrice.toFixed(2)}</span>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {inCart ? (
                  <div className="flex items-center bg-white border border-blue-200 rounded-xl overflow-hidden shadow-sm">
                    <button 
                      onClick={() => updateQuantity(product.id, -1)}
                      className="p-2 hover:bg-gray-50 text-blue-600"
                    >
                      <Minus className="h-4 w-4" />
                    </button>
                    <span className="w-8 text-center text-sm font-bold text-gray-900">
                      {inCart.quantity}
                    </span>
                    <button 
                      onClick={() => updateQuantity(product.id, 1)}
                      className="p-2 hover:bg-gray-50 text-blue-600"
                    >
                      <Plus className="h-4 w-4" />
                    </button>
                  </div>
                ) : (
                  <button
                    onClick={() => addToCart(product)}
                    aria-label={`Agregar ${product.name}`}
                    className="p-3 bg-emerald-600 text-white rounded-xl shadow-md shadow-emerald-100 active:bg-emerald-700 transition-all"
                  >
                    <Plus className="h-5 w-5" />
                  </button>
                )}
              </div>
            </div>
          );
        })}

        {hasMore && <div ref={sentinelRef} data-testid="product-list-sentinel" aria-hidden="true" className="h-1" />}
        {filteredProducts.length === 0 && (
          <div className="pt-20 flex flex-col items-center text-gray-400">
            <Search className="h-12 w-12 mb-4 opacity-20" />
            <p className="text-sm">No se encontraron productos</p>
          </div>
        )}
      </div>

      {/* Floating Cart Button */}
      {cart.length > 0 && (
        <div className="fixed bottom-20 left-0 right-0 px-4 z-30 pointer-events-none">
          <button
            onClick={() => setIsCartOpen(true)}
            className="w-full bg-blue-600 text-white p-4 rounded-2xl shadow-xl shadow-blue-300 flex items-center justify-between pointer-events-auto active:scale-95 transition-all animate-in fade-in slide-in-from-bottom-4"
          >
            <div className="flex items-center gap-3">
              <div className="relative">
                <ShoppingCart className="h-6 w-6" />
                <span className="absolute -top-2 -right-2 bg-red-500 text-white text-[10px] font-bold w-5 h-5 rounded-full flex items-center justify-center border-2 border-blue-600">
                  {cart.length}
                </span>
              </div>
              <div className="text-left">
                <p className="text-xs font-medium text-blue-100">Revisar Compra</p>
                <p className="text-sm font-bold">${total.toFixed(2)}</p>
              </div>
            </div>
            <ArrowRight className="h-6 w-6" />
          </button>
        </div>
      )}

      {/* Cart Modal/Drawer */}
      <Modal
        isOpen={isCartOpen}
        onClose={() => setIsCartOpen(false)}
        title="Detalle de Compra"
      >
        <div className="flex flex-col">
          {/* No inner scroll: the modal itself scrolls. A capped height left the
              items a sliver on short phones and cut off the unit selector. */}
          {/* Provider Selection */}
          <div className="p-4 bg-gray-50 rounded-2xl mb-4">
             <div className="flex items-center gap-2 mb-2 text-xs font-bold text-gray-500 uppercase">
                <Truck className="h-3 w-3" />
                <span>Proveedor</span>
             </div>
             <div className="flex gap-2">
               {/* min-w-0: a select is otherwise as wide as its longest
                   option, and a long supplier name pushed it (and the
                   new-supplier button) out of the card. */}
               <select
                  value={selectedProviderId}
                  onChange={(e) => setSelectedProviderId(e.target.value)}
                  aria-label="Proveedor"
                  className="min-w-0 flex-1 truncate p-3 bg-white border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                >
                  <option value="">Seleccionar Proveedor</option>
                  {providers.map((p: Provider) => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </select>
                <button
                  onClick={() => setIsProviderModalOpen(true)}
                  aria-label="Nuevo proveedor"
                  className="shrink-0 p-3 bg-blue-50 text-blue-600 rounded-xl active:scale-95 transition-all"
                >
                  <UserPlus className="h-5 w-5" />
                </button>
             </div>
          </div>

          <div className="space-y-4">
            {cart.map(item => {
              const baseCost = parseFloat(item.customPrice ?? item.product.cost_price_usd ?? '0');
              const factor = item.selectedSellingUnit ? parseFloat(item.selectedSellingUnit.unit_conversion_factor) : 1;
              const finalCost = baseCost * factor;

              return (
                <div key={item.product.id} className="p-3 bg-white border border-gray-100 rounded-2xl space-y-3">
                  <div className="flex justify-between items-start">
                    <div className="flex-1 min-w-0">
                      <h4 className="font-bold text-gray-900 truncate">{item.product.name}</h4>
                      <div className="flex items-center gap-1 mt-0.5">
                        <span className="text-xs text-gray-400">$</span>
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          value={item.customPrice ?? item.product.cost_price_usd}
                          onChange={(e) => handlePriceChange(item.product.id, e.target.value)}
                          className="w-20 text-xs font-semibold text-gray-700 border-b border-gray-200 focus:border-blue-500 outline-none bg-transparent [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                          title="Precio unitario (se actualizará en el producto)"
                        />
                        {item.customPrice !== undefined && item.customPrice !== item.product.cost_price_usd && (
                          <span className="text-[10px] text-blue-500 font-bold" title="Precio modificado">✎</span>
                        )}
                        <span className="text-xs text-gray-400">x {item.quantity} {item.selectedSellingUnit?.name || item.measurementUnitDetail?.name || 'u'}</span>
                      </div>
                      <p className="text-xs font-semibold text-gray-700 mt-0.5">${finalCost.toFixed(2)} / unidad</p>
                    </div>
                    <button
                      onClick={() => removeFromCart(item.product.id)}
                      className="p-1.5 text-gray-400 hover:text-red-500"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="flex items-end justify-between gap-3">
                    {item.sellingUnits && item.sellingUnits.length > 0 && (
                      <label className="min-w-0 flex-1">
                        <span className="mb-1 flex items-center gap-1 text-xs font-medium text-gray-500">
                          <Layers className="h-3 w-3" />
                          Unidad de compra
                        </span>
                        <select
                          aria-label="Unidad de compra"
                          className="h-11 w-full truncate px-2 bg-white border border-gray-300 rounded-lg text-sm font-medium text-gray-900 focus:ring-2 focus:ring-blue-500 outline-none cursor-pointer"
                          value={item.selectedSellingUnit?.id || ''}
                          onChange={(e) => handleSelectSellingUnit(item.product.id, e.target.value)}
                        >
                          <option value="">{item.measurementUnitDetail?.name || 'Base'}</option>
                          {item.sellingUnits.map((u: SellingUnit) => (
                            <option key={u.id} value={u.id}>{u.name}</option>
                          ))}
                        </select>
                      </label>
                    )}

                    <div className="flex h-11 shrink-0 items-center bg-gray-50 rounded-xl overflow-hidden border border-gray-100">
                      <button onClick={() => updateQuantity(item.product.id, -1)} className="p-1.5 px-3">
                        <Minus className="h-3 w-3" />
                      </button>
                      <input 
                        type="number"
                        value={item.quantity}
                        onChange={(e) => handleManualQuantityChange(item.product.id, e.target.value)}
                        className="w-12 text-center text-xs font-bold bg-transparent outline-none"
                      />
                      <button onClick={() => updateQuantity(item.product.id, 1)} className="p-1.5 px-3">
                        <Plus className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="mt-6 pt-6 border-t space-y-3">
            <div className="flex justify-between items-center text-sm">
              <span className="text-gray-500 font-medium">Subtotal USD</span>
              <span className="font-bold text-gray-900">${total.toFixed(2)}</span>
            </div>
            
            {rates && (
              <div className="bg-blue-50 p-3 rounded-xl flex justify-between items-center">
                <div className="flex items-center gap-2">
                  <div className="bg-blue-100 p-1.5 rounded-lg">
                    <Info className="h-3.5 w-3.5 text-blue-600" />
                  </div>
                  <div>
                    <p className="text-[10px] text-blue-600 font-bold uppercase tracking-wider">Tasa BCV</p>
                    <p className="text-xs font-bold text-blue-900">{rates.bcv_rate} VES</p>
                  </div>
                </div>
                <div className="text-right">
                  <p className="text-[10px] text-blue-600 font-bold uppercase tracking-wider text-right">Total VES</p>
                  <p className="text-sm font-bold text-blue-900">
                    Bs. {(total * parseFloat(rates.bcv_rate)).toLocaleString('es-VE', { minimumFractionDigits: 2 })}
                  </p>
                </div>
              </div>
            )}

            <button
              onClick={handleCheckout}
              disabled={createAccountMutation.isPending || !selectedProviderId}
              className="w-full py-4 bg-blue-600 text-white font-bold rounded-2xl shadow-lg shadow-blue-100 flex items-center justify-center gap-2 active:bg-blue-700 transition-all disabled:opacity-50"
            >
              {createAccountMutation.isPending ? 'Procesando...' : (
                <>
                  <span>Registrar y Pagar</span>
                  <ChevronRight className="h-5 w-5" />
                </>
              )}
            </button>
          </div>
        </div>
      </Modal>

      {/* Payment Processing Modal */}
      <Modal
        isOpen={isPaymentModalOpen}
        onClose={() => setIsConfirmCloseOpen(true)}
        title="Registrar Pago"
      >
        {createdAccount && (
          <div className="space-y-4">
            <div className="bg-emerald-600 p-6 rounded-2xl text-white">
              <p className="text-[10px] font-bold uppercase tracking-widest opacity-80 mb-1">Monto a Pagar</p>
              <div className="flex justify-between items-end">
                <p className="text-4xl font-black">${parseFloat(createdAccount.total_amount_usd || '0').toFixed(2)}</p>
                <div className="text-right">
                   <p className="text-xs font-bold">Compra #{createdAccount.seq_number}</p>
                   <p className="text-[10px] opacity-80">{createdAccount.provider_name}</p>
                </div>
              </div>
            </div>

            <PaymentForm 
              type="account" 
              id={createdAccount.id} 
              pendingAmount={parseFloat(createdAccount.total_amount_usd || '0') - parseFloat(createdAccount.total_paid || '0')}
              onSuccess={() => {
                setIsPaymentModalOpen(false);
                setCreatedAccount(null);
                toast.success('¡Pago registrado con éxito!');
              }}
            />
            
            <button 
              onClick={() => setIsConfirmCloseOpen(true)}
              className="w-full py-3 text-sm text-gray-400 font-medium hover:text-gray-600 transition-colors"
            >
              Pagar después (Quedar a deber)
            </button>
          </div>
        )}
      </Modal>

      <Modal
        isOpen={isProductModalOpen}
        onClose={() => setIsProductModalOpen(false)}
        title="Crear Nuevo Producto"
      >
        <ProductForm 
          onSuccess={() => setIsProductModalOpen(false)} 
        />
      </Modal>

      <ActionConfirmationModal
        isOpen={isConfirmCloseOpen}
        onClose={() => setIsConfirmCloseOpen(false)}
        onConfirm={confirmClosePayment}
        title="¿Salir sin pagar?"
        description="La compra ha sido registrada pero el pago quedará pendiente."
        confirmText="Sí, salir"
        cancelText="Volver al pago"
        variant="warning"
      />

      <Modal
        isOpen={isProviderModalOpen}
        onClose={() => setIsProviderModalOpen(false)}
        title="Crear Nuevo Proveedor"
      >
        <ProviderForm 
          onSuccess={() => setIsProviderModalOpen(false)} 
        />
      </Modal>
    </div>
  );
}
