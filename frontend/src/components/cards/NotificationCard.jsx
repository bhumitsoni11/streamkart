import { HiCreditCard, HiShoppingBag, HiBell, HiTag, HiClipboardList, HiInformationCircle } from 'react-icons/hi';

const getNotificationIcon = (type) => {
  switch (type) {
    case 'payment':
      return <HiCreditCard className="w-4 h-4 text-[#10B981]" />;
    case 'order':
      return <HiShoppingBag className="w-4 h-4 text-[#A78BFA]" />;
    case 'promotion':
      return <HiTag className="w-4 h-4 text-[#F59E0B]" />;
    case 'application':
      return <HiClipboardList className="w-4 h-4 text-[#60A5FA]" />;
    case 'system':
      return <HiBell className="w-4 h-4 text-[#60A5FA]" />;
    default:
      return <HiInformationCircle className="w-4 h-4 text-[#A1A1AA]" />;
  }
};

const typeColors = {
  order: 'bg-[#7C3AED]/10 border-[#7C3AED]/25',
  payment: 'bg-[#10B981]/10 border-[#10B981]/25',
  system: 'bg-[#3B82F6]/10 border-[#3B82F6]/25',
  promotion: 'bg-[#F59E0B]/10 border-[#F59E0B]/25',
  application: 'bg-[#3B82F6]/10 border-[#3B82F6]/25',
};

const NotificationCard = ({ notification, onMarkRead }) => {
  const formattedMessage = (notification?.message || '').replace(/\?(\d)/g, '₹$1');

  return (
    <div
      onClick={() => onMarkRead?.()}
      className={`flex items-start gap-3.5 p-4 rounded-xl border cursor-pointer transition-colors ${
        notification.isRead
          ? 'bg-[#16161A]/60 border-white/[0.06] opacity-70'
          : 'bg-[#16161A] border-[#7C3AED]/35 hover:border-[#8B5CF6]/50'
      }`}
    >
      <div
        className={`h-9 w-9 rounded-lg border flex items-center justify-center flex-shrink-0 ${
          typeColors[notification.type] || 'bg-[#0F0F12] border-white/[0.08]'
        }`}
      >
        {getNotificationIcon(notification.type)}
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center justify-between gap-2 mb-1">
          <h4 className={`text-sm font-semibold ${notification.isRead ? 'text-[#A1A1AA]' : 'text-[#F4F4F5]'}`}>
            {notification.title}
          </h4>
          {!notification.isRead && <span className="h-2 w-2 rounded-full bg-[#8B5CF6] shrink-0" />}
        </div>
        <p className="text-xs text-[#A1A1AA] leading-relaxed">{formattedMessage}</p>
        {notification.createdAt && (
          <p className="text-[11px] font-mono text-[#71717A] mt-2">
            {new Date(notification.createdAt).toLocaleString()}
          </p>
        )}
      </div>
    </div>
  );
};

export default NotificationCard;
