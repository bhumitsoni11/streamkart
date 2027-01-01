import { Link } from 'react-router-dom';
import dayjs from 'dayjs';
import Badge from '../ui/Badge';
import { HiClipboardList } from 'react-icons/hi';

const OrderCard = ({ order, action }) => {
  const badgeVariant = {
    paid: 'success',
    payment_verified: 'success',
    not_required: 'success',
    pending: 'warning',
    pending_verification: 'warning',
    failed: 'danger',
    refunded: 'default',
  };

  const primaryTitle =
    order.product?.title ||
    order.bundle?.title ||
    order.items?.[0]?.titleSnapshot ||
    `Order #${order._id?.slice(-8).toUpperCase()}`;

  return (
    <Link to={`/dashboard/orders/${order._id}`} className="block">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 bg-[#16161A] border border-white/[0.08] rounded-[12px] hover:border-white/[0.16] hover:bg-[#19191F] transition-colors">
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="h-10 w-10 rounded-[8px] bg-[#1F1F26] border border-white/[0.08] flex items-center justify-center flex-shrink-0 text-[#A1A1AA]">
            <HiClipboardList className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-medium text-[#F4F4F5] truncate">{primaryTitle}</p>
            <p className="text-xs font-mono text-[#71717A] mt-0.5">
              #{order._id?.slice(-8).toUpperCase()} · {dayjs(order.createdAt).format('MMM DD, YYYY')}
            </p>
          </div>
        </div>

        <div className="flex items-center justify-between sm:justify-end gap-4 flex-shrink-0">
          <div className="text-left sm:text-right">
            <p className="text-sm font-semibold font-mono sk-tabular text-[#F4F4F5]">
              ₹{Number(order.amount || 0).toLocaleString('en-IN')}
            </p>
            <p className="text-[11px] text-[#71717A] uppercase">{order.paymentMethod || 'razorpay'}</p>
          </div>

          <div className="flex items-center gap-2">
            <Badge variant={badgeVariant[order.paymentStatus] || 'default'}>
              {order.paymentStatus}
            </Badge>
            {action && <div onClick={(e) => e.preventDefault()}>{action}</div>}
          </div>
        </div>
      </div>
    </Link>
  );
};

export default OrderCard;
