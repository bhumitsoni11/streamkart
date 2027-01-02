import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { HiMail, HiRefresh } from 'react-icons/hi';
import { auth } from '../../firebase/config';
import { sendVerificationEmail, syncFirebaseSession } from '../../services/auth.service';
import Button from '../../components/ui/Button';
import toast from 'react-hot-toast';

const VerifyEmail = () => {
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();
  const user = auth?.currentUser;

  useEffect(() => {
    if (!user) {
      navigate('/login');
      return undefined;
    }

    const interval = setInterval(async () => {
      if (auth.currentUser) {
        await auth.currentUser.reload();
        if (auth.currentUser.emailVerified) {
          clearInterval(interval);
          await syncFirebaseSession(auth.currentUser, true);
          toast.success('Email verified');
          navigate('/dashboard/library', { replace: true });
        }
      }
    }, 3000);

    return () => clearInterval(interval);
  }, [user, navigate]);

  const handleResend = async () => {
    setLoading(true);
    try {
      await sendVerificationEmail();
      toast.success('Verification email sent');
    } catch (error) {
      toast.error(error.message || 'Failed to resend verification email');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="text-center space-y-5">
      <div className="h-12 w-12 rounded-[10px] bg-[#1F1F26] border border-white/10 flex items-center justify-center mx-auto text-[#4ADE80]">
        <HiMail className="w-5 h-5" />
      </div>

      <div>
        <h1 className="text-xl font-semibold text-[#F4F4F5]">Verify your email</h1>
        <p className="text-sm text-[#A1A1AA] mt-1.5 leading-relaxed">
          We sent a confirmation link to{' '}
          <span className="text-[#F4F4F5] font-medium">{user?.email || 'your inbox'}</span>.
        </p>
      </div>

      <div className="space-y-2.5">
        <Button onClick={handleResend} className="w-full" size="md" loading={loading}>
          <HiRefresh className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          <span>Resend verification link</span>
        </Button>
        <Link to="/" className="block">
          <Button variant="secondary" className="w-full" size="md">
            Return to store
          </Button>
        </Link>
      </div>
    </div>
  );
};

export default VerifyEmail;
