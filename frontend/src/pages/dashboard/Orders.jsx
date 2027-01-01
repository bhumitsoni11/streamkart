import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import OrderCard from '../../components/cards/OrderCard';
import ReviewModal from '../../components/ui/ReviewModal';
import EmptyState from '../../components/ui/EmptyState';
import Button from '../../components/ui/Button';
import { SkeletonBlock } from '../../components/ui/Skeleton';
import { MaskedReveal } from '../../components/motion/KineticMotion';
import { getMyOrders } from '../../services/order.service';
import { apiPost } from '../../services/api';
import { HiOutlineShoppingBag } from 'react-icons/hi';
import toast from 'react-hot-toast';

const Orders = () => {
  const queryClient = useQueryClient();
  const [reviewingOrder, setReviewingOrder] = useState(null);

  const { data: rawOrders = [], isLoading, isError } = useQuery({
    queryKey: ['myOrders'],
    queryFn: async () => {
      const response = await getMyOrders();
      return response.data || [];
    },
  });

  const orders = rawOrders.filter(
    (o) => o.paymentStatus && !['failed', 'payment_rejected', 'pending'].includes(o.paymentStatus)
  );

  const submitReview = async ({ rating, comment }) => {
    if (!rating) return toast.error('Please select a rating');
    try {
      const productId =
        typeof reviewingOrder.product === 'object'
          ? reviewingOrder.product?._id
          : reviewingOrder.product;
      if (!productId) return toast.error('Product no longer exists');
      await apiPost('/reviews', {
        productId,
        rating,
        comment,
      });
      toast.success('Review submitted successfully.');
      setReviewingOrder(null);
      queryClient.invalidateQueries({ queryKey: ['myOrders'] });
    } catch {
      toast.error('Failed to submit review');
    }
  };

  return (
    <div className="space-y-6">
      <div className="pb-5 border-b border-white/[0.08]">
        <p className="text-[11px] font-mono uppercase tracking-[0.12em] text-[#71717A] mb-1">
          Order History
        </p>
        <MaskedReveal>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#F4F4F5] tracking-tight">My Orders</h1>
        </MaskedReveal>
      </div>

      {isLoading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((n) => (
            <SkeletonBlock key={n} className="h-24 w-full" />
          ))}
        </div>
      ) : isError ? (
        <div className="bg-[#EF4444]/10 border border-[#EF4444]/25 text-[#FCA5A5] rounded-xl p-6 text-center text-sm">
          Failed to load orders. Please refresh and try again.
        </div>
      ) : orders.length === 0 ? (
        <EmptyState
          icon={HiOutlineShoppingBag}
          title="No orders yet"
          description="Completed Razorpay purchases will appear here with order references and fulfilment status."
          action={
            <Link to="/products">
              <Button size="md">Browse Storefront</Button>
            </Link>
          }
        />
      ) : (
        <div className="space-y-4">
          {orders.map((order) => (
            <OrderCard
              key={order._id}
              order={order}
              action={
                order.orderStatus === 'completed' && !order.isReviewed && order.product ? (
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => setReviewingOrder(order)}
                  >
                    Leave Review
                  </Button>
                ) : null
              }
            />
          ))}
        </div>
      )}

      <ReviewModal
        isOpen={!!reviewingOrder}
        onClose={() => setReviewingOrder(null)}
        onSubmit={submitReview}
        otherUserName={reviewingOrder?.product?.title || 'StreamKart'}
      />
    </div>
  );
};

export default Orders;
