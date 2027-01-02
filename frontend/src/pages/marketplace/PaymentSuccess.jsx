import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import PaymentSuccessAnimation from '../../components/ui/PaymentSuccessAnimation';
import { getRazorpayOrderStatus } from '../../services/payment.service';
import useCart from '../../hooks/useCart';
import Button from '../../components/ui/Button';
import { HiOutlineClock } from 'react-icons/hi';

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
    navigate('/dashboard/library', { replace: true });
  };

  if (verifiedState === 'pending' || verifiedState === 'checking') {
    return (
      <div className="min-h-[75vh] flex items-center justify-center px-4 py-12">
        <div className="bg-[#16161A] border border-white/[0.08] rounded-xl p-8 max-w-md w-full text-center">
          <div className="h-12 w-12 rounded-lg bg-[#00C853]/10 border border-[#00C853]/30 text-[#4ADE80] flex items-center justify-center mx-auto mb-5">
            <HiOutlineClock className="w-6 h-6" />
          </div>
          <h2 className="text-xl font-bold text-[#F4F4F5] mb-2">
            {verifiedState === 'checking' ? 'Confirming Payment Status' : 'Awaiting Server Verification'}
          </h2>
          <p className="text-sm text-[#A1A1AA] mb-6 leading-relaxed">
            Your order access activates only after server-side Razorpay verification completes. Check your orders dashboard for live updates.
          </p>
          <div className="flex flex-col sm:flex-row gap-3 justify-center">
            <Link to="/dashboard/orders" className="flex-1">
              <Button className="w-full">View My Orders</Button>
            </Link>
            <Link to="/dashboard/library" className="flex-1">
              <Button variant="secondary" className="w-full">My Library</Button>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-[75vh] flex items-center justify-center">
      <PaymentSuccessAnimation onComplete={handleComplete} />
    </div>
  );
};

export default PaymentSuccess;
