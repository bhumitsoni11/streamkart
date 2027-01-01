import { useEffect, useMemo } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import Button from '../../components/ui/Button';
import { HiOutlineClock } from 'react-icons/hi';
import { getOrder } from '../../services/order.service';
import { apiGet } from '../../services/api';

const PaymentVerificationPending = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const stateOrderIds = useMemo(
    () => location.state?.orderIds || [],
    [location.state?.orderIds]
  );

  const { data: specificOrders } = useQuery({
    queryKey: ['paymentVerificationStatus', stateOrderIds],
    queryFn: async () => {
      if (stateOrderIds.length === 0) return null;
      const promises = stateOrderIds.map((id) => getOrder(id));
      const results = await Promise.all(promises);
      return results.map((r) => r?.data).filter(Boolean);
    },
    refetchInterval: 4000,
    enabled: stateOrderIds.length > 0,
  });

  const { data: userOrders } = useQuery({
    queryKey: ['checkActivePendingOrders'],
    queryFn: async () => {
      const res = await apiGet('/orders?limit=10');
      return Array.isArray(res) ? res : res?.data || [];
    },
    enabled: stateOrderIds.length === 0,
  });

  useEffect(() => {
    if (stateOrderIds.length > 0 && specificOrders && specificOrders.length > 0) {
      const allVerifiedOrCompleted = specificOrders.every(
        (order) =>
          order.paymentStatus === 'payment_verified' ||
          order.paymentStatus === 'paid' ||
          order.orderStatus === 'completed'
      );

      if (allVerifiedOrCompleted) {
        navigate('/dashboard/library', { replace: true });
      }
    }

    if (stateOrderIds.length === 0 && userOrders) {
      const hasAnyPending = userOrders.some(
        (order) =>
          order.paymentStatus === 'in_review' ||
          order.paymentStatus === 'pending_verification'
      );
      if (!hasAnyPending) {
        navigate('/dashboard/orders', { replace: true });
      }
    }
  }, [stateOrderIds, specificOrders, userOrders, navigate]);

  return (
    <div className="min-h-[75vh] flex items-center justify-center py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-md w-full text-center space-y-6 bg-[#16161A] p-8 rounded-xl border border-white/[0.08]">
        <div className="mx-auto w-14 h-14 rounded-lg bg-[#3B82F6]/10 border border-[#3B82F6]/25 flex items-center justify-center">
          <HiOutlineClock className="w-7 h-7 text-[#60A5FA]" />
        </div>

        <div>
          <h2 className="text-xl font-bold text-[#F4F4F5] mb-2">Payment Verification In Progress</h2>
          <p className="text-sm text-[#A1A1AA] leading-relaxed">
            Your payment is awaiting verification or webhook confirmation. Access to your purchased items will appear automatically in My Library once confirmed.
          </p>
        </div>

        <div className="space-y-2.5 pt-4 border-t border-white/[0.08]">
          <Button onClick={() => navigate('/dashboard/orders')} className="w-full">
            View My Orders
          </Button>
          <Button onClick={() => navigate('/')} variant="secondary" className="w-full">
            Return to Storefront
          </Button>
        </div>
      </div>
    </div>
  );
};

export default PaymentVerificationPending;
