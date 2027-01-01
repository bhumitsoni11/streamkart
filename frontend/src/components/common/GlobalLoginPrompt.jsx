import { useState, useEffect, lazy, Suspense } from 'react';
import { useLocation } from 'react-router-dom';
import useAuthStore from '../../store/authStore';
import Modal from '../ui/Modal';

const Login = lazy(() => import('../../pages/auth/Login'));
const Register = lazy(() => import('../../pages/auth/Register'));

const GlobalLoginPrompt = () => {
  const { isAuthenticated } = useAuthStore();
  const [isOpen, setIsOpen] = useState(false);
  const [mode, setMode] = useState('login');
  const location = useLocation();

  const isAuthPage =
    location.pathname.startsWith('/login') ||
    location.pathname.startsWith('/register');

  useEffect(() => {
    if (isAuthenticated || isAuthPage) {
      return undefined;
    }

    const interval = setInterval(() => {
      setIsOpen(true);
    }, 3 * 60 * 1000);

    return () => clearInterval(interval);
  }, [isAuthenticated, isAuthPage]);

  if (isAuthenticated || isAuthPage) return null;

  return (
    <Modal isOpen={isOpen} onClose={() => setIsOpen(false)} title="" size="sm">
      <div className="space-y-6">
        <Suspense fallback={<div className="text-xs text-[#71717A] text-center py-6">Loading...</div>}>
          {mode === 'login' ? <Login /> : <Register />}
        </Suspense>

        <div className="flex justify-center pt-4 border-t border-white/[0.08]">
          <div className="inline-flex items-center bg-[#0F0F12] border border-white/[0.08] rounded-[8px] p-1">
            <button
              type="button"
              onClick={() => setMode('login')}
              className={`px-4 py-1.5 rounded-[6px] text-xs font-medium transition-colors ${
                mode === 'login' ? 'bg-[#1F1F26] text-[#F4F4F5]' : 'text-[#71717A] hover:text-[#A1A1AA]'
              }`}
            >
              Log in
            </button>
            <button
              type="button"
              onClick={() => setMode('register')}
              className={`px-4 py-1.5 rounded-[6px] text-xs font-medium transition-colors ${
                mode === 'register' ? 'bg-[#1F1F26] text-[#F4F4F5]' : 'text-[#71717A] hover:text-[#A1A1AA]'
              }`}
            >
              Sign up
            </button>
          </div>
        </div>
      </div>
    </Modal>
  );
};

export default GlobalLoginPrompt;
