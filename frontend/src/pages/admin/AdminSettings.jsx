import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { HiOutlineInformationCircle, HiOutlineCog, HiOutlineShieldCheck } from 'react-icons/hi';
import useAuthStore from '../../store/authStore';
import { getStorePaymentSettings } from '../../services/admin.service';
import Badge from '../../components/ui/Badge';
import Button from '../../components/ui/Button';

const AdminSettings = () => {
  const { user } = useAuthStore();

  const { data: settingsRes, isLoading } = useQuery({
    queryKey: ['storePaymentSettings'],
    queryFn: async () => await getStorePaymentSettings(),
  });

  const paymentSettings = settingsRes?.data || {};

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="pb-5 border-b border-white/[0.08]">
        <p className="text-[11px] font-mono uppercase tracking-[0.12em] text-[#8B5CF6] mb-1">
          Configuration
        </p>
        <h1 className="text-2xl sm:text-3xl font-bold text-[#F4F4F5] tracking-tight">
          Store Settings
        </h1>
        <p className="text-sm text-[#A1A1AA] mt-1">
          Business configuration, storage/payment integration readiness, and active administrator identity.
        </p>
      </div>

      <div className="p-4 rounded-xl bg-[#3B82F6]/10 border border-[#3B82F6]/25 flex items-start gap-3 text-xs text-[#BFDBFE]">
        <HiOutlineInformationCircle className="w-4 h-4 text-[#60A5FA] shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          Payment keys, R2 storage keys, and Firebase credentials are managed strictly via server environment variables for security. A writable store-metadata endpoint (`PUT /api/admin/settings`) is not currently implemented in backend.
        </p>
      </div>

      {/* Store Architecture Summary */}
      <section className="bg-[#16161A] border border-white/[0.08] rounded-xl p-6 space-y-4">
        <div className="flex items-center gap-2.5">
          <HiOutlineCog className="w-5 h-5 text-[#A78BFA]" />
          <h2 className="text-base font-semibold text-[#F4F4F5]">Platform Configuration</h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
          <div className="p-4 rounded-lg bg-[#0F0F12] border border-white/[0.08]">
            <span className="text-[#71717A] block mb-1">Business Model</span>
            <p className="text-sm font-medium text-[#F4F4F5]">Direct-to-Consumer (D2C)</p>
          </div>
          <div className="p-4 rounded-lg bg-[#0F0F12] border border-white/[0.08]">
            <span className="text-[#71717A] block mb-1">Checkout Gateway</span>
            <p className="text-sm font-medium text-[#F4F4F5]">Razorpay (INR)</p>
          </div>
          <div className="p-4 rounded-lg bg-[#0F0F12] border border-white/[0.08]">
            <span className="text-[#71717A] block mb-1">Digital Storage</span>
            <p className="text-sm font-medium text-[#F4F4F5]">Cloudflare R2 (Private Signed Links)</p>
          </div>
          <div className="p-4 rounded-lg bg-[#0F0F12] border border-white/[0.08]">
            <span className="text-[#71717A] block mb-1">Support Contact Route</span>
            <Link to="/contact" className="text-sm font-medium text-[#A78BFA] hover:underline">
              /contact (support@streamkart.in)
            </Link>
          </div>
        </div>
      </section>

      {/* Legacy Payment Settings (Read-only inspection) */}
      <section className="bg-[#16161A] border border-white/[0.08] rounded-xl p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-[#F4F4F5]">
            Backend Payment Metadata (`GET /api/payments/settings`)
          </h2>
          <Badge variant="neutral">Read Only</Badge>
        </div>

        {isLoading ? (
          <p className="text-xs text-[#71717A]">Loading backend configuration...</p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div className="p-4 rounded-lg bg-[#0F0F12] border border-white/[0.08]">
              <span className="text-[#71717A] block mb-1">Configured UPI ID</span>
              <code className="text-sm font-mono text-[#F4F4F5]">
                {paymentSettings.upiId || 'Not configured'}
              </code>
            </div>
            <div className="p-4 rounded-lg bg-[#0F0F12] border border-white/[0.08]">
              <span className="text-[#71717A] block mb-1">QR Reference</span>
              <span className="text-sm text-[#A1A1AA]">
                {paymentSettings.qrCodeUrl ? 'Present on server' : 'None'}
              </span>
            </div>
          </div>
        )}
      </section>

      {/* Active Admin Profile */}
      <section className="bg-[#16161A] border border-white/[0.08] rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-lg bg-[#7C3AED]/15 border border-[#7C3AED]/30 text-[#A78BFA] flex items-center justify-center">
            <HiOutlineShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <p className="text-sm font-semibold text-[#F4F4F5]">{user?.name || 'Administrator'}</p>
            <p className="text-xs text-[#A1A1AA] font-mono">
              {user?.email} · Role: {user?.role}
            </p>
          </div>
        </div>
        <Link to="/dashboard/profile">
          <Button variant="secondary" size="sm">Manage Personal Profile</Button>
        </Link>
      </section>
    </div>
  );
};

export default AdminSettings;
