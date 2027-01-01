import { useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { apiGet, apiPut } from '../../services/api';
import NotificationCard from '../../components/cards/NotificationCard';
import NotificationSettingsCard from '../../components/common/NotificationSettingsCard';
import Button from '../../components/ui/Button';
import EmptyState from '../../components/ui/EmptyState';
import { SkeletonBlock } from '../../components/ui/Skeleton';
import { HiOutlineBell, HiOutlineCheck } from 'react-icons/hi';
import toast from 'react-hot-toast';

const Notifications = () => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const { data: notifications = [], isLoading } = useQuery({
    queryKey: ['notifications', 'list'],
    queryFn: async () => {
      const res = await apiGet('/notifications?limit=50');
      return res.data || [];
    },
  });

  const handleMarkAllRead = async () => {
    try {
      await apiPut('/notifications/read-all');
      queryClient.setQueryData(['notifications', 'list'], (prev = []) =>
        prev.map((n) => ({ ...n, isRead: true }))
      );
      queryClient.invalidateQueries({ queryKey: ['unreadCount'] });
      toast.success('All notifications marked as read');
    } catch {
      toast.error('Failed to mark all as read');
    }
  };

  const handleNotificationClick = async (notification) => {
    if (!notification.isRead) {
      try {
        await apiPut(`/notifications/${notification._id}/read`);
        queryClient.setQueryData(['notifications', 'list'], (prev = []) =>
          prev.map((n) => (n._id === notification._id ? { ...n, isRead: true } : n))
        );
        queryClient.invalidateQueries({ queryKey: ['unreadCount'] });
      } catch (error) {
        console.error('Failed to mark as read', error);
      }
    }

    if (notification.actionUrl) {
      navigate(notification.actionUrl);
    }
  };

  if (isLoading) {
    return (
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-4">
        <SkeletonBlock className="h-8 w-48" />
        <SkeletonBlock className="h-20 w-full" />
        <SkeletonBlock className="h-20 w-full" />
        <SkeletonBlock className="h-20 w-full" />
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      <div className="flex flex-wrap items-center justify-between gap-4 pb-5 mb-6 border-b border-white/[0.08]">
        <div>
          <p className="text-[11px] font-mono uppercase tracking-[0.12em] text-[#71717A] mb-1">Inbox</p>
          <h1 className="text-2xl font-bold text-[#F4F4F5] tracking-tight">Notifications</h1>
        </div>
        {notifications.some((n) => !n.isRead) && (
          <Button variant="secondary" size="sm" onClick={handleMarkAllRead}>
            <HiOutlineCheck className="w-4 h-4" />
            Mark all read
          </Button>
        )}
      </div>

      {notifications.length === 0 ? (
        <EmptyState
          icon={HiOutlineBell}
          title="You're all caught up"
          description="Order updates, payment confirmations, and digital delivery alerts will appear here."
        />
      ) : (
        <div className="space-y-3">
          {notifications.map((notification) => (
            <NotificationCard
              key={notification._id}
              notification={notification}
              onMarkRead={() => handleNotificationClick(notification)}
            />
          ))}
        </div>
      )}

      <div className="mt-10">
        <NotificationSettingsCard />
      </div>
    </div>
  );
};

export default Notifications;
