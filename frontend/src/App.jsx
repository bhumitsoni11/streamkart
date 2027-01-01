import { useEffect } from 'react';
import { QueryClient, QueryClientProvider, useQueryClient } from '@tanstack/react-query';
import { Toaster } from 'react-hot-toast';
import AppRouter from './routes/AppRouter';
import useAuth from './hooks/useAuth';
import { SocketProvider, useSocket } from './context/SocketContext';
import EnablePushPrompt from './components/common/EnablePushPrompt';
import { onForegroundMessage, requestNotificationPermission } from './firebase/messaging';
import useAuthStore from './store/authStore';
import useUiStore, { applyThemeToDocument } from './store/uiStore';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
      staleTime: 5 * 60 * 1000,
    },
  },
});

function AuthProvider({ children }) {
  useAuth();
  return children;
}

function NotificationListener({ children }) {
  const qc = useQueryClient();
  const { isAuthenticated } = useAuthStore();
  const { socket } = useSocket();

  useEffect(() => {
    if (
      isAuthenticated &&
      typeof window !== 'undefined' &&
      'Notification' in window &&
      Notification.permission === 'granted'
    ) {
      requestNotificationPermission().catch((err) => {
        console.warn('[FCM] Auto-register token error:', err);
      });
    }

    if (socket) {
      const handleNewNotification = (dbNotification) => {
        qc.invalidateQueries({ queryKey: ['notifications'] });
        qc.invalidateQueries({ queryKey: ['unreadCount'] });

        const title = dbNotification.title || 'StreamKart';
        const body = dbNotification.message || '';
        const actionUrl = dbNotification.actionUrl || '/notifications';

        if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
          if ('serviceWorker' in navigator) {
            navigator.serviceWorker.ready
              .then((reg) => {
                reg.showNotification(title, {
                  body,
                  icon: '/notification-icon.png',
                  badge: '/notification-icon.png',
                  tag: `sk_socket_${Date.now()}`,
                  requireInteraction: true,
                  renotify: true,
                  data: { actionUrl },
                });
              })
              .catch(() => {
                try {
                  new Notification(title, {
                    body,
                    icon: '/notification-icon.png',
                    requireInteraction: true,
                  });
                } catch {
                  // Ignore unsupported browser notification contexts
                }
              });
          }
        }
      };

      socket.on('new_notification', handleNewNotification);
      return () => {
        socket.off('new_notification', handleNewNotification);
      };
    }
  }, [qc, isAuthenticated, socket]);

  useEffect(() => {
    onForegroundMessage((payload) => {
      qc.invalidateQueries({ queryKey: ['notifications'] });
      qc.invalidateQueries({ queryKey: ['unreadCount'] });

      const type = payload.data?.type;
      if (type === 'NEW_ORDER' || type === 'ORDER_DELIVERED') {
        qc.invalidateQueries({ queryKey: ['myOrders'] });
        qc.invalidateQueries({ queryKey: ['orders'] });
        qc.invalidateQueries({ queryKey: ['myEntitlements'] });
      }
    });
  }, [qc]);

  return children;
}

function ThemeWatcher() {
  const theme = useUiStore((s) => s.theme);

  useEffect(() => {
    applyThemeToDocument(theme);
    if (theme !== 'system' || typeof window === 'undefined' || !window.matchMedia) {
      return undefined;
    }

    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    const handleChange = () => applyThemeToDocument('system');

    if (mediaQuery.addEventListener) {
      mediaQuery.addEventListener('change', handleChange);
      return () => mediaQuery.removeEventListener('change', handleChange);
    }
    mediaQuery.addListener(handleChange);
    return () => mediaQuery.removeListener(handleChange);
  }, [theme]);

  return null;
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeWatcher />
      <AuthProvider>
        <SocketProvider>
          <NotificationListener>
            <AppRouter />
            <EnablePushPrompt />
            <Toaster
              position="top-right"
              toastOptions={{
                duration: 4000,
                style: {
                  background: 'var(--sk-card)',
                  color: 'var(--sk-text)',
                  border: '1px solid var(--sk-border-strong)',
                  borderRadius: '10px',
                  boxShadow: '0 10px 30px rgba(0, 0, 0, 0.2)',
                  padding: '10px 14px',
                  fontSize: '13px',
                  fontWeight: 500,
                },
              }}
            />
          </NotificationListener>
        </SocketProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
}

export default App;
