import { Link } from 'react-router-dom';
import { HiOutlineBriefcase, HiOutlineCode, HiOutlineInformationCircle, HiArrowRight } from 'react-icons/hi';
import { PLANNED_SERVICES } from '../../utils/catalog';
import Badge from '../../components/ui/Badge';
import Button from '../../components/ui/Button';

const AdminServices = () => {
  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-white/[0.08]">
        <div>
          <p className="text-[11px] font-mono uppercase tracking-[0.12em] text-[#8B5CF6] mb-1">
            Upcoming Vertical
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#F4F4F5] tracking-tight">
            Freelancing Services
          </h1>
          <p className="text-sm text-[#A1A1AA] mt-1">
            Architecture placeholder for admin-controlled custom engineering quotations and milestones.
          </p>
        </div>

        <Link to="/services">
          <Button variant="secondary" size="sm">
            View Public Services Page <HiArrowRight className="w-4 h-4" />
          </Button>
        </Link>
      </div>

      <div className="p-4 rounded-xl bg-[#7C3AED]/10 border border-[#7C3AED]/25 flex items-start gap-3 text-xs text-[#C4B5FD]">
        <HiOutlineInformationCircle className="w-4 h-4 text-[#A78BFA] shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          Quotation creation, enquiry intake, milestone tracking, and invoice checkout APIs are scoped for the upcoming freelancing module. Prices remain strictly admin-controlled per approved quote (no hardcoded service pricing).
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {PLANNED_SERVICES.map((service) => (
          <div
            key={service.slug}
            className="bg-[#16161A] border border-white/[0.08] rounded-xl p-5 flex flex-col justify-between gap-4"
          >
            <div>
              <div className="flex items-center justify-between gap-2 mb-3">
                <div className="w-9 h-9 rounded-lg bg-[#0F0F12] border border-white/[0.08] text-[#A78BFA] flex items-center justify-center">
                  <HiOutlineCode className="w-4 h-4" />
                </div>
                <Badge variant="neutral" size="sm">Custom Quote</Badge>
              </div>
              <h2 className="text-base font-semibold text-[#F4F4F5]">{service.title}</h2>
              <p className="text-xs text-[#A1A1AA] mt-1.5 leading-relaxed">{service.summary}</p>
            </div>
            <div className="pt-3 border-t border-white/[0.06] flex items-center justify-between text-xs text-[#71717A] font-mono">
              <span>{service.slug}</span>
              <span>Workflow Pending</span>
            </div>
          </div>
        ))}
      </div>

      <div className="bg-[#16161A] border border-white/[0.08] rounded-xl p-6 flex items-center gap-4">
        <div className="w-10 h-10 rounded-lg bg-[#0F0F12] border border-white/[0.08] text-[#A78BFA] flex items-center justify-center shrink-0">
          <HiOutlineBriefcase className="w-5 h-5" />
        </div>
        <div>
          <h3 className="text-sm font-semibold text-[#F4F4F5]">Next Implementation Milestone</h3>
          <p className="text-xs text-[#A1A1AA] mt-0.5">
            Enquiry → Admin Quote → Customer Approval → Razorpay Milestone Payment → Project Delivery endpoints will connect directly into this navigation module.
          </p>
        </div>
      </div>
    </div>
  );
};

export default AdminServices;
