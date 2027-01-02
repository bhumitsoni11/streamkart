import { useEffect, useState, useRef } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { HiPhone } from 'react-icons/hi';
import { setupRecaptcha, sendOTP, verifyOTP } from '../../firebase/auth';
import { auth } from '../../firebase/config';
import { syncFirebaseSession } from '../../services/auth.service';
import useAuthStore from '../../store/authStore';
import Button from '../../components/ui/Button';
import Input from '../../components/ui/Input';
import toast from 'react-hot-toast';

const PhoneLogin = () => {
  const [phone, setPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [step, setStep] = useState('phone');
  const [loading, setLoading] = useState(false);
  const confirmationRef = useRef(null);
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

  const handleSendOTP = async (e) => {
    e.preventDefault();
    if (!phone || phone.length < 10) {
      toast.error('Enter a valid phone number');
      return;
    }
    setLoading(true);
    try {
      const recaptcha = setupRecaptcha('recaptcha-container');
      const phoneNumber = phone.startsWith('+') ? phone : `+91${phone}`;
      const result = await sendOTP(phoneNumber, recaptcha);
      confirmationRef.current = result;
      setStep('otp');
      toast.success('Verification code sent');
    } catch (error) {
      toast.error(error.message || 'Failed to send verification code');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOTP = async (e) => {
    e.preventDefault();
    if (!otp || otp.length !== 6) {
      toast.error('Enter a valid 6-digit OTP');
      return;
    }
    setLoading(true);
    try {
      const user = await verifyOTP(confirmationRef.current, otp);
      await syncFirebaseSession(user);
      toast.success('Phone verified');
      navigate(redirectUrl, { replace: true });
    } catch (error) {
      toast.error(error?.response?.data?.message || error.message || 'Invalid verification code');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-semibold text-[#F4F4F5]">Phone sign in</h1>
        <p className="text-xs text-[#A1A1AA] mt-1">
          Authenticate with a one-time SMS verification code.
        </p>
      </div>

      {step === 'phone' ? (
        <form onSubmit={handleSendOTP} className="space-y-4">
          <Input
            label="Phone number"
            icon={HiPhone}
            placeholder="+91 9876543210"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            required
          />
          <div id="recaptcha-container" />
          <Button type="submit" className="w-full" size="lg" loading={loading}>
            Send verification code
          </Button>
        </form>
      ) : (
        <form onSubmit={handleVerifyOTP} className="space-y-4">
          <Input
            label="6-digit OTP"
            placeholder="000000"
            value={otp}
            onChange={(e) => setOtp(e.target.value)}
            maxLength={6}
            required
          />
          <Button type="submit" className="w-full" size="lg" loading={loading}>
            Verify and sign in
          </Button>
          <button
            type="button"
            onClick={() => setStep('phone')}
            className="text-xs text-[#4ADE80] hover:underline w-full text-center"
          >
            Change phone number
          </button>
        </form>
      )}

      <p className="text-center text-xs text-[#A1A1AA]">
        <Link to="/login" className="text-[#4ADE80] hover:underline">
          ← Back to sign in
        </Link>
      </p>
    </div>
  );
};

export default PhoneLogin;
