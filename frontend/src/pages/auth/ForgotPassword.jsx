import { useState } from 'react';
import { Link } from 'react-router-dom';
import { HiMail } from 'react-icons/hi';
import { requestPasswordReset } from '../../services/auth.service';
import Button from '../../components/ui/Button';
import Input from '../../components/ui/Input';
import toast from 'react-hot-toast';

const ForgotPassword = () => {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!email) {
      toast.error('Email is required');
      return;
    }
    setLoading(true);
    try {
      await requestPasswordReset(email);
      setSent(true);
      toast.success('Reset link sent');
    } catch (error) {
      toast.error(error.message || 'Failed to send reset email');
    } finally {
      setLoading(false);
    }
  };

  if (sent) {
    return (
      <div className="text-center space-y-5">
        <div className="h-12 w-12 rounded-[10px] bg-[#1F1F26] border border-white/10 flex items-center justify-center mx-auto text-[#4ADE80]">
          <HiMail className="w-5 h-5" />
        </div>
        <div>
          <h1 className="text-xl font-semibold text-[#F4F4F5]">Check your inbox</h1>
          <p className="text-sm text-[#A1A1AA] mt-1.5">
            We sent a password reset link to <span className="text-[#F4F4F5] font-medium">{email}</span>.
          </p>
        </div>
        <Link to="/login" className="block">
          <Button variant="secondary" className="w-full">
            Back to sign in
          </Button>
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-semibold text-[#F4F4F5]">Reset password</h1>
        <p className="text-xs text-[#A1A1AA] mt-1">
          Enter your account email and we will send a password reset link.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <Input
          label="Email address"
          type="email"
          icon={HiMail}
          placeholder="you@domain.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />
        <Button type="submit" className="w-full" size="lg" loading={loading}>
          Send reset link
        </Button>
      </form>

      <p className="text-center text-xs text-[#A1A1AA]">
        <Link to="/login" className="text-[#4ADE80] hover:underline">
          ← Back to sign in
        </Link>
      </p>
    </div>
  );
};

export default ForgotPassword;
