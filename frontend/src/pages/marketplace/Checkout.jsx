import { useState, useEffect } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import Button from '../../components/ui/Button';
import {
  HiShieldCheck,
  HiLockClosed,
  HiCreditCard,
  HiExclamationCircle,
  HiInformationCircle,
  HiTag,
  HiX,
} from 'react-icons/hi';
import useCart from '../../hooks/useCart';
import useAuthStore from '../../store/authStore';
import { getBuyerWallet } from '../../services/wallet.service';
import {
  createRazorpayOrder,
  loadRazorpayScript,
  reportRazorpayFailure,
  verifyRazorpayPayment,
} from '../../services/payment.service';
import api, { apiPost } from '../../services/api';
import toast from 'react-hot-toast';
import { DURATION_OPTIONS_META } from '../../utils/catalog';
import { MaskedReveal, ScrollReveal } from '../../components/motion/KineticMotion';

const getCartItemUnitPrice = (item) => {
  if (Array.isArray(item.purchaseOptions) && item.purchaseOptions.length > 0) {
    const matched =
      (item.selectedDuration &&
        item.purchaseOptions.find((o) => o.durationType === item.selectedDuration && o.enabled)) ||
      item.purchaseOptions.find((o) => o.enabled);
    if (matched) return Number(matched.price || 0);
  }
  return Number(item.price ?? item.bundlePrice ?? 0);
};

const Checkout = () => {
  const queryClient = useQueryClient();
  const [isProcessing, setIsProcessing] = useState(false);
  const [checkoutStatus, setCheckoutStatus] = useState('idle'); // idle | verifying | failed | cancelled
  const [paymentError, setPaymentError] = useState('');
  const [couponCodeInput, setCouponCodeInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState(null);
  const [isApplyingCoupon, setIsApplyingCoupon] = useState(false);

  const { items: cartItems, total: subtotal, clearCart } = useCart();
  const { user, isAuthenticated } = useAuthStore();
  const navigate = useNavigate();
  const location = useLocation();
  const bundleId = location.state?.bundleId;
  const selectedBundleDuration = location.state?.selectedDuration;

  useEffect(() => {
    if (!isAuthenticated) {
      toast.error('Please login to checkout');
      navigate('/login');
    }
  }, [isAuthenticated, navigate]);

  // Existing legacy wallet balance surfaced strictly for refund visibility (cannot be spent on checkout)
  const { data: walletData } = useQuery({
    queryKey: ['buyerWallet'],
    queryFn: async () => {
      const res = await getBuyerWallet();
      return res.data;
    },
    enabled: !!isAuthenticated,
  });

  const walletBalance = Number(walletData?.walletBalance || 0);

  const { data: bundle } = useQuery({
    queryKey: ['bundle', bundleId],
    queryFn: async () => {
      const res = await api.get(`/bundles/${bundleId}`);
      return res.data;
    },
    enabled: !!bundleId,
  });

  const bundleUnitPrice = bundle ? getCartItemUnitPrice({ ...bundle, selectedDuration: selectedBundleDuration }) : 0;
  const computedCartSubtotal =
    cartItems.length > 0
      ? cartItems.reduce((sum, item) => sum + getCartItemUnitPrice(item) * (item.quantity || 1), 0)
      : subtotal;

  const cartSubtotal = bundleId && bundle ? bundleUnitPrice : computedCartSubtotal;
  const currentSubtotal = appliedCoupon ? Number(appliedCoupon.finalAmount) : Number(cartSubtotal);
  const displayTotal = Math.max(0, Number(currentSubtotal.toFixed(2)));
  const isFreeOrder = displayTotal <= 0;

  const handleApplyCoupon = async (e) => {
    e.preventDefault();
    if (!couponCodeInput.trim()) return;
    try {
      setIsApplyingCoupon(true);
      const res = await apiPost('/coupons/validate', {
        couponCode: couponCodeInput,
        cartTotal: cartSubtotal,
      });
      setAppliedCoupon(res.data);
      toast.success('Coupon applied successfully!');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Invalid coupon');
      setAppliedCoupon(null);
    } finally {
      setIsApplyingCoupon(false);
    }
  };

  const removeCoupon = () => {
    setAppliedCoupon(null);
    setCouponCodeInput('');
  };

  const buildOrderPayload = () => {
    const couponCode = appliedCoupon?.code || undefined;
    if (bundleId) {
      return {
        bundleId,
        ...(selectedBundleDuration ? { selectedDuration: selectedBundleDuration } : {}),
        ...(couponCode ? { couponCode } : {}),
      };
    }

    return {
      items: cartItems.map((item) => {
        const isBundle = item.type === 'bundle' || item.bundlePrice !== undefined;
        const defaultDuration =
          item.selectedDuration ||
          item.purchaseOptions?.find((o) => o.enabled)?.durationType;

        return {
          type: isBundle ? 'bundle' : 'product',
          id: item._id,
          quantity: item.quantity || 1,
          ...(defaultDuration ? { selectedDuration: defaultDuration } : {}),
        };
      }),
      ...(couponCode ? { couponCode } : {}),
    };
  };

  const handleRazorpayCheckout = async () => {
    if (!bundleId && cartItems.length === 0) {
      toast.error('Your cart is empty');
      return;
    }

    setPaymentError('');
    setCheckoutStatus('idle');
    setIsProcessing(true);

    try {
      const orderRes = await createRazorpayOrder(buildOrderPayload());
      const orderData = orderRes.data;

      if (orderData.freeOrder) {
        clearCart();
        queryClient.invalidateQueries({ queryKey: ['orders'] });
        toast.success('Order confirmed and digital access activated!');
        navigate(`/payment/success?orders=${orderData.orderId}`, { replace: true });
        return;
      }

      const sdkLoaded = await loadRazorpayScript();
      if (!sdkLoaded || !window.Razorpay) {
        setIsProcessing(false);
        setCheckoutStatus('failed');
        setPaymentError('Unable to load Razorpay Checkout SDK. Please check your connection and try again.');
        toast.error('Unable to load Razorpay Checkout');
        return;
      }

      const options = {
        key: orderData.keyId,
        amount: orderData.amount,
        currency: orderData.currency || 'INR',
        name: 'StreamKart',
        description: bundle
          ? bundle.title
          : cartItems.length === 1
          ? cartItems[0].title
          : `StreamKart Order (${cartItems.length} items)`,
        order_id: orderData.razorpayOrderId,
        prefill: {
          name: orderData.prefill?.name || user?.name || '',
          email: orderData.prefill?.email || user?.email || '',
          contact: orderData.prefill?.contact || user?.phone || '',
        },
        theme: {
          color: '#00C853',
        },
        handler: async (rzpResponse) => {
          try {
            setCheckoutStatus('verifying');
            const verifyRes = await verifyRazorpayPayment({
              orderId: orderData.orderId,
              razorpayOrderId: rzpResponse.razorpay_order_id,
              razorpayPaymentId: rzpResponse.razorpay_payment_id,
              razorpaySignature: rzpResponse.razorpay_signature,
            });

            if (verifyRes?.success) {
              clearCart();
              queryClient.invalidateQueries({ queryKey: ['orders'] });
              toast.success('Payment verified! Your order is now active.');
              navigate(`/payment/success?orders=${orderData.orderId}`, { replace: true });
            } else {
              throw new Error('Payment verification did not succeed.');
            }
          } catch (verifyErr) {
            setCheckoutStatus('failed');
            const msg =
              verifyErr.response?.data?.message ||
              'Payment could not be verified. If charged, webhook reconciliation will update your order.';
            setPaymentError(msg);
            toast.error(msg);
          } finally {
            setIsProcessing(false);
          }
        },
        modal: {
          ondismiss: async () => {
            setIsProcessing(false);
            setCheckoutStatus('cancelled');
            try {
              await reportRazorpayFailure({
                orderId: orderData.orderId,
                razorpayOrderId: orderData.razorpayOrderId,
                outcome: 'cancelled',
              });
            } catch {
              // Non-blocking cancellation telemetry
            }
            toast('Payment cancelled. Your cart is still intact.');
          },
        },
      };

      const rzp = new window.Razorpay(options);
      rzp.on('payment.failed', async (failureEvent) => {
        setIsProcessing(false);
        setCheckoutStatus('failed');
        const reason =
          failureEvent?.error?.description ||
          failureEvent?.error?.reason ||
          'Payment failed in Razorpay Checkout.';
        setPaymentError(reason);

        try {
          await reportRazorpayFailure({
            orderId: orderData.orderId,
            razorpayOrderId: orderData.razorpayOrderId,
            outcome: 'failed',
            reason,
          });
        } catch {
          // Best-effort failure logging
        }
        toast.error(reason);
      });

      rzp.open();
    } catch (err) {
      setIsProcessing(false);
      setCheckoutStatus('failed');
      const msg = err.response?.data?.message || 'Unable to initiate Razorpay checkout.';
      setPaymentError(msg);
      toast.error(msg);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-6 mb-8 border-b border-white/[0.08]">
        <div>
          <p className="text-[11px] font-mono uppercase tracking-[0.12em] text-[#71717A] mb-1">
            Order Confirmation
          </p>
          <MaskedReveal>
            <h1 className="text-2xl font-bold text-[#F4F4F5] tracking-tight">Checkout</h1>
          </MaskedReveal>
        </div>
        <div className="flex items-center gap-4">
          <span className="inline-flex items-center gap-1.5 text-xs font-mono text-[#A1A1AA] bg-[#16161A] border border-white/[0.08] px-3 py-1.5 rounded-lg">
            <HiLockClosed className="w-3.5 h-3.5 text-[#00C853]" /> Secure Razorpay Checkout
          </span>
          <Link to="/cart" className="text-xs font-medium text-[#A1A1AA] hover:text-[#F4F4F5] transition-colors">
            Return to Cart
          </Link>
        </div>
      </div>

      <ScrollReveal y={10} className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left — Payment Method & Verification Notice */}
        <div className="lg:col-span-7 space-y-6">
          <div className="bg-[#16161A] border border-white/[0.08] rounded-xl p-6 sm:p-8">
            <div className="flex items-start justify-between gap-4 mb-6">
              <div>
                <span className="text-[11px] font-mono uppercase tracking-[0.12em] text-[#71717A] block mb-1">
                  Payment Gateway
                </span>
                <h2 className="text-xl font-semibold text-[#F4F4F5]">
                  Razorpay Standard Checkout
                </h2>
              </div>
              <div className="w-10 h-10 rounded-lg bg-[#00C853]/10 border border-[#00C853]/30 text-[#4ADE80] flex items-center justify-center shrink-0">
                <HiCreditCard className="w-5 h-5" />
              </div>
            </div>

            <div className="p-4 rounded-lg bg-[#0F0F12] border border-white/[0.08] mb-5 space-y-1.5">
              <p className="text-sm font-semibold text-[#F4F4F5]">
                Pay securely in INR via UPI, Cards, NetBanking, or Supported Wallets
              </p>
              <p className="text-xs text-[#A1A1AA] leading-relaxed">
                All item totals, coupon rules, and HMAC signatures are calculated and verified on StreamKart servers before unlocking digital files, license keys, or hosted access links.
              </p>
            </div>

            {walletBalance > 0 && (
              <div className="p-4 rounded-lg bg-[#3B82F6]/10 border border-[#3B82F6]/25 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs mb-5">
                <div className="flex items-start gap-2.5">
                  <HiInformationCircle className="w-4 h-4 text-[#60A5FA] flex-shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold text-[#F4F4F5]">
                      Existing Wallet Balance: ₹{walletBalance.toFixed(2)} (Refund Only)
                    </p>
                    <p className="mt-0.5 text-[#A1A1AA]">
                      Legacy wallet balances cannot be applied to new orders and are reserved for direct refund requests.
                    </p>
                  </div>
                </div>
                <Link
                  to="/dashboard/wallet"
                  className="px-3 py-1.5 bg-[#0F0F12] border border-white/[0.12] rounded-lg font-medium text-[#F4F4F5] hover:border-white/25 transition-colors flex-shrink-0 text-center"
                >
                  View Refund Ledger
                </Link>
              </div>
            )}

            {checkoutStatus === 'verifying' && (
              <div className="p-4 rounded-lg bg-[#00C853]/10 border border-[#00C853]/30 text-[#86EFAC] text-xs font-medium mb-4">
                Verifying your Razorpay payment signature and activating digital entitlements...
              </div>
            )}

            {checkoutStatus === 'cancelled' && (
              <div className="p-4 rounded-lg bg-[#F59E0B]/10 border border-[#F59E0B]/25 text-[#FCD34D] text-xs font-medium mb-4">
                Checkout was closed before payment completed. Your cart remains intact and you can retry safely.
              </div>
            )}

            {checkoutStatus === 'failed' && paymentError && (
              <div className="p-4 rounded-lg bg-[#EF4444]/10 border border-[#EF4444]/25 flex items-center gap-3 text-[#FCA5A5] text-xs font-medium mb-4">
                <HiExclamationCircle className="w-4 h-4 text-[#EF4444] flex-shrink-0" />
                <span>{paymentError}</span>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-5 pt-5 border-t border-white/[0.08] text-xs text-[#A1A1AA]">
              <span className="inline-flex items-center gap-1.5">
                <HiShieldCheck className="w-4 h-4 text-[#10B981]" /> Server-Verified Activation
              </span>
              <span className="inline-flex items-center gap-1.5">
                <HiLockClosed className="w-4 h-4 text-[#00C853]" /> Encrypted Gateway
              </span>
            </div>
          </div>
        </div>

        {/* Right — Order Summary */}
        <aside className="lg:col-span-5 bg-[#16161A] border border-white/[0.08] rounded-xl p-6 sm:p-7 sticky top-24">
          <h2 className="text-base font-semibold text-[#F4F4F5] pb-4 border-b border-white/[0.08]">
            Order Summary
          </h2>

          {cartItems.length === 0 && !bundleId ? (
            <p className="text-[#71717A] text-sm py-6 border-b border-white/[0.08]">Your cart is empty.</p>
          ) : (
            <div className="space-y-4 py-5 border-b border-white/[0.08]">
              {bundle ? (
                <div className="flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="h-11 w-11 rounded-lg bg-[#0F0F12] border border-white/[0.08] flex items-center justify-center overflow-hidden flex-shrink-0">
                      {bundle.thumbnail || bundle.images?.[0] ? (
                        <img src={bundle.thumbnail || bundle.images?.[0]} alt={bundle.title} className="w-full h-full object-cover" />
                      ) : (
                        <span className="text-[#00C853] font-bold text-sm font-mono">{bundle.title?.[0]}</span>
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="text-[#F4F4F5] font-medium text-sm truncate">{bundle.title}</p>
                      {selectedBundleDuration && (
                        <p className="text-xs text-[#71717A] font-mono">
                          {DURATION_OPTIONS_META[selectedBundleDuration]?.label || selectedBundleDuration.replace('_', ' ')}
                        </p>
                      )}
                    </div>
                  </div>
                  <span className="text-sm font-mono font-semibold text-[#F4F4F5] tabular-nums">
                    ₹{bundleUnitPrice.toLocaleString()}
                  </span>
                </div>
              ) : (
                cartItems.map((item) => (
                  <div key={`${item._id}-${item.selectedDuration || 'default'}`} className="flex items-center justify-between gap-4">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="h-11 w-11 rounded-lg bg-[#0F0F12] border border-white/[0.08] flex items-center justify-center overflow-hidden flex-shrink-0">
                        {item.logo || item.thumbnail || item.images?.[0] ? (
                          <img
                            src={item.logo || item.thumbnail || item.images?.[0]}
                            alt={item.title}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <span className="text-[#00C853] font-bold text-sm font-mono">{item.title?.[0]}</span>
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="text-[#F4F4F5] font-medium text-sm truncate">{item.title}</p>
                        <p className="text-xs text-[#71717A] font-mono">
                          Qty {item.quantity || 1}
                          {item.selectedDuration
                            ? ` • ${DURATION_OPTIONS_META[item.selectedDuration]?.label || item.selectedDuration.replace('_', ' ')}`
                            : ''}
                        </p>
                      </div>
                    </div>
                    <span className="text-sm font-mono font-semibold text-[#F4F4F5] tabular-nums">
                      ₹{(getCartItemUnitPrice(item) * (item.quantity || 1)).toLocaleString()}
                    </span>
                  </div>
                ))
              )}
            </div>
          )}

          {/* Coupon Form */}
          <div className="py-5 border-b border-white/[0.08]">
            {!appliedCoupon ? (
              <form onSubmit={handleApplyCoupon} className="flex gap-2">
                <input
                  placeholder="Promo / coupon code"
                  value={couponCodeInput}
                  onChange={(e) => setCouponCodeInput(e.target.value.toUpperCase())}
                  className="uppercase flex-1 px-3.5 py-2.5 bg-[#0F0F12] border border-white/[0.1] rounded-lg text-sm text-[#F4F4F5] placeholder-[#71717A] focus:outline-none focus:border-[#00C853] font-mono"
                />
                <Button
                  type="submit"
                  variant="secondary"
                  loading={isApplyingCoupon}
                  disabled={!couponCodeInput.trim()}
                >
                  Apply
                </Button>
              </form>
            ) : (
              <div className="px-3.5 py-2.5 bg-[#10B981]/10 border border-[#10B981]/25 rounded-lg flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <HiTag className="w-4 h-4 text-[#10B981] shrink-0" />
                  <span className="text-xs font-mono font-semibold text-[#6EE7B7] truncate">
                    {appliedCoupon.code} applied
                  </span>
                </div>
                <button
                  type="button"
                  onClick={removeCoupon}
                  className="text-xs text-[#FCA5A5] hover:text-[#EF4444] inline-flex items-center gap-1 font-medium"
                >
                  <HiX className="w-3.5 h-3.5" /> Remove
                </button>
              </div>
            )}
          </div>

          {/* Totals */}
          <div className="space-y-3 py-5 text-sm">
            <div className="flex justify-between text-[#A1A1AA]">
              <span>Subtotal</span>
              <span className="font-mono font-medium text-[#F4F4F5] tabular-nums">
                ₹{Number(cartSubtotal).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </span>
            </div>
            {appliedCoupon && (
              <div className="flex justify-between text-[#10B981]">
                <span>Discount ({appliedCoupon.code})</span>
                <span className="font-mono font-medium tabular-nums">
                  -₹{Number(appliedCoupon.discountAmount).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </span>
              </div>
            )}

            <div className="flex justify-between pt-4 border-t border-white/[0.08] items-baseline">
              <span className="text-[#F4F4F5] font-semibold">Total Payable</span>
              <div className="text-right">
                <p className="text-[#F4F4F5] font-bold text-2xl font-mono tabular-nums leading-none">
                  ₹{displayTotal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </p>
                <p className="text-[#71717A] text-[10px] font-mono uppercase tracking-[0.08em] mt-1">
                  {isFreeOrder ? '100% Coupon Applied' : 'INR via Razorpay'}
                </p>
              </div>
            </div>
          </div>

          <Button
            size="lg"
            className="w-full"
            onClick={handleRazorpayCheckout}
            disabled={isProcessing || (!bundleId && cartItems.length === 0)}
            loading={isProcessing}
          >
            {isFreeOrder
              ? 'Complete Free Order'
              : checkoutStatus === 'verifying'
              ? 'Verifying Payment...'
              : `Pay ₹${displayTotal.toFixed(2)} with Razorpay`}
          </Button>

          <p className="text-[11px] text-[#71717A] text-center leading-relaxed mt-3">
            Entitlements activate only after server-side Razorpay signature verification.
          </p>
        </aside>
      </ScrollReveal>
    </div>
  );
};

export default Checkout;
