import { useParams, Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc';
import { HiArrowRight, HiExclamationCircle, HiShieldCheck } from 'react-icons/hi';
import Badge from '../../components/ui/Badge';
import Button from '../../components/ui/Button';
import Spinner from '../../components/ui/Spinner';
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
      <div className="flex justify-center py-20">
        <Spinner size="lg" />
      </div>
    );
  }

  if (isError || !order) {
    return (
      <div className="bg-rose-50 border border-rose-200 rounded-[24px] p-10 text-center space-y-4">
        <HiExclamationCircle className="w-10 h-10 text-rose-500 mx-auto" />
        <p className="text-rose-900 font-bold">Unable to load order details.</p>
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
        className="text-[#5B4BFF] text-[14px] font-semibold hover:text-[#4F3FE8] inline-block transition-colors"
      >
        ← Back to Orders
      </Link>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-[28px] font-extrabold text-[#0F172A] tracking-tight">
            Order #{id?.slice(-8).toUpperCase()}
          </h1>
          <p className="text-sm text-[#64748B] mt-1">
            Placed {dayjs.utc(order.createdAt).format('MMM DD, YYYY HH:mm')} UTC
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Badge variant={order.paymentStatus === 'refunded' ? 'danger' : 'success'}>
            Payment: {order.paymentStatus}
          </Badge>
          <Badge variant="primary">Order: {order.orderStatus}</Badge>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <div className="bg-white border border-[#E2E8F0] rounded-[20px] p-6 tabular-nums">
          <span className="text-xs font-bold uppercase text-[#64748B]">Amount Paid</span>
          <p className="text-2xl font-extrabold text-[#0F172A] mt-1">
            ₹{Number(order.amount || 0).toLocaleString()} {order.currency || 'INR'}
          </p>
          {order.refundedAmount > 0 && (
            <p className="text-xs text-rose-600 font-semibold mt-1">
              Refunded: ₹{Number(order.refundedAmount).toLocaleString()} ({order.refundStatus})
            </p>
          )}
        </div>

        <div className="bg-white border border-[#E2E8F0] rounded-[20px] p-6">
          <span className="text-xs font-bold uppercase text-[#64748B]">Payment Method</span>
          <p className="text-lg font-bold text-[#0F172A] mt-1 uppercase">
            {order.paymentMethod || 'razorpay'}
          </p>
          {transaction?.providerPaymentId && (
            <p className="text-xs font-mono text-[#64748B] mt-1 truncate">
              Ref: {transaction.providerPaymentId}
            </p>
          )}
        </div>

        <div className="bg-white border border-[#E2E8F0] rounded-[20px] p-6 flex flex-col justify-between">
          <div>
            <span className="text-xs font-bold uppercase text-[#64748B]">Digital Deliverables</span>
            <p className="text-lg font-bold text-[#0F172A] mt-1">
              {entitlements.length} {entitlements.length === 1 ? 'Entitlement' : 'Entitlements'}
            </p>
          </div>
          <Link
            to="/dashboard/library"
            className="text-xs font-bold text-[#5B4BFF] inline-flex items-center gap-1 mt-3 hover:underline"
          >
            Open Digital Library <HiArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>

      {/* Entitlements List */}
      <div className="bg-white border border-[#E2E8F0] rounded-[24px] p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-[#0F172A] flex items-center gap-2">
            <HiShieldCheck className="w-5 h-5 text-[#5B4BFF]" /> Fulfilled Products
          </h2>
          <Link to="/dashboard/library">
            <Button size="sm" variant="secondary">Manage Downloads & Keys</Button>
          </Link>
        </div>

        {entitlements.length === 0 ? (
          <p className="text-sm text-[#64748B]">
            No digital entitlements activated for this order yet.
          </p>
        ) : (
          <div className="divide-y divide-[#F1F5F9]">
            {entitlements.map((ent) => (
              <div key={ent._id} className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <p className="font-bold text-[#0F172A]">{ent.product?.title || 'Digital Product'}</p>
                  <p className="text-xs text-[#64748B]">
                    Type: {ent.deliveryType} • Option: {ent.purchaseOption} • Expiry:{' '}
                    {ent.expiresAt ? `${dayjs.utc(ent.expiresAt).format('MMM DD, YYYY')} UTC` : 'Lifetime'}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  {ent.licenseDelivery?.key && (
                    <code className="px-2.5 py-1 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] text-xs font-mono font-bold text-[#0F172A]">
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
