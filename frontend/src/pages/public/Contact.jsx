import { useState } from 'react';
import Button from '../../components/ui/Button';
import Input from '../../components/ui/Input';
import Select, { Textarea } from '../../components/ui/Select';
import {
  HiOutlineCreditCard,
  HiOutlineShieldCheck,
  HiOutlineCloudDownload,
  HiOutlineMail,
  HiOutlineClock,
} from 'react-icons/hi';
import toast from 'react-hot-toast';
import useAuthStore from '../../store/authStore';
import { apiPost } from '../../services/api';

const Contact = () => {
  const { user } = useAuthStore();
  const [form, setForm] = useState({
    topic: '',
    subject: '',
    description: '',
    email: user?.email || '',
  });
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setIsSubmitting(true);

    try {
      const data = await apiPost('/support/ticket', {
        topic: form.topic,
        subject: form.subject,
        description: form.description,
        email: form.email,
      });
      if (data.success) {
        toast.success('Support ticket submitted. Our team will respond via email.');
        setForm({ topic: '', subject: '', description: '', email: user?.email || '' });
      } else {
        toast.error('Failed to submit ticket. Please try again.');
      }
    } catch {
      toast.error('Failed to submit ticket. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const topics = [
    {
      icon: HiOutlineCreditCard,
      title: 'Payments & Refunds',
      desc: 'Razorpay checkout, order invoices, coupon validation, or refund requests.',
      value: 'Payments & Billing',
    },
    {
      icon: HiOutlineCloudDownload,
      title: 'Digital Delivery & Keys',
      desc: 'File download links, license key reveals, entitlement expiry, or bundle access.',
      value: 'Digital Delivery',
    },
    {
      icon: HiOutlineShieldCheck,
      title: 'Account & Security',
      desc: 'Firebase login troubleshooting, profile updates, or custom service inquiries.',
      value: 'Account & Security',
    },
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
      {/* Header */}
      <div className="pb-8 mb-8 border-b border-white/[0.08]">
        <p className="text-[11px] font-mono uppercase tracking-[0.12em] text-[#8B5CF6] mb-2">
          Customer Support
        </p>
        <h1 className="text-3xl sm:text-4xl font-bold text-[#F4F4F5] tracking-tight mb-3">
          Contact StreamKart Support
        </h1>
        <p className="text-sm sm:text-base text-[#A1A1AA] max-w-2xl">
          Submit a support ticket with your order ID or account email. Issues with digital delivery, Razorpay payments, or license activations are handled directly by our team.
        </p>
      </div>

      {/* Topic Selectors */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-10">
        {topics.map((topic) => {
          const Icon = topic.icon;
          const isSelected = form.topic === topic.value;
          return (
            <button
              key={topic.title}
              type="button"
              onClick={() => setForm((prev) => ({ ...prev, topic: topic.value }))}
              className={`text-left p-5 rounded-xl border transition-colors ${
                isSelected
                  ? 'bg-[#7C3AED]/10 border-[#7C3AED]/50'
                  : 'bg-[#16161A] border-white/[0.08] hover:border-white/[0.16]'
              }`}
            >
              <div className="w-9 h-9 rounded-lg bg-[#0F0F12] border border-white/[0.08] text-[#A78BFA] flex items-center justify-center mb-3">
                <Icon className="w-4 h-4" />
              </div>
              <h2 className="text-sm font-semibold text-[#F4F4F5] mb-1">{topic.title}</h2>
              <p className="text-xs text-[#A1A1AA] leading-relaxed">{topic.desc}</p>
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Form */}
        <div className="lg:col-span-8 bg-[#16161A] border border-white/[0.08] rounded-xl p-6 sm:p-8">
          <h2 className="text-lg font-semibold text-[#F4F4F5] mb-6">Submit a Ticket</h2>
          <form onSubmit={handleSubmit} className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Select
                label="Topic"
                value={form.topic}
                onChange={(e) => setForm({ ...form, topic: e.target.value })}
                required
              >
                <option value="">Select a topic</option>
                <option value="Payments & Billing">Payments &amp; Billing</option>
                <option value="Digital Delivery">Digital Delivery &amp; Licenses</option>
                <option value="Account & Security">Account &amp; Security</option>
                <option value="Custom Services">Freelancing / Custom Services</option>
                <option value="Technical Issue">Technical Issue</option>
                <option value="Other">Other</option>
              </Select>

              <Input
                label="Subject"
                placeholder="Order ID or short summary"
                value={form.subject}
                onChange={(e) => setForm({ ...form, subject: e.target.value })}
                required
              />
            </div>

            <Input
              type="email"
              label="Reply Email"
              placeholder="you@domain.com"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              required
            />

            <Textarea
              label="Description"
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              rows={5}
              placeholder="Include your Order ID, product name, and what happened..."
              required
            />

            <div className="flex justify-end pt-2">
              <Button type="submit" size="lg" loading={isSubmitting}>
                Submit Support Ticket
              </Button>
            </div>
          </form>
        </div>

        {/* Direct Info */}
        <aside className="lg:col-span-4 space-y-4">
          <div className="bg-[#16161A] border border-white/[0.08] rounded-xl p-6">
            <div className="w-9 h-9 rounded-lg bg-[#0F0F12] border border-white/[0.08] text-[#A78BFA] flex items-center justify-center mb-4">
              <HiOutlineMail className="w-4 h-4" />
            </div>
            <h3 className="text-sm font-semibold text-[#F4F4F5] mb-1">Direct Email</h3>
            <p className="text-xs text-[#A1A1AA] mb-3 leading-relaxed">
              Send billing or licensing inquiries directly to our support desk.
            </p>
            <a
              href="mailto:support@streamkart.in"
              className="text-xs font-mono text-[#A78BFA] hover:text-[#C4B5FD] transition-colors break-all"
            >
              support@streamkart.in
            </a>
          </div>

          <div className="bg-[#16161A] border border-white/[0.08] rounded-xl p-6">
            <div className="w-9 h-9 rounded-lg bg-[#0F0F12] border border-white/[0.08] text-[#10B981] flex items-center justify-center mb-4">
              <HiOutlineClock className="w-4 h-4" />
            </div>
            <h3 className="text-sm font-semibold text-[#F4F4F5] mb-1">Support Hours</h3>
            <p className="text-xs text-[#A1A1AA] leading-relaxed">
              Mon – Sat, 10:00 AM – 8:00 PM IST. Payment verification and order logs are monitored continuously.
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
};

export default Contact;
