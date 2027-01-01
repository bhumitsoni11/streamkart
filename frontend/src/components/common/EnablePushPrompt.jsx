import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { HiBell, HiX } from 'react-icons/hi';
import useAuthStore from '../../store/authStore';
import { requestNotificationPermission } from '../../firebase/messaging';
import toast from 'react-hot-toast';

const EnablePushPrompt = () => {
  const { isAuthenticated } = useAuthStore();
  const [isVisible, setIsVisible] = useState(false);
  const [isEnabling, setIsEnabling] = useState(false);

  useEffect(() => {
    if (!isAuthenticated) {
      return undefined;
    }

    // Check if Notification API is available in browser
    if (typeof window === 'undefined' || !('Notification' in window)) {
      return;
    }

    // If permission is already granted or denied, don't show the floating prompt
    if (Notification.permission !== 'default') {
      return;
    }

    // Check if user dismissed it in this session
    const dismissed = sessionStorage.getItem('streamkart_push_prompt_dismissed');
    if (dismissed) {
      return;
    }

    // Show prompt after a slight delay (3 seconds) for a smooth UX
    const timer = setTimeout(() => {
      setIsVisible(true);
    }, 3000);

    return () => clearTimeout(timer);
  }, [isAuthenticated]);

  const handleEnable = async () => {
    setIsEnabling(true);
    try {
      const result = await requestNotificationPermission();
      if (result.success) {
        toast.success('Push notifications enabled successfully! 🔔');
        setIsVisible(false);
      } else if (result.permission === 'denied') {
        toast.error('Notification permission was blocked in browser settings. Please allow notifications in your browser address bar.');
        setIsVisible(false);
      } else {
        toast.error(result.error || 'Could not register push token. Please check your network or VAPID key in .env');
        setIsVisible(false);
      }
    } catch (err) {
      toast.error(err?.message || 'Failed to enable notifications.');
      setIsVisible(false);
    } finally {
      setIsEnabling(false);
    }
  };

  const handleDismiss = () => {
    sessionStorage.setItem('streamkart_push_prompt_dismissed', 'true');
    setIsVisible(false);
  };

  if (!isAuthenticated || !isVisible) return null;

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: 12 }}
        transition={{ duration: 0.22 }}
        className="fixed bottom-6 right-6 z-50 max-w-sm w-full mx-4 sm:mx-0 bg-[#16161A] border border-white/[0.12] rounded-[14px] p-5 shadow-[0_12px_32px_rgba(0,0,0,0.3)] overflow-hidden"
      >
        <div className="flex items-start gap-3.5">
          <div className="w-10 h-10 rounded-[10px] bg-[#0F0F12] border border-white/[0.08] flex items-center justify-center text-[#4ADE80] shrink-0">
            <HiBell className="w-5 h-5" />
          </div>

          <div className="flex-1 min-w-0 pr-4">
            <span className="text-xs font-medium text-[#71717A] block mb-0.5">
              Device alerts
            </span>
            <h4 className="text-sm font-semibold text-[#F4F4F5] leading-snug">
              Enable browser notifications
            </h4>
            <p className="text-xs text-[#A1A1AA] mt-1 leading-relaxed">
              Receive real-time alerts for verified Razorpay orders, entitlement activations, and enquiry updates.
            </p>
          </div>

          <button
            type="button"
            onClick={handleDismiss}
            className="text-[#71717A] hover:text-[#F4F4F5] p-1 rounded-lg transition-colors cursor-pointer"
            aria-label="Dismiss"
          >
            <HiX className="w-4 h-4" />
          </button>
        </div>

        <div className="mt-4 pt-3.5 border-t border-white/[0.08] flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={handleDismiss}
            className="px-3 py-1.5 text-xs font-medium text-[#A1A1AA] hover:text-[#F4F4F5] hover:bg-[#1F1F26] rounded-[8px] transition-colors cursor-pointer"
          >
            Not now
          </button>
          <button
            type="button"
            onClick={handleEnable}
            disabled={isEnabling}
            className="px-3.5 py-1.5 bg-[#00C853] hover:bg-[#38B24F] text-[#050A06] text-xs font-semibold rounded-[8px] transition-colors cursor-pointer disabled:opacity-60"
          >
            {isEnabling ? 'Enabling...' : 'Enable'}
          </button>
        </div>
      </motion.div>
    </AnimatePresence>
  );
};

export default EnablePushPrompt;
