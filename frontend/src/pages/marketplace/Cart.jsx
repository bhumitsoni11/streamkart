import { Link, useNavigate } from 'react-router-dom';
import { HiOutlineTrash, HiOutlineShoppingBag, HiArrowRight, HiMinus, HiPlus } from 'react-icons/hi';
import useCartStore from '../../store/cartStore';
import Button from '../../components/ui/Button';
import Badge from '../../components/ui/Badge';
import EmptyState from '../../components/ui/EmptyState';
import { MaskedReveal, ScrollReveal } from '../../components/motion/KineticMotion';
import { DELIVERY_TYPE_META, DURATION_OPTIONS_META, getCategoryLabel } from '../../utils/catalog';

const Cart = () => {
  const { items, removeItem, updateQuantity, getTotal, clearCart } = useCartStore();
  const navigate = useNavigate();

  const total = getTotal();
  const totalQuantity = items.reduce((sum, item) => sum + (item.quantity || 1), 0);

  if (items.length === 0) {
    return (
      <div className="min-h-[70vh] flex items-center justify-center px-4 py-16">
        <EmptyState
          icon={HiOutlineShoppingBag}
          title="Your cart is empty"
          description="Browse StreamKart digital tools, software licenses, and curated D2C bundles to add items here."
          action={
            <div className="flex flex-wrap items-center justify-center gap-3">
              <Link to="/products">
                <Button size="lg">Browse Products</Button>
              </Link>
              <Link to="/bundles">
                <Button variant="secondary" size="lg">View Bundles</Button>
              </Link>
            </div>
          }
          className="max-w-lg w-full"
        />
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 mb-8 border-b border-white/[0.08]">
        <div>
          <p className="text-[11px] font-mono uppercase tracking-[0.12em] text-[#71717A] mb-1.5">Checkout Queue</p>
          <MaskedReveal>
            <h1 className="text-2xl sm:text-3xl font-bold text-[#F4F4F5] tracking-tight">Shopping Cart</h1>
          </MaskedReveal>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-xs font-mono text-[#A1A1AA] tabular-nums">
            {totalQuantity} {totalQuantity === 1 ? 'item' : 'items'}
          </span>
          <button
            type="button"
            onClick={clearCart}
            className="text-xs font-medium text-[#71717A] hover:text-[#EF4444] transition-colors"
          >
            Clear cart
          </button>
        </div>
      </div>

      <ScrollReveal y={12} className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Cart Items */}
        <div className="lg:col-span-8 divide-y divide-white/[0.08] bg-[#16161A] border border-white/[0.08] rounded-xl overflow-hidden">
          {items.map((item) => {
            const isBundle = item.type === 'bundle' || item.bundlePrice !== undefined;
            const unitPrice = Number(item.price ?? item.bundlePrice ?? 0);
            const qty = item.quantity || 1;
            const durationMeta = item.selectedDuration ? DURATION_OPTIONS_META[item.selectedDuration] : null;
            const deliveryMeta = item.deliveryType ? DELIVERY_TYPE_META[item.deliveryType] : null;
            const lineKey = `${item._id}::${item.selectedDuration || 'default'}`;

            return (
              <div key={lineKey} className="p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center gap-5">
                <Link
                  to={isBundle ? `/bundles/${item._id}` : `/products/${item._id}`}
                  className="h-20 w-20 sm:h-24 sm:w-24 rounded-lg bg-[#0F0F12] border border-white/[0.08] flex items-center justify-center flex-shrink-0 overflow-hidden"
                >
                  {item.logo || item.thumbnail || item.images?.[0] ? (
                    <img
                      src={item.logo || item.thumbnail || item.images?.[0]}
                      alt={item.title}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span className="text-xl font-bold text-[#00C853] font-mono">
                      {item.title?.charAt(0)?.toUpperCase() || 'S'}
                    </span>
                  )}
                </Link>

                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 mb-1.5">
                    {isBundle ? (
                      <Badge variant="purple" size="sm">Bundle</Badge>
                    ) : (
                      <span className="text-[11px] font-mono uppercase tracking-[0.06em] text-[#71717A]">
                        {getCategoryLabel(item.category)}
                      </span>
                    )}
                    {durationMeta && (
                      <Badge variant="info" size="sm">{durationMeta.label}</Badge>
                    )}
                    {deliveryMeta && (
                      <Badge variant="neutral" size="sm">{deliveryMeta.shortLabel}</Badge>
                    )}
                  </div>

                  <Link
                    to={isBundle ? `/bundles/${item._id}` : `/products/${item._id}`}
                    className="text-base sm:text-lg font-semibold text-[#F4F4F5] hover:text-[#4ADE80] transition-colors line-clamp-1 block"
                  >
                    {item.title}
                  </Link>

                  <div className="flex items-center gap-4 mt-4">
                    <div className="inline-flex items-center border border-white/[0.1] rounded-lg bg-[#0F0F12]">
                      <button
                        type="button"
                        onClick={() => updateQuantity(item._id, qty - 1, item.selectedDuration)}
                        disabled={qty <= 1}
                        aria-label="Decrease quantity"
                        className="p-2 text-[#A1A1AA] hover:text-[#F4F4F5] disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                      >
                        <HiMinus className="w-3.5 h-3.5" />
                      </button>
                      <span className="px-3 text-xs font-mono font-semibold text-[#F4F4F5] tabular-nums min-w-[2.5rem] text-center border-x border-white/[0.08]">
                        {qty}
                      </span>
                      <button
                        type="button"
                        onClick={() => updateQuantity(item._id, qty + 1, item.selectedDuration)}
                        aria-label="Increase quantity"
                        className="p-2 text-[#A1A1AA] hover:text-[#F4F4F5] transition-colors"
                      >
                        <HiPlus className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => removeItem(item._id, item.selectedDuration)}
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-[#A1A1AA] hover:text-[#EF4444] transition-colors py-1.5 px-2 rounded-md hover:bg-[#EF4444]/10"
                      aria-label={`Remove ${item.title}`}
                    >
                      <HiOutlineTrash className="w-4 h-4" />
                      Remove
                    </button>
                  </div>
                </div>

                <div className="sm:text-right pt-3 sm:pt-0 border-t sm:border-t-0 border-white/[0.06] flex sm:block items-baseline justify-between">
                  <p className="text-lg font-bold text-[#F4F4F5] font-mono tabular-nums">
                    ₹{(unitPrice * qty).toLocaleString()}
                  </p>
                  {qty > 1 && (
                    <p className="text-xs text-[#71717A] font-mono tabular-nums mt-0.5">
                      ₹{unitPrice.toLocaleString()} each
                    </p>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Order Summary */}
        <aside className="lg:col-span-4 bg-[#16161A] border border-white/[0.08] rounded-xl p-6 sticky top-24">
          <h2 className="text-base font-semibold text-[#F4F4F5] pb-4 border-b border-white/[0.08]">
            Order Summary
          </h2>

          <div className="space-y-3 py-5 text-sm border-b border-white/[0.08]">
            <div className="flex justify-between">
              <span className="text-[#A1A1AA]">Subtotal ({totalQuantity} {totalQuantity === 1 ? 'item' : 'items'})</span>
              <span className="font-mono font-semibold text-[#F4F4F5] tabular-nums">
                ₹{total.toLocaleString()}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#A1A1AA]">Payment Gateway</span>
              <span className="text-xs font-medium text-[#A1A1AA]">Razorpay (INR)</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#A1A1AA]">Digital Fulfilment</span>
              <span className="text-xs font-medium text-[#10B981]">Server-verified activation</span>
            </div>
          </div>

          <div className="py-5 flex items-baseline justify-between">
            <span className="text-sm font-semibold text-[#F4F4F5]">Estimated Total</span>
            <span className="text-2xl font-bold text-[#F4F4F5] font-mono tabular-nums">
              ₹{total.toLocaleString()}
            </span>
          </div>

          <Button
            size="lg"
            className="w-full"
            onClick={() => navigate('/checkout')}
          >
            Proceed to Checkout <HiArrowRight className="w-4 h-4" />
          </Button>

          <div className="mt-4 text-center">
            <Link to="/products" className="text-xs font-medium text-[#A1A1AA] hover:text-[#F4F4F5] transition-colors">
              Continue browsing catalog
            </Link>
          </div>
        </aside>
      </ScrollReveal>
    </div>
  );
};

export default Cart;
