import { useEffect, useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { HiMail, HiLockClosed } from 'react-icons/hi';
import { FcGoogle } from 'react-icons/fc';
import { signInWithEmail, signInWithGoogle } from '../../firebase/auth';
import { auth } from '../../firebase/config';
import { syncFirebaseSession } from '../../services/auth.service';
import useAuthStore from '../../store/authStore';
import Button from '../../components/ui/Button';
import Input from '../../components/ui/Input';
import toast from 'react-hot-toast';

const Login = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const { isAuthenticated, loading: authLoading } = useAuthStore();

  const searchParams = new URLSearchParams(location.search);
  const rawRedirect = searchParams.get('redirect');
  const redirectUrl =
    rawRedirect && rawRedirect.startsWith('/') && !rawRedirect.startsWith('//')
      ? rawRedirect
      : '/dashboard/library';

  useEffect(() => {
    if (!authLoading && isAuthenticated) {
      if (auth?.currentUser?.email && !auth.currentUser.emailVerified) {
        return;
      }
      navigate(redirectUrl, { replace: true });
    }
  }, [authLoading, isAuthenticated, navigate, redirectUrl]);

  const handleEmailLogin = async (e) => {
    e.preventDefault();
    if (!email || !password) {
      toast.error('Please enter your email and password');
      return;
    }
    setLoading(true);
    try {
      const user = await signInWithEmail(email, password);
      if (!user.emailVerified) {
        toast.error('Please verify your email before logging in');
        navigate('/verify-email', { replace: true });
        return;
      }
      await syncFirebaseSession(user);
      toast.success('Signed in');
      navigate(redirectUrl, { replace: true });
    } catch (error) {
      toast.error(error?.response?.data?.message || error.message || 'Sign in failed');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    if (googleLoading) return;
    setGoogleLoading(true);
    try {
      const user = await signInWithGoogle();
      if (user) {
        await syncFirebaseSession(user);
        toast.success('Signed in');
        navigate(redirectUrl, { replace: true });
      }
    } catch (error) {
      toast.error(error?.response?.data?.message || error.message || 'Google sign in failed');
    } finally {
      setGoogleLoading(false);
    }
  };

  return (
    <div className="w-full space-y-5">
      <div>
        <h1 className="text-xl font-semibold text-[#F4F4F5]">Sign in to StreamKart</h1>
        <p className="text-xs text-[#A1A1AA] mt-1">
          Access your purchased software, license keys, and order history.
        </p>
      </div>

      <button
        type="button"
        onClick={handleGoogleLogin}
        disabled={googleLoading}
        className="w-full h-10 flex items-center justify-center gap-2.5 px-4 rounded-[8px] bg-[#1F1F26] hover:bg-[#272730] border border-white/10 text-sm font-medium text-[#F4F4F5] transition-colors disabled:opacity-50"
      >
        <FcGoogle className="w-4 h-4 flex-shrink-0" />
        <span>{googleLoading ? 'Connecting...' : 'Continue with Google'}</span>
      </button>

      <div className="relative flex items-center">
        <div className="flex-1 border-t border-white/[0.08]" />
        <span className="px-3 text-xs text-[#71717A]">or continue with email</span>
        <div className="flex-1 border-t border-white/[0.08]" />
      </div>

      <form onSubmit={handleEmailLogin} className="space-y-4">
        <Input
          label="Email address"
          type="email"
          icon={HiMail}
          required
          placeholder="you@domain.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />

        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label className="text-[13px] font-medium text-[#A1A1AA]">Password</label>
            <Link to="/forgot-password" className="text-xs text-[#4ADE80] hover:underline">
              Forgot password?
            </Link>
          </div>
          <Input
            type="password"
            icon={HiLockClosed}
            required
            placeholder="Enter password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </div>

        <Button type="submit" size="lg" className="w-full" loading={loading}>
          Sign in
        </Button>
      </form>

      <div className="pt-2 flex flex-col gap-2 text-center text-xs text-[#A1A1AA]">
        <p>
          New to StreamKart?{' '}
          <Link to="/register" className="text-[#4ADE80] font-medium hover:underline">
            Create an account
          </Link>
        </p>
        <p>
          Prefer phone OTP?{' '}
          <Link to="/phone-login" className="text-[#F4F4F5] hover:underline">
            Sign in with phone
          </Link>
        </p>
      </div>
    </div>
  );
};

export default Login;
