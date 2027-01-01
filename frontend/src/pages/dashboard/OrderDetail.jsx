import { useParams, Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc';
import { HiArrowLeft, HiArrowRight, HiExclamationCircle, HiShieldCheck } from 'react-icons/hi';
import Badge from '../../components/ui/Badge';
import Button from '../../components/ui/Button';
import { SkeletonBlock } from '../../components/ui/Skeleton';
import { MaskedReveal } from '../../components/motion/KineticMotion';
import { getRazorpayOrderStatus } from '../../services/payment.service';

dayjs.extend(utc);

const OrderDetail = () => {
  const { id } = useParams();

  const { data: res, isLoading, isError } = useQuery({
    queryKey: ['orderDetail', id],
    queryFn: async () => await getRazorpayOrderStatus(id),
    enabled: Boolean(id),
  });

  const order = res?.data?.order;
  const transaction = res?.data?.transaction;
  const entitlements = res?.data?.entitlements || [];

  if (isLoading) {
    return (
      <div className="space-y-4">
        <SkeletonBlock className="h-10 w-64" />
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <SkeletonBlock className="h-28 w-full" />
          <SkeletonBlock className="h-28 w-full" />
          <SkeletonBlock className="h-28 w-full" />
        </div>
        <SkeletonBlock className="h-48 w-full" />
      </div>
    );
  }

  if (isError || !order) {
    return (
      <div className="bg-[#EF4444]/10 border border-[#EF4444]/25 rounded-xl p-8 text-center space-y-4">
        <HiExclamationCircle className="w-8 h-8 text-[#EF4444] mx-auto" />
        <p className="text-[#F4F4F5] font-medium text-sm">Unable to load order details.</p>
        <Link to="/dashboard/orders">
          <Button variant="secondary" size="sm">Back to Orders</Button>
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <Link
        to="/dashboard/orders"
        className="inline-flex items-center gap-1.5 text-xs font-medium text-[#A1A1AA] hover:text-[#F4F4F5] transition-colors"
      >
        <HiArrowLeft className="w-3.5 h-3.5" /> Back to Orders
      </Link>

      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-white/[0.08]">
        <div>
          <p className="text-[11px] font-mono uppercase tracking-[0.12em] text-[#71717A] mb-1">
            Order Receipt
          </p>
          <MaskedReveal>
            <h1 className="text-2xl font-bold text-[#F4F4F5] font-mono tracking-tight">
              Order #{id?.slice(-8).toUpperCase()}
            </h1>
          </MaskedReveal>
          <p className="text-xs text-[#A1A1AA] font-mono mt-1">
            Placed {dayjs.utc(order.createdAt).format('MMM DD, YYYY HH:mm')} UTC
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Badge variant={order.paymentStatus === 'refunded' ? 'danger' : 'success'}>
            Payment: {order.paymentStatus}
          </Badge>
          <Badge variant="purple">Order: {order.orderStatus}</Badge>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-[#16161A] border border-white/[0.08] rounded-xl p-5 tabular-nums">
          <span className="text-[11px] font-mono uppercase tracking-[0.08em] text-[#71717A]">
            Amount Paid
          </span>
          <p className="text-2xl font-bold text-[#F4F4F5] font-mono mt-1.5">
            ₹{Number(order.amount || 0).toLocaleString()} {order.currency || 'INR'}
          </p>
          {order.refundedAmount > 0 && (
            <p className="text-xs text-[#FCA5A5] font-mono mt-1.5">
              Refunded: ₹{Number(order.refundedAmount).toLocaleString()} ({order.refundStatus})
            </p>
          )}
        </div>

        <div className="bg-[#16161A] border border-white/[0.08] rounded-xl p-5">
          <span className="text-[11px] font-mono uppercase tracking-[0.08em] text-[#71717A]">
            Payment Method
          </span>
          <p className="text-lg font-semibold text-[#F4F4F5] mt-1.5 uppercase font-mono">
            {order.paymentMethod || 'razorpay'}
          </p>
          {transaction?.providerPaymentId && (
            <p className="text-xs font-mono text-[#A1A1AA] mt-1.5 truncate">
              Ref: {transaction.providerPaymentId}
            </p>
          )}
        </div>

        <div className="bg-[#16161A] border border-white/[0.08] rounded-xl p-5 flex flex-col justify-between">
          <div>
            <span className="text-[11px] font-mono uppercase tracking-[0.08em] text-[#71717A]">
              Digital Deliverables
            </span>
            <p className="text-lg font-semibold text-[#F4F4F5] mt-1.5 font-mono">
              {entitlements.length} {entitlements.length === 1 ? 'Entitlement' : 'Entitlements'}
            </p>
          </div>
          <Link
            to="/dashboard/library"
            className="text-xs font-medium text-[#4ADE80] inline-flex items-center gap-1 mt-3 hover:text-[#86EFAC]"
          >
            Open Digital Library <HiArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>

      {/* Entitlements List */}
      <div className="bg-[#16161A] border border-white/[0.08] rounded-xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-white/[0.08]">
          <h2 className="text-sm font-semibold text-[#F4F4F5] flex items-center gap-2">
            <HiShieldCheck className="w-4 h-4 text-[#00C853]" /> Fulfilled Products
          </h2>
          <Link to="/dashboard/library">
            <Button size="sm" variant="secondary">Manage Downloads &amp; Keys</Button>
          </Link>
        </div>

        {entitlements.length === 0 ? (
          <p className="text-sm text-[#A1A1AA]">
            No digital entitlements activated for this order yet.
          </p>
        ) : (
          <div className="divide-y divide-white/[0.06]">
            {entitlements.map((ent) => (
              <div
                key={ent._id}
                className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div>
                  <p className="font-medium text-sm text-[#F4F4F5]">
                    {ent.product?.title || 'Digital Product'}
                  </p>
                  <p className="text-xs text-[#A1A1AA] font-mono mt-1">
                    Type: {ent.deliveryType} · Option: {ent.purchaseOption} · Expiry:{' '}
                    {ent.expiresAt
                      ? `${dayjs.utc(ent.expiresAt).format('MMM DD, YYYY')} UTC`
                      : 'Lifetime'}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  {ent.licenseDelivery?.key && (
                    <code className="px-2.5 py-1 rounded-lg bg-[#0F0F12] border border-white/[0.08] text-xs font-mono text-[#F4F4F5]">
                      {ent.licenseDelivery.key}
                    </code>
                  )}
                  <Badge variant={ent.status === 'active' ? 'success' : 'danger'}>
                    {ent.status}
                  </Badge>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default OrderDetail;
