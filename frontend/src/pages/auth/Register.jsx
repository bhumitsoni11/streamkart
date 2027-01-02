import { useEffect, useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { HiUser, HiMail, HiLockClosed } from 'react-icons/hi';
import { FcGoogle } from 'react-icons/fc';
import { signUpWithEmail, signInWithGoogle } from '../../firebase/auth';
import { auth } from '../../firebase/config';
import { registerUser, syncFirebaseSession } from '../../services/auth.service';
import useAuthStore from '../../store/authStore';
import Button from '../../components/ui/Button';
import Input from '../../components/ui/Input';
import toast from 'react-hot-toast';

const Register = () => {
  const [name, setName] = useState('');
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

  const handleRegister = async (e) => {
    e.preventDefault();
    const strongPasswordRegex =
      /^(?=.*[A-Z])(?=.*\d)(?=.*[!@#$%^&*()_+={}[\]:;"'<>,.?/\\|`~-]).{8,}$/;
    if (!strongPasswordRegex.test(password)) {
      toast.error(
        'Password must be at least 8 characters with 1 uppercase letter, 1 digit, and 1 symbol.'
      );
      return;
    }
    setLoading(true);
    try {
      await signUpWithEmail(email, password, name);
      await registerUser({ name, email });
      toast.success('Account created. Check your inbox to verify your email.');
      navigate('/verify-email');
    } catch (error) {
      let errorMessage = 'Registration failed. Please try again.';
      if (error.code === 'auth/email-already-in-use') {
        errorMessage = 'This email is already registered. Please sign in instead.';
      } else if (error.code === 'auth/invalid-email') {
        errorMessage = 'Invalid email address format.';
      } else if (error.message) {
        errorMessage = error.message.replace('Firebase: ', '');
      }
      toast.error(errorMessage);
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
        toast.success('Account ready');
        navigate(redirectUrl, { replace: true });
      }
    } catch (error) {
      toast.error(error?.response?.data?.message || error.message || 'Google sign up failed');
    } finally {
      setGoogleLoading(false);
    }
  };

  return (
    <div className="w-full space-y-5">
      <div>
        <h1 className="text-xl font-semibold text-[#F4F4F5]">Create account</h1>
        <p className="text-xs text-[#A1A1AA] mt-1">
          Create a StreamKart account to purchase digital products and manage entitlements.
        </p>
      </div>

      <button
        type="button"
        onClick={handleGoogleLogin}
        disabled={googleLoading}
        className="w-full h-10 flex items-center justify-center gap-2.5 px-4 rounded-[8px] bg-[#1F1F26] hover:bg-[#272730] border border-white/10 text-sm font-medium text-[#F4F4F5] transition-colors disabled:opacity-50"
      >
        <FcGoogle className="w-4 h-4 flex-shrink-0" />
        <span>{googleLoading ? 'Connecting...' : 'Sign up with Google'}</span>
      </button>

      <div className="relative flex items-center">
        <div className="flex-1 border-t border-white/[0.08]" />
        <span className="px-3 text-xs text-[#71717A]">or register with email</span>
        <div className="flex-1 border-t border-white/[0.08]" />
      </div>

      <form onSubmit={handleRegister} className="space-y-4">
        <Input
          label="Full name"
          type="text"
          icon={HiUser}
          required
          placeholder="Your name"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />

        <Input
          label="Email address"
          type="email"
          icon={HiMail}
          required
          placeholder="you@domain.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />

        <Input
          label="Password"
          type="password"
          icon={HiLockClosed}
          required
          placeholder="Min 8 chars, uppercase, number, symbol"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />

        <Button type="submit" size="lg" className="w-full" loading={loading}>
          Create account
        </Button>
      </form>

      <p className="text-center text-xs text-[#A1A1AA]">
        Already have an account?{' '}
        <Link to="/login" className="text-[#4ADE80] font-medium hover:underline">
          Sign in
        </Link>
      </p>
    </div>
  );
};

export default Register;
