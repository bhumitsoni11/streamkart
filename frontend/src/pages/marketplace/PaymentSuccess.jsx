import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import PaymentSuccessAnimation from '../../components/ui/PaymentSuccessAnimation';
import { getRazorpayOrderStatus } from '../../services/payment.service';
import useCart from '../../hooks/useCart';

const PaymentSuccess = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { clearCart } = useCart();
  const orderIdsParam = searchParams.get('orders') || '';
  const primaryOrderId = orderIdsParam.split(',').filter(Boolean)[0];
  const [verifiedState, setVerifiedState] = useState(primaryOrderId ? 'checking' : 'pending');

  useEffect(() => {
    if (!primaryOrderId) {
      return undefined;
    }

    let active = true;

    getRazorpayOrderStatus(primaryOrderId)
      .then((res) => {
        if (!active) return;
        const paymentStatus = res?.data?.order?.paymentStatus;
        if (paymentStatus === 'payment_verified' || paymentStatus === 'paid' || paymentStatus === 'not_required') {
          clearCart();
          setVerifiedState('verified');
        } else {
          setVerifiedState('pending');
        }
      })
      .catch(() => {
        if (active) setVerifiedState('pending');
      });

    return () => {
      active = false;
    };
  }, [clearCart, primaryOrderId]);

  const handleComplete = () => {
    navigate('/dashboard/orders', { replace: true });
  };

  if (verifiedState === 'pending') {
    return (
      <div className="min-h-[80vh] flex items-center justify-center bg-gray-50 px-4">
        <div className="bg-white border border-[#E2E8F0] rounded-[24px] p-10 max-w-md w-full text-center shadow-sm">
          <h2 className="text-2xl font-bold text-[#0F172A] mb-3">Confirming Payment</h2>
          <p className="text-[#64748B] mb-6 leading-relaxed">
            Your order access activates only after server-side Razorpay verification completes. Check your orders dashboard for live status.
          </p>
          <Link
            to="/dashboard/orders"
            className="inline-flex items-center justify-center px-6 py-3 rounded-xl bg-[#5B4BFF] text-white font-bold text-sm"
          >
            View My Orders
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-[80vh] flex items-center justify-center bg-gray-50">
      <PaymentSuccessAnimation onComplete={handleComplete} />
    </div>
  );
};

export default PaymentSuccess;
