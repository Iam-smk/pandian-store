import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
  Search,
  Trash2,
  Plus,
  Minus,
  UserPlus,
  History,
  Printer,
  CheckCircle2,
  CreditCard,
  Banknote,
  Smartphone,
  BookOpen,
  ArrowLeft,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Badge } from '@/components/ui/Badge';
import { Modal } from '@/components/ui/Modal';
import { InvoiceReceiptModal } from '@/components/print/InvoiceReceiptModal';
import {
  searchProducts,
  fetchCategories,
} from '@/services/catalogService';
import {
  createPosSale,
  fetchRecentSales,
  fetchSaleById,
  quickCreateCustomer,
  searchCustomersForPos,
} from '@/services/posService';
import { useAuth } from '@/contexts/AuthContext';
import { useStoreSettings } from '@/contexts/StoreSettingsContext';
import { useLanguage } from '@/contexts/LanguageContext';
import { useToast } from '@/contexts/ToastContext';
import { formatINR, formatINRExact, roundMoney, roundQty } from '@/utils/currency';
import { filterAndRankProducts } from '@/utils/search';
import {
  formatCartQtySummary,
  getQuickQuantityPresets,
  getSubUnitCode,
  parseUnitQuantityInput,
  toSellingQuantity,
} from '@/utils/units';
import type { Category, Customer, ProductSearchItem, Sale, UnitCode } from '@/types/database';

interface PosCartLine {
  product: ProductSearchItem;
  quantity: number;
  inputUnit?: UnitCode;
}

export const PosBillingPage: React.FC = () => {
  const { hasPermission } = useAuth();
  const { settings } = useStoreSettings();
  const { t, language } = useLanguage();
  const { showToast } = useToast();

  const [allProducts, setAllProducts] = useState<ProductSearchItem[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [cart, setCart] = useState<PosCartLine[]>([]);
  const [shorthandInputs, setShorthandInputs] = useState<Record<string, string>>({});
  const [draftQtyInputs, setDraftQtyInputs] = useState<Record<string, string>>({});

  // Discount & Payment state
  const [discountAmount, setDiscountAmount] = useState<number>(0);
  const [discountReason, setDiscountReason] = useState('');
  const [paymentMode, setPaymentMode] = useState<'cash' | 'upi' | 'card' | 'credit' | 'split'>('cash');
  const [cashAmount, setCashAmount] = useState<number>(0);
  const [upiAmount, setUpiAmount] = useState<number>(0);
  const [cardAmount, setCardAmount] = useState<number>(0);
  const [creditAmount, setCreditAmount] = useState<number>(0);
  const [paymentRef, setPaymentRef] = useState('');

  // Customer selection (optional — collapsed by default for instant walk-in billing)
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
  const [showCustomerPicker, setShowCustomerPicker] = useState(false);
  const [customerSearch, setCustomerSearch] = useState('');
  const [customerResults, setCustomerResults] = useState<Customer[]>([]);
  const [newCustomerModal, setNewCustomerModal] = useState(false);
  const [newCustName, setNewCustName] = useState('');
  const [newCustPhone, setNewCustPhone] = useState('');
  const [newCustArea, setNewCustArea] = useState('Sivakasi');

  // Checkout & Invoice modals
  const [submitting, setSubmitting] = useState(false);
  const [idempotencyKey, setIdempotencyKey] = useState<string>(() => crypto.randomUUID());
  const [activeInvoice, setActiveInvoice] = useState<Sale | null>(null);
  const [invoiceModalOpen, setInvoiceModalOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [recentBills, setRecentBills] = useState<Sale[]>([]);

  const searchInputRef = useRef<HTMLInputElement>(null);

  const loadCatalog = useCallback(async () => {
    try {
      const [prods, cats] = await Promise.all([
        searchProducts({ query: '', onlineOnly: false, limit: 200 }),
        fetchCategories(false),
      ]);
      setAllProducts(prods.filter((p) => p.is_active));
      setCategories(cats.filter((c) => c.is_active));
    } catch (err) {
      showToast('Failed to load POS catalog', 'error', err instanceof Error ? err.message : undefined);
    }
  }, [showToast]);

  useEffect(() => {
    void loadCatalog();
    searchInputRef.current?.focus();
  }, [loadCatalog]);

  useEffect(() => {
    let active = true;
    searchCustomersForPos(customerSearch)
      .then((list) => {
        if (active) setCustomerResults(list);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [customerSearch]);

  const filteredProducts = useMemo(
    () => filterAndRankProducts(allProducts, searchQuery, selectedCategory),
    [allProducts, searchQuery, selectedCategory]
  );

  // Compute cart totals cleanly
  const subtotal = useMemo(
    () => roundMoney(cart.reduce((sum, line) => sum + line.product.selling_price * line.quantity, 0)),
    [cart]
  );

  const taxTotal = useMemo(() => {
    if (!settings.tax_enabled) return 0;
    return roundMoney(
      cart.reduce((sum, line) => {
        const lineSub = line.product.selling_price * line.quantity;
        return sum + (lineSub * (line.product.tax_rate || 0)) / 100;
      }, 0)
    );
  }, [cart, settings.tax_enabled]);

  const validDiscount = Math.min(Math.max(0, discountAmount), subtotal);
  const payableTotal = roundMoney(subtotal - validDiscount + taxTotal);

  const handleSinglePaidChange = (rawValue: number) => {
    const clamped = roundMoney(Math.min(Math.max(0, Number.isNaN(rawValue) ? 0 : rawValue), payableTotal));
    const debtRemainder = roundMoney(Math.max(0, payableTotal - clamped));
    if (paymentMode === 'cash') {
      setCashAmount(clamped);
      setUpiAmount(0);
      setCardAmount(0);
    } else if (paymentMode === 'upi') {
      setCashAmount(0);
      setUpiAmount(clamped);
      setCardAmount(0);
    } else if (paymentMode === 'card') {
      setCashAmount(0);
      setUpiAmount(0);
      setCardAmount(clamped);
    }
    setCreditAmount(debtRemainder);
  };

  const handleSplitCashUpiCardChange = (field: 'cash' | 'upi' | 'card', val: number) => {
    const clean = roundMoney(Math.max(0, Number.isNaN(val) ? 0 : val));
    const nextCash = field === 'cash' ? clean : cashAmount;
    const nextUpi = field === 'upi' ? clean : upiAmount;
    const nextCard = field === 'card' ? clean : cardAmount;
    setCashAmount(nextCash);
    setUpiAmount(nextUpi);
    setCardAmount(nextCard);
    setCreditAmount(roundMoney(Math.max(0, payableTotal - (nextCash + nextUpi + nextCard))));
  };

  // Sync single-payment amount automatically when mode or total changes
  useEffect(() => {
    if (paymentMode === 'cash') {
      setCashAmount(payableTotal);
      setUpiAmount(0);
      setCardAmount(0);
      setCreditAmount(0);
    } else if (paymentMode === 'upi') {
      setCashAmount(0);
      setUpiAmount(payableTotal);
      setCardAmount(0);
      setCreditAmount(0);
    } else if (paymentMode === 'card') {
      setCashAmount(0);
      setUpiAmount(0);
      setCardAmount(payableTotal);
      setCreditAmount(0);
    } else if (paymentMode === 'credit') {
      setCashAmount(0);
      setUpiAmount(0);
      setCardAmount(0);
      setCreditAmount(payableTotal);
    }
  }, [paymentMode, payableTotal]);

  const addProductToCart = (product: ProductSearchItem, customQty?: number) => {
    const defaultStep = customQty ?? (product.allow_decimal_qty ? 0.5 : 1);
    setCart((prev) => {
      const existing = prev.find((l) => l.product.id === product.id);
      if (existing) {
        return prev.map((l) =>
          l.product.id === product.id ? { ...l, quantity: roundQty(l.quantity + defaultStep) } : l
        );
      }
      return [...prev, { product, quantity: roundQty(defaultStep) }];
    });
  };

  const handleBarcodeEnter = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter') return;
    const trimmed = searchQuery.trim();
    if (!trimmed) return;
    const exactBarcode = allProducts.find(
      (p) => p.barcode?.toLowerCase() === trimmed.toLowerCase() || p.sku?.toLowerCase() === trimmed.toLowerCase()
    );
    if (exactBarcode) {
      addProductToCart(exactBarcode);
      setSearchQuery('');
      return;
    }
    if (filteredProducts.length === 1) {
      addProductToCart(filteredProducts[0]);
      setSearchQuery('');
    }
  };

  const updateLineQty = (productId: string, nextQty: number) => {
    const clean = roundQty(nextQty);
    if (clean <= 0) {
      setCart((prev) => prev.filter((l) => l.product.id !== productId));
      return;
    }
    setCart((prev) => prev.map((l) => (l.product.id === productId ? { ...l, quantity: clean } : l)));
  };

  const setLineInputUnit = (productId: string, unit: UnitCode) => {
    setDraftQtyInputs((prev) => {
      if (!(productId in prev)) return prev;
      const next = { ...prev };
      delete next[productId];
      return next;
    });
    setCart((prev) =>
      prev.map((l) => (l.product.id === productId ? { ...l, inputUnit: unit } : l))
    );
  };

  const applyShorthandQty = (line: PosCartLine) => {
    const raw = (shorthandInputs[line.product.id] ?? '').trim();
    if (!raw) return;
    const activeUnit = line.inputUnit ?? line.product.selling_unit_code;
    const parsed = parseUnitQuantityInput(raw, line.product.selling_unit_code, activeUnit);
    if (parsed === null) {
      showToast('Invalid weight/quantity', 'error', 'Try formats like 150g, 250g, 0.5kg, or 500ml.');
      return;
    }
    updateLineQty(line.product.id, parsed);
    setShorthandInputs((prev) => ({ ...prev, [line.product.id]: '' }));
  };

  const handleCreateCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCustName.trim()) return;
    try {
      const created = await quickCreateCustomer({
        full_name: newCustName,
        phone: newCustPhone.trim(),
        area: newCustArea,
      });
      setSelectedCustomer(created);
      setNewCustomerModal(false);
      setNewCustName('');
      setNewCustPhone('');
      showToast('Customer added & selected', 'success');
    } catch (err) {
      showToast('Could not create customer', 'error', err instanceof Error ? err.message : undefined);
    }
  };

  const handleCheckout = async () => {
    if (cart.length === 0 || submitting) return;

    const totalSplit = roundMoney(cashAmount + upiAmount + cardAmount + creditAmount);
    if (Math.abs(totalSplit - payableTotal) > 0.05) {
      showToast(
        'Payment mismatch',
        'error',
        `Entered amounts (${formatINRExact(totalSplit)}) do not match payable total (${formatINRExact(payableTotal)}).`
      );
      return;
    }

    if (creditAmount > 0 && !selectedCustomer) {
      showToast(t.pos.creditRequiresCustomer, 'error');
      return;
    }

    try {
      setSubmitting(true);
      const payments: Array<{ method: 'cash' | 'upi' | 'card'; amount: number; reference?: string }> = [];
      if (cashAmount > 0) payments.push({ method: 'cash', amount: roundMoney(cashAmount) });
      if (upiAmount > 0)
        payments.push({ method: 'upi', amount: roundMoney(upiAmount), reference: paymentRef });
      if (cardAmount > 0)
        payments.push({ method: 'card', amount: roundMoney(cardAmount), reference: paymentRef });

      const result = await createPosSale({
        idempotency_key: idempotencyKey,
        customer_id: selectedCustomer?.id ?? null,
        discount_amount: validDiscount,
        discount_reason: discountReason,
        credit_amount: roundMoney(creditAmount),
        items: cart.map((l) => ({ product_id: l.product.id, quantity: l.quantity })),
        payments,
      });

      const saleDetail = await fetchSaleById(result.sale_id);
      setActiveInvoice(saleDetail);
      setInvoiceModalOpen(true);

      // Reset cart & rotate idempotency key for next customer
      setCart([]);
      setDiscountAmount(0);
      setDiscountReason('');
      setPaymentRef('');
      setSelectedCustomer(null);
      setShowCustomerPicker(false);
      setPaymentMode('cash');
      setIdempotencyKey(crypto.randomUUID());
      void loadCatalog();
      showToast(
        `Bill ${result.invoice_number} completed!`,
        'success',
        `Total ${formatINRExact(result.total_amount)}`
      );
    } catch (err) {
      showToast('Billing failed', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setSubmitting(false);
    }
  };

  const openHistory = async () => {
    setHistoryOpen(true);
    try {
      const sales = await fetchRecentSales(30);
      setRecentBills(sales);
    } catch (err) {
      showToast('Failed to load previous bills', 'error', err instanceof Error ? err.message : undefined);
    }
  };

  const canDiscount = hasPermission('pos.apply_discount');

  return (
    <div className="min-h-screen bg-cream-100 flex flex-col">
      {/* Top POS Bar */}
      <header className="bg-brand-900 text-white px-4 py-2.5 flex items-center justify-between gap-3 no-print">
        <div className="flex items-center gap-3">
          <Link
            to="/admin"
            className="inline-flex items-center gap-1.5 rounded-xl bg-brand-800 hover:bg-brand-700 px-3 py-1.5 text-xs font-semibold"
          >
            <ArrowLeft className="w-4 h-4" />
            Dashboard
          </Link>
          <div>
            <h1 className="text-base font-extrabold tracking-tight">{t.pos.title}</h1>
            <p className="text-[11px] text-brand-200">{settings.store_name} • Sivakasi</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            icon={<History className="w-4 h-4" />}
            onClick={() => void openHistory()}
          >
            {t.pos.previousBills}
          </Button>
        </div>
      </header>

      {/* Main Split POS Layout */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-4 p-3 sm:p-4 max-w-[1600px] w-full mx-auto no-print">
        {/* LEFT PANE: Search & Product Grid */}
        <div className="lg:col-span-7 xl:col-span-8 flex flex-col gap-3 min-h-[70vh]">
          <div className="bg-white rounded-2xl border border-cream-300 p-3 shadow-soft space-y-3">
            <Input
              ref={searchInputRef}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={handleBarcodeEnter}
              placeholder={t.pos.searchItems}
              leftIcon={<Search className="w-4 h-4" />}
              aria-label="POS Product Search"
            />

            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-thin">
              <button
                type="button"
                onClick={() => setSelectedCategory(null)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors ${
                  selectedCategory === null
                    ? 'bg-brand-700 text-white'
                    : 'bg-cream-100 text-slate-700 hover:bg-cream-200'
                }`}
              >
                {t.common.all}
              </button>
              {categories.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCategory(cat.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors ${
                    selectedCategory === cat.id
                      ? 'bg-brand-700 text-white'
                      : 'bg-cream-100 text-slate-700 hover:bg-cream-200'
                  }`}
                >
                  {language === 'ta' && cat.name_ta ? cat.name_ta : cat.name_en}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-2.5 overflow-y-auto max-h-[calc(100vh-230px)] pr-1 scrollbar-thin">
            {filteredProducts.map((product) => {
              const availInSelling = toSellingQuantity(
                product.available_stock,
                product.unit_conversion_ratio
              );
              const isOut = product.track_inventory && product.available_stock <= 0 && !settings.allow_negative_stock;

              return (
                <button
                  key={product.id}
                  type="button"
                  disabled={isOut}
                  onClick={() => addProductToCart(product)}
                  className={`text-left rounded-2xl border p-3 transition-all bg-white hover:border-brand-500 hover:shadow-soft active:scale-[0.98] flex flex-col justify-between ${
                    isOut ? 'opacity-50 cursor-not-allowed border-slate-200' : 'border-cream-300'
                  }`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-1">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-brand-700 bg-brand-50 px-2 py-0.5 rounded-md">
                        {product.selling_unit_code}
                      </span>
                      <span
                        className={`text-[10px] font-semibold ${
                          product.available_stock <= product.min_stock_level
                            ? 'text-amber-700'
                            : 'text-slate-400'
                        }`}
                      >
                        Stock: {availInSelling} {product.selling_unit_code}
                      </span>
                    </div>
                    <h3 className="font-bold text-sm text-slate-900 mt-2 line-clamp-2">
                      {product.name_en}
                    </h3>
                    {product.name_ta && (
                      <p className="text-xs text-slate-500 font-tamil truncate mt-0.5">
                        {product.name_ta}
                      </p>
                    )}
                  </div>

                  <div className="mt-3 pt-2 border-t border-slate-100 flex items-baseline justify-between">
                    <span className="text-base font-extrabold text-brand-800">
                      {formatINR(product.selling_price)}
                    </span>
                    <span className="text-[11px] text-slate-400">/{product.selling_unit_code}</span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* RIGHT PANE: Cart, Customer, Totals & Payment */}
        <div className="lg:col-span-5 xl:col-span-4 bg-white rounded-2xl border border-cream-300 shadow-card flex flex-col max-h-[calc(100vh-92px)]">
          {/* Customer Picker (Optional — hidden unless attached or Udhar selected) */}
          <div className="px-3.5 py-2.5 border-b border-slate-100 bg-cream-50/70 rounded-t-2xl space-y-2">
            {selectedCustomer ? (
              <div className="flex items-center justify-between rounded-xl bg-brand-50 border border-brand-200 px-3 py-2 text-xs">
                <div>
                  <p className="font-bold text-brand-900">{selectedCustomer.full_name}</p>
                  {selectedCustomer.phone && (
                    <p className="text-brand-700">{selectedCustomer.phone}</p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedCustomer(null)}
                  className="text-xs font-semibold text-chili-600 hover:underline"
                >
                  Clear
                </button>
              </div>
            ) : showCustomerPicker || paymentMode === 'credit' || creditAmount > 0 ? (
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    {paymentMode === 'credit' || creditAmount > 0
                      ? 'Select Customer for Udhar'
                      : 'Customer (Optional)'}
                  </span>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => setNewCustomerModal(true)}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-brand-700 hover:underline"
                    >
                      <UserPlus className="w-3.5 h-3.5" />
                      {t.pos.quickAddCustomer}
                    </button>
                    {paymentMode !== 'credit' && creditAmount === 0 && (
                      <button
                        type="button"
                        onClick={() => setShowCustomerPicker(false)}
                        className="text-xs text-slate-400 hover:text-slate-700"
                      >
                        Hide
                      </button>
                    )}
                  </div>
                </div>
                <div className="relative">
                  <input
                    type="text"
                    value={customerSearch}
                    onChange={(e) => setCustomerSearch(e.target.value)}
                    placeholder="Search customer by name or phone..."
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs focus:border-brand-600 focus:outline-none"
                  />
                  {customerSearch.trim().length > 0 && customerResults.length > 0 && (
                    <div className="absolute z-20 mt-1 w-full rounded-xl bg-white border border-slate-200 shadow-lg max-h-40 overflow-y-auto">
                      {customerResults.map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => {
                            setSelectedCustomer(c);
                            setCustomerSearch('');
                          }}
                          className="w-full text-left px-3 py-2 text-xs hover:bg-brand-50 flex justify-between"
                        >
                          <span className="font-semibold">{c.full_name}</span>
                          {c.phone && <span className="text-slate-500">{c.phone}</span>}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-slate-600">
                  Walk-in Sale (No phone required)
                </span>
                <button
                  type="button"
                  onClick={() => setShowCustomerPicker(true)}
                  className="inline-flex items-center gap-1 font-semibold text-brand-700 hover:underline"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  Attach Customer
                </button>
              </div>
            )}
          </div>

          {/* Cart Items */}
          <div className="flex-1 overflow-y-auto p-3.5 space-y-2.5 scrollbar-thin">
            {cart.length === 0 ? (
              <div className="h-44 flex flex-col items-center justify-center text-center text-slate-400 text-sm px-4">
                <p>{t.pos.cartEmpty}</p>
              </div>
            ) : (
              cart.map((line) => {
                const presets = getQuickQuantityPresets(
                  line.product.selling_unit_code,
                  line.product.allow_decimal_qty
                );
                const subUnit = line.product.allow_decimal_qty
                  ? getSubUnitCode(line.product.selling_unit_code)
                  : null;
                const activeUnit = line.inputUnit ?? line.product.selling_unit_code;
                const isSubUnitActive =
                  subUnit !== null && activeUnit === subUnit;
                const displayInputQty = isSubUnitActive
                  ? roundQty(line.quantity * 1000)
                  : line.quantity;
                const step = isSubUnitActive
                  ? 50
                  : line.product.allow_decimal_qty
                    ? 0.25
                    : 1;
                const lineTotal = roundMoney(line.product.selling_price * line.quantity);

                return (
                  <div
                    key={line.product.id}
                    className="rounded-xl border border-slate-200 bg-cream-50/50 p-2.5 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-slate-900 truncate">
                          {line.product.name_en}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {formatINR(line.product.selling_price)} / {line.product.selling_unit_code}
                          {line.product.allow_decimal_qty && (
                            <span className="ml-1.5 font-semibold text-brand-800">
                              • {formatCartQtySummary(line.quantity, line.product.selling_unit_code)}
                            </span>
                          )}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-sm font-extrabold text-brand-900">
                          {formatINRExact(lineTotal)}
                        </span>
                        <button
                          type="button"
                          onClick={() => updateLineQty(line.product.id, 0)}
                          className="text-slate-400 hover:text-chili-600 p-1"
                          aria-label={`Remove ${line.product.name_en}`}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <div className="inline-flex items-center rounded-lg border border-slate-300 bg-white">
                          <button
                            type="button"
                            onClick={() => {
                              setDraftQtyInputs((prev) => {
                                if (!(line.product.id in prev)) return prev;
                                const next = { ...prev };
                                delete next[line.product.id];
                                return next;
                              });
                              updateLineQty(
                                line.product.id,
                                isSubUnitActive ? (displayInputQty - step) / 1000 : line.quantity - step
                              );
                            }}
                            className="p-1.5 hover:bg-slate-100 rounded-l-lg"
                            aria-label="Decrease quantity"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <input
                            type="text"
                            inputMode="decimal"
                            value={
                              draftQtyInputs[line.product.id] !== undefined
                                ? draftQtyInputs[line.product.id]
                                : String(displayInputQty)
                            }
                            onChange={(e) => {
                              const rawStr = e.target.value;
                              setDraftQtyInputs((prev) => ({
                                ...prev,
                                [line.product.id]: rawStr,
                              }));
                              const parsed = parseUnitQuantityInput(
                                rawStr,
                                line.product.selling_unit_code,
                                activeUnit
                              );
                              if (parsed !== null && parsed > 0) {
                                updateLineQty(line.product.id, parsed);
                              }
                            }}
                            onBlur={() =>
                              setDraftQtyInputs((prev) => {
                                if (!(line.product.id in prev)) return prev;
                                const next = { ...prev };
                                delete next[line.product.id];
                                return next;
                              })
                            }
                            className="w-16 text-center text-xs font-bold py-1 focus:outline-none"
                            aria-label={`Quantity for ${line.product.name_en}`}
                          />
                          <button
                            type="button"
                            onClick={() => {
                              setDraftQtyInputs((prev) => {
                                if (!(line.product.id in prev)) return prev;
                                const next = { ...prev };
                                delete next[line.product.id];
                                return next;
                              });
                              updateLineQty(
                                line.product.id,
                                isSubUnitActive ? (displayInputQty + step) / 1000 : line.quantity + step
                              );
                            }}
                            className="p-1.5 hover:bg-slate-100 rounded-r-lg"
                            aria-label="Increase quantity"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        {subUnit && (
                          <div
                            className="inline-flex rounded-lg border border-slate-300 bg-white overflow-hidden"
                            role="group"
                            aria-label={`Unit selector for ${line.product.name_en}`}
                          >
                            {[line.product.selling_unit_code, subUnit].map((u) => (
                              <button
                                key={u}
                                type="button"
                                onClick={() => setLineInputUnit(line.product.id, u)}
                                className={`px-2 py-1 text-[11px] font-bold transition-colors ${
                                  activeUnit === u
                                    ? 'bg-brand-700 text-white'
                                    : 'text-slate-600 hover:bg-cream-100'
                                }`}
                              >
                                {u}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>

                      {line.product.allow_decimal_qty && (
                        <div className="flex flex-wrap items-center gap-1">
                          {presets.slice(0, 6).map((p) => (
                            <button
                              key={p.label}
                              type="button"
                              onClick={() => updateLineQty(line.product.id, p.sellingQty)}
                              className={`px-2 py-0.5 rounded-md text-[10px] font-semibold border ${
                                line.quantity === p.sellingQty
                                  ? 'bg-brand-700 text-white border-brand-700'
                                  : 'bg-white text-slate-600 border-slate-200 hover:bg-cream-100'
                              }`}
                            >
                              {p.label}
                            </button>
                          ))}
                          <input
                            type="text"
                            value={shorthandInputs[line.product.id] ?? ''}
                            onChange={(e) =>
                              setShorthandInputs((prev) => ({
                                ...prev,
                                [line.product.id]: e.target.value,
                              }))
                            }
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                applyShorthandQty(line);
                              }
                            }}
                            onBlur={() => applyShorthandQty(line)}
                            placeholder={`e.g. 150${subUnit ?? line.product.selling_unit_code}`}
                            aria-label={`Type weight for ${line.product.name_en}`}
                            className="w-20 rounded-md border border-slate-300 bg-white px-1.5 py-0.5 text-[10px] font-semibold text-slate-800 placeholder:text-slate-400 focus:border-brand-600 focus:outline-none"
                          />
                        </div>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Totals & Payment */}
          <div className="p-3.5 border-t border-slate-200 bg-cream-50/80 rounded-b-2xl space-y-3">
            <div className="space-y-1 text-xs">
              <div className="flex justify-between text-slate-600">
                <span>{t.common.subtotal}</span>
                <span className="font-semibold">{formatINRExact(subtotal)}</span>
              </div>

              {canDiscount && (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-600">{t.common.discount} (₹)</span>
                  <input
                    type="number"
                    min="0"
                    max={subtotal}
                    step="1"
                    value={discountAmount || ''}
                    onChange={(e) => setDiscountAmount(Number(e.target.value) || 0)}
                    placeholder="0"
                    className="w-24 rounded-lg border border-slate-300 bg-white px-2 py-1 text-right text-xs font-semibold"
                    aria-label="Discount amount"
                  />
                </div>
              )}

              {settings.tax_enabled && taxTotal > 0 && (
                <div className="flex justify-between text-slate-600">
                  <span>{t.common.tax}</span>
                  <span>{formatINRExact(taxTotal)}</span>
                </div>
              )}

              <div className="flex justify-between items-baseline pt-2 border-t border-slate-200">
                <span className="text-sm font-bold text-slate-900">{t.common.netPayable}</span>
                <span className="text-2xl font-extrabold text-brand-800">
                  {formatINRExact(payableTotal)}
                </span>
              </div>
            </div>

            {/* Payment Mode Buttons */}
            <div className="grid grid-cols-5 gap-1.5">
              {(
                [
                  ['cash', t.pos.cash, <Banknote className="w-3.5 h-3.5" key="c" />],
                  ['upi', t.pos.upi, <Smartphone className="w-3.5 h-3.5" key="u" />],
                  ['card', t.pos.card, <CreditCard className="w-3.5 h-3.5" key="cd" />],
                  ['credit', 'Udhar', <BookOpen className="w-3.5 h-3.5" key="cr" />],
                  ['split', 'Split', null],
                ] as const
              ).map(([mode, label, icon]) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setPaymentMode(mode)}
                  className={`flex flex-col items-center justify-center py-2 px-1 rounded-xl border text-[11px] font-bold transition-colors ${
                    paymentMode === mode
                      ? 'bg-brand-700 text-white border-brand-700 shadow-sm'
                      : 'bg-white text-slate-700 border-slate-300 hover:bg-cream-100'
                  }`}
                >
                  {icon}
                  <span>{label}</span>
                </button>
              ))}
            </div>

            {(paymentMode === 'cash' || paymentMode === 'upi' || paymentMode === 'card') &&
              payableTotal > 0 && (
                <div className="rounded-xl bg-white border border-slate-200 p-2.5 space-y-2 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-700">Customer Paid Now (₹)</span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleSinglePaidChange(payableTotal)}
                        className="px-2 py-0.5 rounded-md bg-cream-100 hover:bg-cream-200 font-semibold text-slate-700"
                      >
                        Full
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSinglePaidChange(0)}
                        className="px-2 py-0.5 rounded-md bg-amber-100 hover:bg-amber-200 font-semibold text-amber-900"
                      >
                        ₹0 (All Debt)
                      </button>
                    </div>
                  </div>
                  <input
                    type="number"
                    min="0"
                    max={payableTotal}
                    step="1"
                    aria-label="Customer paid now"
                    value={
                      paymentMode === 'cash'
                        ? cashAmount
                        : paymentMode === 'upi'
                          ? upiAmount
                          : cardAmount
                    }
                    onChange={(e) => handleSinglePaidChange(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-bold text-sm text-slate-900"
                  />
                </div>
              )}

            {paymentMode === 'split' && (
              <div className="grid grid-cols-2 gap-2 p-2.5 rounded-xl bg-white border border-slate-200 text-xs">
                <label className="block">
                  <span className="text-slate-500">Cash (₹)</span>
                  <input
                    type="number"
                    min="0"
                    value={cashAmount}
                    onChange={(e) => handleSplitCashUpiCardChange('cash', Number(e.target.value))}
                    className="mt-0.5 w-full rounded-lg border border-slate-300 px-2 py-1 font-semibold"
                  />
                </label>
                <label className="block">
                  <span className="text-slate-500">UPI (₹)</span>
                  <input
                    type="number"
                    min="0"
                    value={upiAmount}
                    onChange={(e) => handleSplitCashUpiCardChange('upi', Number(e.target.value))}
                    className="mt-0.5 w-full rounded-lg border border-slate-300 px-2 py-1 font-semibold"
                  />
                </label>
                <label className="block">
                  <span className="text-slate-500">Card (₹)</span>
                  <input
                    type="number"
                    min="0"
                    value={cardAmount}
                    onChange={(e) => handleSplitCashUpiCardChange('card', Number(e.target.value))}
                    className="mt-0.5 w-full rounded-lg border border-slate-300 px-2 py-1 font-semibold"
                  />
                </label>
                <label className="block">
                  <span className="text-slate-500">Moves to Debt (₹)</span>
                  <input
                    type="number"
                    min="0"
                    value={creditAmount}
                    onChange={(e) => setCreditAmount(Number(e.target.value) || 0)}
                    className="mt-0.5 w-full rounded-lg border border-amber-300 bg-amber-50 px-2 py-1 font-bold text-amber-900"
                  />
                </label>
              </div>
            )}

            {creditAmount > 0 && (
              <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-950 flex items-center justify-between">
                <span className="font-semibold">Moves to Customer Debt (Udhar):</span>
                <span className="font-extrabold text-sm">{formatINRExact(creditAmount)}</span>
              </div>
            )}

            {(paymentMode === 'upi' || paymentMode === 'card') && (
              <input
                type="text"
                value={paymentRef}
                onChange={(e) => setPaymentRef(e.target.value)}
                placeholder="Optional UPI / Card reference number"
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs"
              />
            )}

            <Button
              variant="primary"
              size="lg"
              className="w-full text-base"
              disabled={cart.length === 0}
              loading={submitting}
              icon={<CheckCircle2 className="w-5 h-5" />}
              onClick={() => void handleCheckout()}
            >
              {t.pos.completeSale} ({formatINRExact(payableTotal)})
            </Button>
          </div>
        </div>
      </div>

      {/* Quick Create Customer Modal */}
      <Modal
        open={newCustomerModal}
        onClose={() => setNewCustomerModal(false)}
        title="Quick Add Customer"
        subtitle="Create a customer while billing"
        size="sm"
      >
        <form onSubmit={handleCreateCustomer} className="space-y-3">
          <Input
            label="Full Name"
            required
            value={newCustName}
            onChange={(e) => setNewCustName(e.target.value)}
            placeholder="e.g., Selvamani R."
          />
          <Input
            label="Mobile Number (Optional)"
            value={newCustPhone}
            onChange={(e) => setNewCustPhone(e.target.value)}
            placeholder="Optional 10-digit mobile number"
          />
          <Input
            label="Area (Sivakasi)"
            value={newCustArea}
            onChange={(e) => setNewCustArea(e.target.value)}
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setNewCustomerModal(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary">
              Save Customer
            </Button>
          </div>
        </form>
      </Modal>

      {/* Previous Bills / Reprint Modal */}
      <Modal
        open={historyOpen}
        onClose={() => setHistoryOpen(false)}
        title={t.pos.previousBills}
        subtitle="Select any completed bill to view or reprint"
        size="lg"
      >
        <div className="divide-y divide-slate-100">
          {recentBills.map((sale) => (
            <div key={sale.id} className="py-3 flex items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-bold text-sm text-slate-900">{sale.invoice_number}</span>
                  <Badge variant={sale.payment_status === 'paid' ? 'success' : 'warning'}>
                    {sale.payment_status}
                  </Badge>
                </div>
                <p className="text-xs text-slate-500">
                  {sale.customer?.full_name ?? 'Walk-in'} •{' '}
                  {new Date(sale.sale_date).toLocaleString('en-IN')}
                </p>
              </div>
              <div className="flex items-center gap-3">
                <span className="font-extrabold text-sm text-slate-900">
                  {formatINRExact(sale.total_amount)}
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  icon={<Printer className="w-3.5 h-3.5" />}
                  onClick={async () => {
                    const full = await fetchSaleById(sale.id);
                    setActiveInvoice(full);
                    setHistoryOpen(false);
                    setInvoiceModalOpen(true);
                  }}
                >
                  {t.pos.reprint}
                </Button>
              </div>
            </div>
          ))}
          {recentBills.length === 0 && (
            <p className="text-center text-sm text-slate-400 py-6">No bills found yet</p>
          )}
        </div>
      </Modal>

      {/* Invoice Print Preview */}
      <InvoiceReceiptModal
        open={invoiceModalOpen}
        onClose={() => setInvoiceModalOpen(false)}
        sale={activeInvoice}
      />
    </div>
  );
};
