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

  // Fetch existing wallet balance solely to surface refund-only notice (wallet cannot be spent on checkout)
  const { data: walletData } = useQuery({
    queryKey: ['buyerWallet'],
    queryFn: async () => {
      const res = await getBuyerWallet();
      return res.data;
    },
    enabled: !!isAuthenticated,
  });

  const walletBalance = Number(walletData?.walletBalance || 0);

  // Fetch Bundle info if direct bundle checkout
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
          color: '#5B4BFF',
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
      {/* Top Bar */}
      <div className="flex items-center justify-between mb-10 pb-5 border-b border-[#F1F5F9]">
        <Link to="/" className="text-[22px] font-extrabold text-[#0F172A] tracking-tight">
          <span className="text-[#5B4BFF]">Stream</span>Kart
        </Link>
        <div className="flex items-center gap-2 text-[#64748B] text-[13px] font-semibold tracking-wide uppercase">
          <HiLockClosed className="w-4 h-4 text-[#5B4BFF]" /> Secure Razorpay Checkout
        </div>
        <Link to="/cart" className="text-[14px] text-[#64748B] hover:text-[#0F172A] font-medium transition-colors">
          Return to Cart
        </Link>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
        {/* Left — Razorpay Payment Information */}
        <div className="lg:col-span-7 space-y-6">
          <div className="bg-white border border-[#E2E8F0] rounded-[24px] p-8 lg:p-10 shadow-sm relative overflow-hidden">
            <div className="flex items-start justify-between gap-4 mb-6">
              <div>
                <span className="text-[12px] font-bold text-[#64748B] uppercase tracking-wider block mb-1">
                  Payment Gateway
                </span>
                <h2 className="text-[24px] font-extrabold text-[#0F172A] tracking-[-0.02em]">
                  Razorpay Secure Checkout
                </h2>
              </div>
              <div className="w-12 h-12 rounded-[16px] bg-[#EEF2FF] text-[#5B4BFF] flex items-center justify-center">
                <HiCreditCard className="w-6 h-6" />
              </div>
            </div>

            <div className="p-6 rounded-[20px] bg-[#F8FAFC] border border-[#E2E8F0] mb-6 space-y-2">
              <p className="text-sm font-bold text-[#0F172A]">
                Pay securely in INR via UPI, Cards, NetBanking, or Supported Wallets
              </p>
              <p className="text-xs text-[#64748B] leading-relaxed">
                All order prices, discounts, and signatures are verified on StreamKart servers before unlocking digital files, license keys, or hosted links.
              </p>
            </div>

            {walletBalance > 0 && (
              <div className="p-4 rounded-[16px] bg-[#EFF6FF] border border-[#BFDBFE] flex items-start justify-between gap-4 text-[#1E3A8A] text-xs mb-6">
                <div className="flex items-start gap-2.5">
                  <HiInformationCircle className="w-5 h-5 text-[#2563EB] flex-shrink-0 mt-0.5" />
                  <div>
                    <p className="font-bold">
                      Existing Wallet Balance: ₹{walletBalance.toFixed(2)} (Refund Only)
                    </p>
                    <p className="mt-0.5 text-[#1E40AF]">
                      Legacy wallet balances cannot be used for new checkouts and are reserved for customer refunds.
                    </p>
                  </div>
                </div>
                <Link
                  to="/dashboard/wallet"
                  className="px-3 py-1.5 bg-white border border-[#93C5FD] rounded-lg font-bold text-[#1D4ED8] hover:bg-[#DBEAFE] flex-shrink-0"
                >
                  Request Refund
                </Link>
              </div>
            )}

            {checkoutStatus === 'verifying' && (
              <div className="p-4 rounded-[16px] bg-[#EEF2FF] border border-[#C7D2FE] text-[#3730A3] text-xs font-semibold">
                Verifying your Razorpay payment signature and activating entitlements...
              </div>
            )}

            {checkoutStatus === 'cancelled' && (
              <div className="p-4 rounded-[16px] bg-[#FFFBEB] border border-[#FDE68A] text-[#92400E] text-xs font-semibold">
                Checkout was dismissed before completion. You can click Pay Now to retry safely.
              </div>
            )}

            {checkoutStatus === 'failed' && paymentError && (
              <div className="p-4 rounded-[16px] bg-[#FEF2F2] border border-[#FECACA] flex items-center gap-3 text-[#991B1B] text-xs font-semibold">
                <HiExclamationCircle className="w-5 h-5 text-[#EF4444] flex-shrink-0" />
                <span>{paymentError}</span>
              </div>
            )}

            <div className="flex items-center gap-4 mt-8 pt-6 border-t border-[#F1F5F9] text-[12px] text-[#64748B] font-semibold uppercase tracking-wider">
              <span className="flex items-center gap-1.5">
                <HiShieldCheck className="w-4 h-4 text-[#22C55E]" /> Server-Verified Activation
              </span>
              <span className="flex items-center gap-1.5">
                <HiLockClosed className="w-4 h-4 text-[#5B4BFF]" /> 256-Bit Encrypted Gateway
              </span>
            </div>
          </div>
        </div>

        {/* Right — Order Summary & Action */}
        <div className="lg:col-span-5">
          <div className="bg-white border border-[#E2E8F0] rounded-[24px] p-8 lg:p-10 sticky top-24 shadow-[0_8px_30px_-4px_rgba(0,0,0,0.08)] relative overflow-hidden">
            <div className="absolute top-0 left-0 right-0 h-2 bg-gradient-to-r from-[#5B4BFF] to-[#7C3AED]" />
            <h2 className="text-[20px] font-bold text-[#0F172A] mb-6">Order Summary</h2>

            {cartItems.length === 0 && !bundleId ? (
              <p className="text-[#94A3B8] text-sm mb-6 pb-6 border-b border-[#F1F5F9]">Your cart is empty.</p>
            ) : (
              <div className="space-y-4 mb-6 pb-6 border-b border-[#F1F5F9]">
                {bundle ? (
                  <div className="flex items-center justify-between gap-4">
                    <div className="flex items-center gap-4 min-w-0">
                      <div className="h-12 w-12 rounded-[10px] bg-[#F8FAFC] border border-[#F1F5F9] flex items-center justify-center overflow-hidden flex-shrink-0">
                        <span className="text-[#94A3B8] font-extrabold text-xl">{bundle.title?.[0]}</span>
                      </div>
                      <div className="min-w-0">
                        <p className="text-[#0F172A] font-bold text-[14px] truncate">{bundle.title}</p>
                        {selectedBundleDuration && (
                          <p className="text-xs text-[#64748B] capitalize">
                            {selectedBundleDuration.replace('_', ' ')}
                          </p>
                        )}
                      </div>
                    </div>
                    <span className="text-sm font-bold text-[#0F172A]">₹{bundleUnitPrice.toLocaleString()}</span>
                  </div>
                ) : (
                  cartItems.map((item) => (
                    <div key={`${item._id}-${item.selectedDuration || 'default'}`} className="flex items-center justify-between gap-4">
                      <div className="flex items-center gap-4 min-w-0">
                        <div className="h-12 w-12 rounded-[10px] bg-[#F8FAFC] border border-[#F1F5F9] flex items-center justify-center overflow-hidden flex-shrink-0">
                          {item.logo || item.thumbnail ? (
                            <img
                              src={item.logo || item.thumbnail}
                              alt={item.title}
                              className="max-h-full max-w-full object-cover p-1.5"
                            />
                          ) : (
                            <span className="text-[#94A3B8] font-extrabold text-xl">{item.title?.[0]}</span>
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="text-[#0F172A] font-bold text-[14px] truncate">{item.title}</p>
                          <p className="text-xs text-[#64748B]">
                            Qty {item.quantity || 1}
                            {item.selectedDuration ? ` • ${item.selectedDuration.replace('_', ' ')}` : ''}
                          </p>
                        </div>
                      </div>
                      <span className="text-sm font-bold text-[#0F172A]">
                        ₹{(getCartItemUnitPrice(item) * (item.quantity || 1)).toLocaleString()}
                      </span>
                    </div>
                  ))
                )}
              </div>
            )}

            {/* Coupon UI */}
            <div className="mb-6 pb-6 border-b border-[#F1F5F9]">
              {!appliedCoupon ? (
                <form onSubmit={handleApplyCoupon} className="flex gap-2">
                  <input
                    placeholder="Have a coupon? Enter code"
                    value={couponCodeInput}
                    onChange={(e) => setCouponCodeInput(e.target.value.toUpperCase())}
                    className="uppercase flex-1 px-4 py-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#5B4BFF] text-[14px]"
                  />
                  <button
                    type="submit"
                    disabled={isApplyingCoupon}
                    className="bg-[#0F172A] hover:bg-[#1E293B] text-white px-5 py-3 rounded-xl font-bold text-xs transition-colors"
                  >
                    {isApplyingCoupon ? '...' : 'Apply'}
                  </button>
                </form>
              ) : (
                <div className="p-4 bg-green-50 border border-green-200 rounded-xl flex justify-between items-center">
                  <div>
                    <p className="text-sm font-semibold text-green-800 flex items-center gap-1">
                      <HiShieldCheck className="w-4 h-4" /> Coupon Applied
                    </p>
                    <p className="text-xs text-green-700 font-medium mt-0.5">{appliedCoupon.code}</p>
                  </div>
                  <button
                    onClick={removeCoupon}
                    className="text-sm text-red-500 hover:text-red-700 font-bold px-3 py-1.5 bg-red-50 rounded-lg"
                  >
                    Remove
                  </button>
                </div>
              )}
            </div>

            {/* Price Calculation (Authoritative server pricing in INR) */}
            <div className="space-y-3.5 text-[14px] mb-8">
              <div className="flex justify-between text-[#64748B]">
                <span>Subtotal</span>
                <span className="font-semibold text-[#0F172A]">
                  ₹{Number(cartSubtotal).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </span>
              </div>
              {appliedCoupon && (
                <div className="flex justify-between text-green-600 font-medium">
                  <span>Discount ({appliedCoupon.code})</span>
                  <span>
                    -₹{Number(appliedCoupon.discountAmount).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </span>
                </div>
              )}

              <div className="flex justify-between pt-5 border-t border-[#F1F5F9] items-baseline">
                <span className="text-[#0F172A] font-bold text-[16px]">Total Payable</span>
                <div className="text-right">
                  <p className="text-[#0F172A] font-extrabold text-[30px] tracking-[-0.02em] leading-none mb-1">
                    ₹{displayTotal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </p>
                  <p className="text-[#94A3B8] text-[10px] font-bold tracking-[0.08em]">
                    {isFreeOrder ? '100% COUPON APPLIED' : 'INR VIA RAZORPAY'}
                  </p>
                </div>
              </div>
            </div>

            <Button
              size="lg"
              className="w-full py-4 text-[15px] font-extrabold shadow-[0_4px_14px_rgba(91,75,255,0.4)]"
              onClick={handleRazorpayCheckout}
              disabled={isProcessing}
              loading={isProcessing}
            >
              {isFreeOrder
                ? 'Complete Free Order'
                : checkoutStatus === 'verifying'
                ? 'Verifying Payment...'
                : `Pay ₹${displayTotal.toFixed(2)} with Razorpay`}
            </Button>

            <p className="text-[12px] text-[#94A3B8] text-center leading-relaxed mt-4">
              Entitlements activate only after server-side Razorpay signature verification.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Checkout;
